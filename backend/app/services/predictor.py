"""Loads the trained artefacts once and turns raw customer rows into probabilities + explanations."""
import json
import threading
from functools import lru_cache
from pathlib import Path
from typing import Dict, List, Optional

import joblib
import numpy as np
import pandas as pd
import xgboost as xgb

from app import config
from app.schemas import ALL_FEATURES, CATEGORICAL_FEATURES

FEATURE_LABELS = {
    "age": "Age", "job": "Job", "marital": "Marital status", "education": "Education",
    "default": "Credit in default", "balance": "Account balance", "housing": "Housing loan",
    "loan": "Personal loan", "contact": "Contact channel", "day": "Day of month",
    "month": "Month of contact", "campaign": "Contacts in this campaign",
    "pdays": "Days since previous contact", "previous": "Previous contacts", "poutcome": "Previous campaign outcome",
}


def _find(filename: str) -> Optional[Path]:
    for d in config.MODEL_DIRS:
        p = Path(d) / filename
        if p.exists():
            return p
    return None


def _sigmoid(x):
    return 1.0 / (1.0 + np.exp(-x))


class ModelNotAvailable(RuntimeError):
    pass


class Predictor:
    def __init__(self) -> None:
        self.pipe = None
        self.segmenter = None
        self.metrics3: dict = {}
        self.metrics4: dict = {}
        self.threshold: float = 0.5
        self.files: Dict[str, bool] = {}
        self.error: Optional[str] = None
        self._load()

    # ------------------------------------------------------------------ loading
    def _load(self) -> None:
        gb = _find("gradient_boost.pkl")
        km = _find("kmeans.pkl")
        m3 = _find("part3_metrics.json")
        m4 = _find("part4_metrics.json")
        self.files = {"gradient_boost.pkl": gb is not None, "kmeans.pkl": km is not None,
                      "part3_metrics.json": m3 is not None, "part4_metrics.json": m4 is not None}
        try:
            if gb is None:
                raise FileNotFoundError("gradient_boost.pkl not found in " + ", ".join(map(str, config.MODEL_DIRS)))
            self.pipe = joblib.load(gb)
            if km is not None:
                self.segmenter = joblib.load(km)
            if m3 is not None:
                self.metrics3 = json.loads(m3.read_text(encoding="utf-8"))
            if m4 is not None:
                self.metrics4 = json.loads(m4.read_text(encoding="utf-8"))
            self.threshold = float(self.metrics3.get("test", {}).get("XGBoost", {}).get("Threshold", 0.5))
            self._prepare_explainer()
        except Exception as exc:                                    # keep the API alive, report on /api/health
            self.pipe = None
            self.error = f"{type(exc).__name__}: {exc}"

    def _prepare_explainer(self) -> None:
        prep = self.pipe.named_steps["prep"]
        self.booster = self.pipe.named_steps["model"].get_booster()
        names = [n.split("__", 1)[1] for n in prep.get_feature_names_out()]
        groups: List[str] = []
        for n in names:
            key = n
            for c in CATEGORICAL_FEATURES:
                if n.startswith(c + "_"):
                    key = c
                    break
            groups.append(key)
        self.feature_groups = sorted(set(groups), key=ALL_FEATURES.index)
        self.group_columns = {g: [i for i, k in enumerate(groups) if k == g] for g in self.feature_groups}

    # ------------------------------------------------------------------ helpers
    @property
    def ready(self) -> bool:
        return self.pipe is not None

    def _require(self) -> None:
        if not self.ready:
            raise ModelNotAvailable(self.error or "Model is not loaded")

    def tier(self, p: float) -> str:
        if p >= self.threshold:
            return "High"
        return "Medium" if p >= config.MEDIUM_CUTOFF else "Low"

    def segment_info(self, seg_id: int) -> dict:
        for s in self.metrics4.get("kmeans", {}).get("segments", []):
            if int(s.get("segment", -1)) == int(seg_id):
                return {"id": int(seg_id), "share_pct": s.get("share %"),
                        "subscription_rate_pct": s.get("subscription rate %"), "lift_vs_overall": s.get("lift vs overall")}
        return {"id": int(seg_id)}

    # ------------------------------------------------------------------ inference
    def score(self, df: pd.DataFrame):
        """Return (probabilities, per-feature contributions DataFrame, segment ids)."""
        self._require()
        df = df[ALL_FEATURES]
        X = self.pipe.named_steps["prep"].transform(df)           # preprocess once, reuse for score + explanation
        X = X.toarray() if hasattr(X, "toarray") else np.asarray(X)
        proba = self.pipe.named_steps["model"].predict_proba(X)[:, 1]
        contrib = self.booster.predict(xgb.DMatrix(X.astype("float32")), pred_contribs=True)[:, :-1]
        grouped = pd.DataFrame({g: contrib[:, cols].sum(axis=1) for g, cols in self.group_columns.items()})

        seg = self.segmenter.predict(df) if self.segmenter is not None else np.full(len(df), -1)
        return proba, grouped, seg

    @staticmethod
    def _fmt(feature: str, value) -> str:
        if feature == "balance":
            return f"{int(value):,} EUR"
        if feature == "pdays" and int(value) == -1:
            return "never contacted before"
        return str(value)

    def reasons(self, row: pd.Series, contribs: pd.Series, top_k: int = 6) -> List[dict]:
        order = contribs.abs().sort_values(ascending=False).index[:top_k]
        out = []
        for f in order:
            c = float(contribs[f])
            out.append({"feature": f, "label": FEATURE_LABELS.get(f, f), "value": self._fmt(f, row[f]),
                        "contribution": round(c, 4), "direction": "increases" if c >= 0 else "decreases"})
        return out

    def predict_one(self, record: dict) -> dict:
        df = pd.DataFrame([record])[ALL_FEATURES]
        proba, grouped, seg = self.score(df)
        p = float(proba[0])
        seg_id = int(seg[0])
        return {"probability": round(p, 4), "prediction": "subscribe" if p >= self.threshold else "not_subscribe",
                "tier": self.tier(p), "threshold": round(self.threshold, 4), "base_rate": config.BASE_RATE,
                "segment": self.segment_info(seg_id) if seg_id >= 0 else None,
                "reasons": self.reasons(df.iloc[0], grouped.iloc[0])}

    def predict_many(self, df: pd.DataFrame, top_k: int = 3) -> List[dict]:
        proba, grouped, seg = self.score(df)
        cols = list(grouped.columns)
        gv = grouped.to_numpy()
        top_idx = np.argsort(-np.abs(gv), axis=1)[:, :top_k]
        raw = df[ALL_FEATURES].to_dict("records")
        rows = []
        for i in range(len(df)):
            p = float(proba[i])
            texts = []
            for j in top_idx[i]:
                f = cols[j]
                texts.append(f"{FEATURE_LABELS.get(f, f)} = {self._fmt(f, raw[i][f])} ({'+' if gv[i, j] >= 0 else '-'})")
            s_id = int(seg[i])
            rows.append({"probability": round(p, 4), "prediction": "subscribe" if p >= self.threshold else "not_subscribe",
                         "tier": self.tier(p), "segment": s_id if s_id >= 0 else None, "top_reasons": texts})
        return rows

    # ------------------------------------------------------------------ info for the dashboard
    def model_info(self) -> dict:
        m3, m4 = self.metrics3, self.metrics4
        return {
            "best_model": m3.get("winner", "XGBoost"),
            "threshold": round(self.threshold, 4),
            "base_rate": config.BASE_RATE,
            "excluded_features": ["duration (only known after the call - would leak the answer)"],
            "test_metrics": m3.get("test", {}),
            "cv_tuned_auc": m3.get("cv_tuned_auc", {}),
            "mlp_vs_xgboost": m4.get("comparison", {}),
            "mlp_test": m4.get("mlp", {}).get("test", {}),
            "segments": m4.get("kmeans", {}).get("segments", []),
            "shap_top_features": m4.get("shap_top_features", {}),
            "fairness": m4.get("fairness", {}),
            "notes": ["Use the score to RANK customers for call priority, never to refuse a service.",
                      "Age and marital status are sensitive attributes; see the Part 4 fairness analysis."],
        }


@lru_cache(maxsize=1)
def get_predictor() -> Predictor:
    return Predictor()
