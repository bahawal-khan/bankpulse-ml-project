"""Settings read from environment variables (all optional)."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent          # .../backend


def _load_dotenv(path: Path) -> None:
    """Local development: read KEY=VALUE lines from backend/.env. Real environment variables (Vercel) always win.
    The file must stay out of Git (see .gitignore)."""
    try:
        lines = path.read_text(encoding="utf-8-sig").splitlines()
    except OSError:
        return
    for line in lines:
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k, v = k.strip().removeprefix("export ").strip(), v.strip()
        if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
            v = v[1:-1]
        if k and k not in os.environ:
            os.environ[k] = v


_load_dotenv(BASE_DIR / ".env")

# Where the trained artefacts live. Deployed: backend/models. Local dev: falls back to ../saved_models.
MODEL_DIRS = [Path(os.getenv("MODEL_DIR", BASE_DIR / "models")), BASE_DIR.parent / "saved_models"]

API_VERSION = "1.0.0"
MAX_BATCH_ROWS = int(os.getenv("MAX_BATCH_ROWS", "5000"))
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(4 * 1024 * 1024)))   # Vercel request body limit is 4.5 MB

# Risk tiers on the predicted probability. "High" = at or above the F1-optimal threshold chosen in Part 3.
MEDIUM_CUTOFF = float(os.getenv("MEDIUM_CUTOFF", "0.20"))
BASE_RATE = 0.117                                            # share of customers who subscribed in the data

# CORS: only the real frontends. Add more with CORS_ORIGINS="https://a.com,https://b.com". No wildcard by default.
CORS_ORIGINS = [o.strip().rstrip("/") for o in os.getenv(
    "CORS_ORIGINS", "http://localhost:3000,https://bankpulse-app.vercel.app").split(",") if o.strip()]
CORS_ORIGIN_REGEX = os.getenv("CORS_ORIGIN_REGEX") or None     # optional, e.g. for Vercel preview URLs

# Sign-in check. When BOTH are set, /api/predict and /api/predict/batch need a valid Supabase access token
# (Authorization: Bearer ...). Both values are PUBLIC (project URL + anon key). Leave unset for local work and tests.
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "")

# CSV safety limits
MAX_CSV_COLUMNS = int(os.getenv("MAX_CSV_COLUMNS", "60"))
MAX_HEADER_CHARS = 2000
MAX_CELL_CHARS = 200
MAX_REF_CHARS = 64

# Best-effort rate limits per user / IP (per server instance): (requests, seconds)
RATE_PREDICT = (int(os.getenv("RATE_PREDICT_PER_MIN", "120")), 60)
RATE_BATCH = (int(os.getenv("RATE_BATCH_PER_MIN", "20")), 60)

# Public help chatbot (no sign-in needed, so it has its own, stricter limits per IP): (requests, seconds)
RATE_CHAT = (int(os.getenv("RATE_CHAT_PER_MIN", "12")), 60)
RATE_CHAT_DAY = (int(os.getenv("RATE_CHAT_PER_DAY", "200")), 86400)

# Pause between streamed chunks of the chatbot answer (seconds). 0 = send as fast as possible.
CHAT_STREAM_DELAY = float(os.getenv("CHAT_STREAM_DELAY", "0.018"))
