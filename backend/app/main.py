"""BankPulse API. All routes live under /api so the same app works locally and on Vercel."""
import io
import re
from typing import List, Optional

import pandas as pd
from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from app import config
from app.rag.pipeline import answer_question
from app.rag.generator import llm_model, llm_provider
from app.rag.retriever import get_retriever
from app.rag.stream import events as chat_events
from app.schemas import (ALL_FEATURES, ChatRequest, ChatResponse, CATEGORICAL_FEATURES, CONTACT, EDUCATION, JOBS, MARITAL, MONTHS,
                         NUMERIC_FEATURES, POUTCOME, YES_NO, BatchResult, Customer, Prediction)
from app.security import auth_enabled, guard_batch, guard_chat, guard_predict
from app.services.predictor import ModelNotAvailable, get_predictor

try:                                    # load the knowledge index once at start-up, not on the first chat message
    get_retriever()
except Exception:                       # never stop the whole API because of the chat index
    pass

app = FastAPI(title="BankPulse API", version=config.API_VERSION,
              description="Predicts whether a bank customer will subscribe to a term deposit, with a per-customer explanation.",
              docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json")

app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_origin_regex=config.CORS_ORIGIN_REGEX,
                   allow_methods=["GET", "POST", "OPTIONS"], allow_headers=["Authorization", "Content-Type"],
                   allow_credentials=False, max_age=600)


