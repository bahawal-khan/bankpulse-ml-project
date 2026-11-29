"""BankPulse API. All routes live under /api so the same app works locally and on Vercel."""
import io
import platform
from typing import List, Optional

import pandas as pd
import sklearn
import xgboost
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydantic import ValidationError

from app import config
from app.schemas import (ALL_FEATURES, CATEGORICAL_FEATURES, CONTACT, EDUCATION, JOBS, MARITAL, MONTHS,
                         NUMERIC_FEATURES, POUTCOME, YES_NO, BatchResult, Customer, Prediction)
from app.services.predictor import ModelNotAvailable, get_predictor

app = FastAPI(title="BankPulse API", version=config.API_VERSION,
              description="Predicts whether a bank customer will subscribe to a term deposit, with a per-customer explanation.",
              docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json")

app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_origin_regex=config.CORS_ORIGIN_REGEX,
                   allow_methods=["*"], allow_headers=["*"], allow_credentials=False)


@app.exception_handler(ModelNotAvailable)
async def _model_missing(_, exc: ModelNotAvailable):
    return JSONResponse(status_code=503, content={"detail": f"Model not available: {exc}"})


# ------------------------------------------------------------------------------ meta
@app.get("/api/health", tags=["meta"])
def health():
    p = get_predictor()
    return {"status": "ok" if p.ready else "degraded", "model_loaded": p.ready, "error": p.error, "files": p.files,
            "api_version": config.API_VERSION,
            "versions": {"python": platform.python_version(), "scikit-learn": sklearn.__version__,
                         "xgboost": xgboost.__version__, "pandas": pd.__version__}}


@app.get("/api/schema", tags=["meta"])
def schema():
    """Allowed values for every input - the frontend builds its form from this."""
    return {"features": ALL_FEATURES, "numeric": NUMERIC_FEATURES, "categorical": CATEGORICAL_FEATURES,
            "choices": {"job": JOBS, "marital": MARITAL, "education": EDUCATION, "default": YES_NO, "housing": YES_NO,
                        "loan": YES_NO, "contact": CONTACT, "month": MONTHS, "poutcome": POUTCOME},
            "ranges": {"age": [18, 100], "balance": [-20000, 1_000_000], "day": [1, 31], "campaign": [1, 100],
                       "pdays": [-1, 1000], "previous": [0, 300]},
            "max_batch_rows": config.MAX_BATCH_ROWS}


@app.get("/api/model", tags=["meta"])
def model_info():
    """Model comparison, segments, SHAP ranking and fairness numbers from the notebook (Parts 3-4)."""
    p = get_predictor()
    if not p.ready:
        raise ModelNotAvailable(p.error or "not loaded")
    return p.model_info()


@app.get("/api/sample-csv", tags=["meta"])
def sample_csv():
    path = config.BASE_DIR / "sample" / "sample_customers.csv"
    if not path.exists():
        raise HTTPException(404, "Sample file not found")
    return FileResponse(path, media_type="text/csv", filename="sample_customers.csv")


# ------------------------------------------------------------------------------ prediction
@app.post("/api/predict", response_model=Prediction, tags=["predict"])
def predict(customer: Customer):
    """Score ONE customer and explain the score (top feature contributions)."""
    return get_predictor().predict_one(customer.model_dump())


def _num(v: str):
    v = str(v).strip()
    try:
        f = float(v)
        return int(f) if f.is_integer() else f
    except ValueError:
        return v


def _read_csv(raw: bytes) -> pd.DataFrame:
    try:
        df = pd.read_csv(io.BytesIO(raw), sep=None, engine="python", dtype=str, keep_default_na=False,
                         encoding="utf-8-sig")
    except Exception as exc:
        raise HTTPException(422, f"Could not read the file as CSV: {exc}")
    df.columns = [str(c).strip().strip('"').lower() for c in df.columns]
    return df


@app.post("/api/predict/batch", response_model=BatchResult, tags=["predict"])
async def predict_batch(file: UploadFile = File(..., description="CSV with the 15 customer columns (',' or ';' separated)")):
    """Score many customers from a CSV. Invalid rows are reported, valid rows are still scored."""
    raw = await file.read()
    if len(raw) > config.MAX_UPLOAD_BYTES:
        raise HTTPException(413, f"File too large (max {config.MAX_UPLOAD_BYTES // (1024 * 1024)} MB)")
    if not raw.strip():
        raise HTTPException(422, "The file is empty")

    df = _read_csv(raw)
    missing = [c for c in ALL_FEATURES if c not in df.columns]
    if missing:
        raise HTTPException(422, f"Missing required column(s): {', '.join(missing)}")
    if len(df) == 0:
        raise HTTPException(422, "The file has a header but no data rows")
    if len(df) > config.MAX_BATCH_ROWS:
        raise HTTPException(413, f"Too many rows ({len(df)}); the limit is {config.MAX_BATCH_ROWS}")

    ref_col = next((c for c in ("customer_id", "id", "customer", "name") if c in df.columns), None)
    valid_idx: List[int] = []
    records: List[dict] = []
    errors: List[dict] = []
    for i, row in enumerate(df.to_dict("records"), start=1):
        rec = {}
        for f in ALL_FEATURES:
            v = str(row[f]).strip().strip('"')
            rec[f] = _num(v) if f in NUMERIC_FEATURES else v.lower()
        try:
            records.append(Customer.model_validate(rec).model_dump())
            valid_idx.append(i)
        except ValidationError as e:
            msg = "; ".join(f"{err['loc'][0]}: {err['msg']}" for err in e.errors()[:4])
            errors.append({"row": i, "error": msg})

    rows, summary_rows = [], []
    if records:
        scored = get_predictor().predict_many(pd.DataFrame(records)[ALL_FEATURES])
        for i, s in zip(valid_idx, scored):
            ref: Optional[str] = str(df.iloc[i - 1][ref_col]).strip() if ref_col else None
            rows.append({"row": i, "ref": ref or None, **s})
        summary_rows = scored

    n_valid = len(rows)
    tiers = {"High": 0, "Medium": 0, "Low": 0}
    segs: dict = {}
    for s in summary_rows:
        tiers[s["tier"]] += 1
        if s["segment"] is not None:
            segs[str(s["segment"])] = segs.get(str(s["segment"]), 0) + 1
    yes = sum(1 for s in summary_rows if s["prediction"] == "subscribe")
    summary = {"total_rows": len(df), "valid_rows": n_valid, "invalid_rows": len(errors), "predicted_subscribe": yes,
               "subscribe_rate": round(yes / n_valid, 4) if n_valid else 0.0,
               "average_probability": round(sum(s["probability"] for s in summary_rows) / n_valid, 4) if n_valid else 0.0,
               "tier_counts": tiers, "segment_counts": segs}
    return {"summary": summary, "rows": rows, "errors": errors[:100]}


@app.get("/", include_in_schema=False)
def root():
    return {"name": "BankPulse API", "docs": "/api/docs", "health": "/api/health"}
