# BankPulse Backend (FastAPI, deploys on Vercel)

Inference-only API. It loads the models trained in `notebooks/BankPulse_ML_Project.ipynb` and never retrains anything.

| Endpoint | What it does |
|---|---|
| `GET  /api/health` | Is the model loaded? Library versions. |
| `GET  /api/schema` | Allowed values for every input (the form is built from this). |
| `GET  /api/model` | Model comparison, K-Means segments, SHAP ranking, fairness numbers (from Parts 3-4). |
| `POST /api/predict` | Score ONE customer: probability, tier, segment, top reasons (SHAP). |
| `POST /api/predict/batch` | Upload a CSV (max 5000 rows, 4 MB). Bad rows are reported, good rows are scored. |
| `GET  /api/sample-csv` | A 25-row sample file for the live demo. |
| `GET  /api/docs` | Interactive Swagger page. |

Only XGBoost (best model, Part 3) and the K-Means segmenter (Part 4) are served. The Keras MLP is not deployed: TensorFlow does not fit in a Vercel function, and XGBoost is the better model anyway.

## Layout
```
backend/
├── main.py                  Vercel entrypoint (exposes `app`)
├── app/
│   ├── main.py              routes
│   ├── schemas.py           request / response models + allowed values
│   ├── config.py            env settings (CORS, limits, model folder)
│   └── services/predictor.py  loads models, scores, SHAP explanation
├── models/                  gradient_boost.pkl, kmeans.pkl, part3_metrics.json, part4_metrics.json
├── sample/sample_customers.csv
├── tests/test_api.py
├── requirements.txt         pinned to the versions the models were trained with
└── requirements-dev.txt
```

## Run locally (Windows CMD, from the repo root)
```
copy saved_models\gradient_boost.pkl backend\models\
copy saved_models\kmeans.pkl backend\models\
copy saved_models\part3_metrics.json backend\models\
copy saved_models\part4_metrics.json backend\models\
cd backend
pip install fastapi python-multipart uvicorn pytest httpx
python -m pytest -q
uvicorn main:app --reload --port 8000
```
Open http://localhost:8000/api/docs

(In the notebook venv `xgboost`, scikit-learn and pandas are already installed, so only the web packages are added. `requirements.txt` is for Vercel and a fresh venv: it uses `xgboost-cpu`, which provides the same `xgboost` module.)

If `backend/models` is empty the app falls back to `../saved_models`, so local development works even without the copy.

## Deploy on Vercel
Create a Vercel project from this GitHub repo with **Root Directory = `backend`**. No build command is needed.
Optional environment variables: `CORS_ORIGINS` (comma separated), `CORS_ORIGIN_REGEX`, `MAX_BATCH_ROWS`, `MEDIUM_CUTOFF`.

## Notes
- `duration` is not an input: it is only known after the call and would leak the answer.
- Tiers: **High** = probability at or above the Part 3 threshold, **Medium** = at least 0.20, **Low** = below.
- Use the score to rank customers for call priority, never to refuse a service (see the Part 4 fairness discussion).
- Pickles are version-sensitive: keep `requirements.txt` pins equal to the notebook environment.