@app.middleware("http")
async def _security_middleware(request: Request, call_next):
    """Reject oversized bodies early and add defensive response headers."""
    cl = request.headers.get("content-length")
    if request.method == "POST" and cl and cl.isdigit() and int(cl) > config.MAX_UPLOAD_BYTES + 65536:
        return JSONResponse(status_code=413, content={"detail": "Request body too large"})
    resp = await call_next(request)
    h = resp.headers
    h["X-Content-Type-Options"] = "nosniff"
    h["X-Frame-Options"] = "DENY"
    h["Referrer-Policy"] = "no-referrer"
    h["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if request.url.path.startswith(("/api/predict", "/api/chat")):
        h["Cache-Control"] = "no-store"
    if not request.url.path.startswith("/api/docs"):
        h["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    return resp


@app.exception_handler(RequestValidationError)
async def _validation_error(_, exc: RequestValidationError):
    """Short, safe messages. Never echo the submitted values back (also fixes a crash on NaN input)."""
    errs = [{"field": ".".join(str(x) for x in e.get("loc", ())[1:]) or "body", "message": str(e.get("msg", "invalid"))[:200]}
            for e in exc.errors()[:20]]
    return JSONResponse(status_code=422, content={"detail": errs})


@app.exception_handler(ModelNotAvailable)
async def _model_missing(_, exc: ModelNotAvailable):
    return JSONResponse(status_code=503, content={"detail": f"Model not available: {exc}"})


# ------------------------------------------------------------------------------ meta
@app.get("/api/health", tags=["meta"])
def health():
    p = get_predictor()
    # Deliberately minimal: no library versions, file names or error text for outsiders to use.
    return {"status": "ok" if p.ready else "degraded", "model_loaded": p.ready, "api_version": config.API_VERSION,
            "auth_required": auth_enabled()}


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


# ------------------------------------------------------------------------------ help chatbot (public)
@app.post("/api/chat", response_model=ChatResponse, tags=["chatbot"], dependencies=[Depends(guard_chat)])
def chat(req: ChatRequest):
    """Answer a question about BankPulse from the project's knowledge base only (retrieval + guardrails).
    Public: no sign-in, limited per IP. Messages are not stored or logged."""
    try:
        out = answer_question(req.message, [h[:500] for h in req.history])
    except (FileNotFoundError, ImportError, RuntimeError):
        raise HTTPException(503, "The assistant is temporarily unavailable")
    out["flags"] = sorted({f["category"] for f in out["flags"] if f["action"] in ("block", "mask", "drop")})
    return out


@app.post("/api/chat/stream", tags=["chatbot"], dependencies=[Depends(guard_chat)])
async def chat_stream(req: ChatRequest):
    """Same as /api/chat, but the answer arrives as server-sent events (start, token..., done).
    The answer is fully checked by the guardrails BEFORE the first token is sent, so streamed text is never unchecked."""
    try:
        out = await run_in_threadpool(answer_question, req.message, [h[:500] for h in req.history])
    except (FileNotFoundError, ImportError, RuntimeError):
        raise HTTPException(503, "The assistant is temporarily unavailable")
    out["flags"] = sorted({f["category"] for f in out["flags"] if f["action"] in ("block", "mask", "drop")})
    return StreamingResponse(chat_events(out, config.CHAT_STREAM_DELAY), media_type="text/event-stream",
                             headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no", "Connection": "keep-alive"})


@app.get("/api/chat/info", tags=["chatbot"])
def chat_info():
    """What the chatbot knows (document name, size) and starter questions for the widget."""
    rt = get_retriever()
    return {"document": rt.meta["source"], "sections": rt.meta["n_sections"], "chunks": rt.meta["n_chunks"],
            "generation": {"mode": "llm" if llm_provider() else "extractive", "provider": llm_provider(), "model": llm_model()},
            "starters": ["What is BankPulse?", "How do I upload a CSV?", "Which model is the best?", "Is my data safe?", "Why is call duration not used?"]}


# ------------------------------------------------------------------------------ prediction
@app.post("/api/predict", response_model=Prediction, tags=["predict"], dependencies=[Depends(guard_predict)])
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


_CTRL = re.compile(r"[\x00-\x1f\x7f]")


def _read_csv(raw: bytes) -> pd.DataFrame:
    """Parse with the fast C engine and hard limits. (The old auto-detecting parser could be frozen by a 1 MB file.)"""
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(422, "The file is not valid UTF-8 text. Save it as CSV (UTF-8).")
    if "\x00" in text:
        raise HTTPException(422, "The file does not look like a CSV")
    # a header line that never ends (or has thousands of columns) is an attack or a wrong file
    head = text.split("\n", 1)[0].rstrip("\r")
    if len(head) > config.MAX_HEADER_CHARS:
        raise HTTPException(422, "The header line is too long. Is this really a CSV file?")
    sep = max((",", ";", "\t"), key=head.count)
    if len(head.split(sep)) > config.MAX_CSV_COLUMNS:
        raise HTTPException(422, f"Too many columns (limit {config.MAX_CSV_COLUMNS})")
    if text.count("\n") > config.MAX_BATCH_ROWS + 5:
        raise HTTPException(413, f"Too many rows; the limit is {config.MAX_BATCH_ROWS}")
    try:
        df = pd.read_csv(io.StringIO(text), sep=sep, engine="c", dtype=str, keep_default_na=False,
                         nrows=config.MAX_BATCH_ROWS + 1)
    except Exception:
        raise HTTPException(422, "Could not read the file as CSV. Check the separator and quotes.")
    df.columns = [str(c).strip().strip('"').lower() for c in df.columns]
    return df


@app.post("/api/predict/batch", response_model=BatchResult, tags=["predict"], dependencies=[Depends(guard_batch)])
async def predict_batch(file: UploadFile = File(..., description="CSV with the 15 customer columns (',' or ';' separated)")):
    """Score many customers from a CSV. Invalid rows are reported, valid rows are still scored."""
    raw = await file.read(config.MAX_UPLOAD_BYTES + 1)           # never load more than the limit into memory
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
        too_long = False
        for f in ALL_FEATURES:
            v = str(row[f]).strip().strip('"')
            if len(v) > config.MAX_CELL_CHARS:
                too_long = True
                break
            rec[f] = _num(v) if f in NUMERIC_FEATURES else v.lower()
        if too_long:
            errors.append({"row": i, "error": "a value is far too long"})
            continue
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
            ref: Optional[str] = _CTRL.sub("", str(df.iloc[i - 1][ref_col])).strip()[:config.MAX_REF_CHARS] if ref_col else None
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
