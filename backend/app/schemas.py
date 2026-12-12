"""Request / response schemas. Field names match the UCI Bank Marketing columns (without `duration`)."""
from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field

JOBS = ["admin.", "blue-collar", "entrepreneur", "housemaid", "management", "retired",
        "self-employed", "services", "student", "technician", "unemployed", "unknown"]
MARITAL = ["divorced", "married", "single"]
EDUCATION = ["primary", "secondary", "tertiary", "unknown"]
YES_NO = ["no", "yes"]
CONTACT = ["cellular", "telephone", "unknown"]
MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
POUTCOME = ["failure", "other", "success", "unknown"]

NUMERIC_FEATURES = ["age", "balance", "day", "campaign", "pdays", "previous"]
CATEGORICAL_FEATURES = ["job", "marital", "education", "default", "housing", "loan", "contact", "month", "poutcome"]
ALL_FEATURES = ["age", "job", "marital", "education", "default", "balance", "housing", "loan",
                "contact", "day", "month", "campaign", "pdays", "previous", "poutcome"]


class Customer(BaseModel):
    """One customer, described only by information known BEFORE the call (no call duration)."""
    age: int = Field(..., ge=18, le=100, description="Age in years")
    job: Literal[tuple(JOBS)] = Field(..., description="Type of job")                     # type: ignore[valid-type]
    marital: Literal[tuple(MARITAL)]                                                      # type: ignore[valid-type]
    education: Literal[tuple(EDUCATION)]                                                  # type: ignore[valid-type]
    default: Literal["no", "yes"] = Field(..., description="Has credit in default?")
    balance: int = Field(..., ge=-20000, le=1_000_000, description="Average yearly balance in euros")
    housing: Literal["no", "yes"] = Field(..., description="Has a housing loan?")
    loan: Literal["no", "yes"] = Field(..., description="Has a personal loan?")
    contact: Literal[tuple(CONTACT)] = Field(..., description="Contact channel")          # type: ignore[valid-type]
    day: int = Field(..., ge=1, le=31, description="Day of month of the last contact")
    month: Literal[tuple(MONTHS)] = Field(..., description="Month of the last contact")   # type: ignore[valid-type]
    campaign: int = Field(..., ge=1, le=100, description="Contacts made in this campaign (incl. this one)")
    pdays: int = Field(..., ge=-1, le=1000, description="Days since last contact in a previous campaign (-1 = never)")
    previous: int = Field(..., ge=0, le=300, description="Contacts before this campaign")
    poutcome: Literal[tuple(POUTCOME)] = Field(..., description="Outcome of the previous campaign")  # type: ignore[valid-type]

    model_config = {"json_schema_extra": {"example": {
        "age": 41, "job": "management", "marital": "married", "education": "tertiary", "default": "no",
        "balance": 1500, "housing": "no", "loan": "no", "contact": "cellular", "day": 15, "month": "may",
        "campaign": 2, "pdays": -1, "previous": 0, "poutcome": "unknown"}}}


class Reason(BaseModel):
    feature: str
    label: str
    value: str
    contribution: float = Field(..., description="SHAP contribution in log-odds; + pushes towards 'subscribe'")
    direction: Literal["increases", "decreases"]


class SegmentInfo(BaseModel):
    id: int
    share_pct: Optional[float] = None
    subscription_rate_pct: Optional[float] = None
    lift_vs_overall: Optional[float] = None


class Prediction(BaseModel):
    probability: float = Field(..., description="Estimated chance that the customer subscribes (0-1)")
    prediction: Literal["subscribe", "not_subscribe"]
    tier: Literal["High", "Medium", "Low"]
    threshold: float
    base_rate: float
    segment: Optional[SegmentInfo] = None
    reasons: List[Reason]


class BatchRow(BaseModel):
    row: int = Field(..., description="1-based data row number in the uploaded CSV")
    ref: Optional[str] = None
    probability: float
    prediction: Literal["subscribe", "not_subscribe"]
    tier: Literal["High", "Medium", "Low"]
    segment: Optional[int] = None
    top_reasons: List[str]


class BatchError(BaseModel):
    row: int
    error: str


class BatchSummary(BaseModel):
    total_rows: int
    valid_rows: int
    invalid_rows: int
    predicted_subscribe: int
    subscribe_rate: float
    average_probability: float
    tier_counts: Dict[str, int]
    segment_counts: Dict[str, int]


class BatchResult(BaseModel):
    summary: BatchSummary
    rows: List[BatchRow]
    errors: List[BatchError]


class ChatRequest(BaseModel):
    """One question for the public help chatbot. `history` holds the user's previous questions (for short follow-ups)."""
    message: str = Field(..., min_length=1, max_length=2000)
    history: List[str] = Field(default_factory=list, max_length=6)


class ChatSource(BaseModel):
    id: str
    title: str
    section: int


class ChatResponse(BaseModel):
    status: Literal["answered", "no_answer", "refused"]
    answer: str
    reason: Optional[str] = None
    sources: List[ChatSource] = []
    confidence: float = 0.0
    mode: str = "none"
    flags: List[str] = []
    latency_ms: int = 0
