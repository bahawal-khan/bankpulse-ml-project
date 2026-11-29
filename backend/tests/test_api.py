import io

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.predictor import get_predictor

client = TestClient(app)

GOOD = {"age": 41, "job": "management", "marital": "married", "education": "tertiary", "default": "no", "balance": 1500,
        "housing": "no", "loan": "no", "contact": "cellular", "day": 15, "month": "may", "campaign": 2, "pdays": -1,
        "previous": 0, "poutcome": "unknown"}
HEADER = "age,job,marital,education,default,balance,housing,loan,contact,day,month,campaign,pdays,previous,poutcome"
ROW = "41,management,married,tertiary,no,1500,no,no,cellular,15,may,2,-1,0,unknown"


def test_health_and_schema():
    h = client.get("/api/health").json()
    assert h["model_loaded"] is True and h["status"] == "ok"
    s = client.get("/api/schema").json()
    assert len(s["features"]) == 15 and "duration" not in s["features"]
    assert "cellular" in s["choices"]["contact"]


def test_model_info():
    m = client.get("/api/model").json()
    assert m["best_model"] == "XGBoost" and "XGBoost" in m["test_metrics"] and len(m["segments"]) >= 2


def test_predict_one_valid():
    r = client.post("/api/predict", json=GOOD)
    assert r.status_code == 200, r.text
    b = r.json()
    assert 0 <= b["probability"] <= 1 and b["tier"] in {"High", "Medium", "Low"}
    assert b["prediction"] in {"subscribe", "not_subscribe"} and 1 <= len(b["reasons"]) <= 6
    assert b["segment"] is not None and "id" in b["segment"]


def test_strong_signal_scores_higher():
    weak = client.post("/api/predict", json=GOOD).json()["probability"]
    strong = dict(GOOD, poutcome="success", previous=3, pdays=90, month="mar", age=24, job="student")
    assert client.post("/api/predict", json=strong).json()["probability"] > weak


def test_explanation_is_additive():
    """base value + sum of all feature contributions must reproduce the model's own margin (SHAP additivity)."""
    import pandas as pd
    p = get_predictor()
    df = pd.DataFrame([GOOD])
    proba, grouped, _ = p.score(df)
    import xgboost as xgb
    X = p.pipe.named_steps["prep"].transform(df)
    X = X.toarray() if hasattr(X, "toarray") else X
    full = p.booster.predict(xgb.DMatrix(X.astype("float32")), pred_contribs=True)[0]
    margin = full[:-1].sum() + full[-1]
    assert abs(1 / (1 + np.exp(-margin)) - proba[0]) < 1e-5
    assert abs(grouped.iloc[0].sum() - full[:-1].sum()) < 1e-5


@pytest.mark.parametrize("field,value", [("age", 12), ("job", "astronaut"), ("month", "Smarch"), ("day", 40),
                                         ("balance", "lots"), ("campaign", 0), ("poutcome", "maybe")])
def test_predict_rejects_bad_values(field, value):
    assert client.post("/api/predict", json=dict(GOOD, **{field: value})).status_code == 422


def test_predict_rejects_missing_field():
    bad = dict(GOOD)
    bad.pop("age")
    assert client.post("/api/predict", json=bad).status_code == 422


def test_duration_is_not_accepted_as_signal():
    a = client.post("/api/predict", json=GOOD).json()["probability"]
    b = client.post("/api/predict", json=dict(GOOD, duration=999)).json()["probability"]
    assert a == b


def _upload(text, name="c.csv"):
    return client.post("/api/predict/batch", files={"file": (name, io.BytesIO(text.encode()), "text/csv")})


def test_batch_ok_comma_and_semicolon():
    for sep in (",", ";"):
        csv = "\n".join(l.replace(",", sep) for l in [HEADER, ROW, ROW.replace("41", "25")])
        r = _upload(csv)
        assert r.status_code == 200, r.text
        b = r.json()
        assert b["summary"]["valid_rows"] == 2 and b["summary"]["invalid_rows"] == 0 and len(b["rows"]) == 2


def test_batch_reports_bad_rows_but_scores_good_ones():
    csv = "\n".join(["customer_id," + HEADER, "A1," + ROW, "A2," + ROW.replace("management", "astronaut"),
                     "A3," + ROW.replace("41", "forty")])
    b = _upload(csv).json()
    assert b["summary"]["valid_rows"] == 1 and b["summary"]["invalid_rows"] == 2
    assert b["rows"][0]["ref"] == "A1" and {e["row"] for e in b["errors"]} == {2, 3}


def test_batch_headers_case_and_extra_columns_ignored():
    csv = "\n".join(["Age,Job,Marital,Education,Default,Balance,Housing,Loan,Contact,Day,Month,Campaign,Pdays,Previous,Poutcome,Duration,Y",
                     ROW + ",300,yes"])
    assert _upload(csv).json()["summary"]["valid_rows"] == 1


def test_batch_missing_column_and_empty():
    r = _upload("age,job\n41,management")
    assert r.status_code == 422 and "marital" in r.json()["detail"]
    assert _upload("   ").status_code == 422
    assert _upload(HEADER).status_code == 422


def test_batch_sample_file_roundtrip():
    sample = client.get("/api/sample-csv")
    assert sample.status_code == 200
    b = _upload(sample.text).json()
    assert b["summary"]["valid_rows"] == 25 and b["summary"]["invalid_rows"] == 0
    assert sum(b["summary"]["tier_counts"].values()) == 25


def test_cors_preflight_allows_only_our_frontend():
    ok = client.options("/api/predict", headers={"Origin": "https://bankpulse-app.vercel.app",
                                                 "Access-Control-Request-Method": "POST"})
    assert ok.headers.get("access-control-allow-origin") == "https://bankpulse-app.vercel.app"
    for evil in ("https://evil.vercel.app", "https://evil.com", "http://bankpulse-app.vercel.app"):
        r = client.options("/api/predict", headers={"Origin": evil, "Access-Control-Request-Method": "POST"})
        assert r.headers.get("access-control-allow-origin") is None, evil
