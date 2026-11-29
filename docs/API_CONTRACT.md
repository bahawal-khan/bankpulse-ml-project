# BankPulse API Contract (v1.0.0)

Base URL: `http://localhost:8000` locally, the Vercel URL of the backend project when deployed. All routes start with `/api`.
Errors: `422` invalid input (body lists the problem), `413` file or row limit exceeded, `503` model not loaded.

## Customer (input of `/api/predict`)
All 15 fields are required. `duration` is not accepted as a signal.

| Field | Type | Allowed |
|---|---|---|
| age | int | 18 - 100 |
| job | text | admin., blue-collar, entrepreneur, housemaid, management, retired, self-employed, services, student, technician, unemployed, unknown |
| marital | text | divorced, married, single |
| education | text | primary, secondary, tertiary, unknown |
| default / housing / loan | text | no, yes |
| balance | int | -20000 - 1000000 (euros) |
| contact | text | cellular, telephone, unknown |
| day | int | 1 - 31 |
| month | text | jan ... dec (lower case) |
| campaign | int | 1 - 100 |
| pdays | int | -1 (never contacted) - 1000 |
| previous | int | 0 - 300 |
| poutcome | text | failure, other, success, unknown |

## POST /api/predict
Response:
```json
{
  "probability": 0.4123,
  "prediction": "subscribe",
  "tier": "High",
  "threshold": 0.3935,
  "base_rate": 0.117,
  "segment": {"id": 2, "share_pct": 15.1, "subscription_rate_pct": 19.6, "lift_vs_overall": 1.67},
  "reasons": [
    {"feature": "contact", "label": "Contact channel", "value": "cellular", "contribution": 0.2855, "direction": "increases"}
  ]
}
```
`contribution` is a SHAP value in log-odds: positive pushes towards "subscribe". `reasons` holds the 6 strongest features.

## POST /api/predict/batch
`multipart/form-data` with one field `file` (CSV, `,` or `;` separated, max 5000 rows and 4 MB).
Required columns (any case): the 15 fields above. Optional `customer_id` / `id` / `name` is returned as `ref`. Extra columns (e.g. `duration`, `y`) are ignored.

Response: `summary` (counts, subscribe rate, average probability, `tier_counts`, `segment_counts`), `rows` (row number, ref, probability, prediction, tier, segment, three short `top_reasons`) and `errors` (row number and the problem, at most 100).

## Other routes
- `GET /api/health`: `status`, `model_loaded`, library versions.
- `GET /api/schema`: allowed values and ranges (for building the form).
- `GET /api/model`: test metrics of all Part 3 models, MLP vs XGBoost comparison, segments, SHAP ranking, fairness numbers.
- `GET /api/sample-csv`: 25-row demo file.
