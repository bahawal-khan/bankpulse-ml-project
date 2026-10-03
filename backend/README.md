# Backend (FastAPI) — Not Started Yet

Built from Phase 2 onward (see ../docs/ROADMAP.md).

Will contain:
- app/main.py          FastAPI entrypoint
- app/auth/            registration, OTP, JWT login
- app/models/          SQLAlchemy models (companies, customers, predictions, reports)
- app/schemas/         Pydantic request/response schemas
- app/routers/         /auth, /customers, /predict, /dashboard, /reports
- app/services/        prediction engine (loads saved_models/*.pkl), report generator, email/OTP

This backend ONLY does inference — it loads models trained in notebooks/BankPulse_ML_Project.ipynb,
it does not retrain anything.
