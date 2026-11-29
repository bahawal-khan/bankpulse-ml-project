"""Settings read from environment variables (all optional)."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent          # .../backend

# Where the trained artefacts live. Deployed: backend/models. Local dev: falls back to ../saved_models.
MODEL_DIRS = [Path(os.getenv("MODEL_DIR", BASE_DIR / "models")), BASE_DIR.parent / "saved_models"]

API_VERSION = "1.0.0"
MAX_BATCH_ROWS = int(os.getenv("MAX_BATCH_ROWS", "5000"))
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(4 * 1024 * 1024)))   # Vercel request body limit is 4.5 MB

# Risk tiers on the predicted probability. "High" = at or above the F1-optimal threshold chosen in Part 3.
MEDIUM_CUTOFF = float(os.getenv("MEDIUM_CUTOFF", "0.20"))
BASE_RATE = 0.117                                            # share of customers who subscribed in the data

CORS_ORIGINS = [o.strip() for o in os.getenv(
    "CORS_ORIGINS", "http://localhost:3000,https://khanova.tech,https://www.khanova.tech").split(",") if o.strip()]
CORS_ORIGIN_REGEX = os.getenv("CORS_ORIGIN_REGEX", r"https://.*\.vercel\.app")
