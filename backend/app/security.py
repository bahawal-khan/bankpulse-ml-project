"""Sign-in check (Supabase token) and a small in-memory rate limiter. Both are optional-by-configuration."""
import hashlib
import json
import threading
import time
import urllib.error
import urllib.request
from collections import deque
from typing import Deque, Dict, Optional, Tuple

from fastapi import HTTPException, Request

from app import config

_CACHE: Dict[str, Tuple[float, str]] = {}      # sha256(token) -> (expires_at, user_id)
_CACHE_TTL = 120.0
_LOCK = threading.Lock()
_HITS: Dict[str, Deque[float]] = {}


def auth_enabled() -> bool:
    return bool(config.SUPABASE_URL and config.SUPABASE_ANON_KEY)


def _verify_with_supabase(token: str) -> str:
    """Ask Supabase Auth who the token belongs to. Returns the user id or raises HTTPException."""
    req = urllib.request.Request(f"{config.SUPABASE_URL}/auth/v1/user",
                                 headers={"apikey": config.SUPABASE_ANON_KEY, "Authorization": f"Bearer {token}"})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:        # URL comes only from our own configuration
            data = json.loads(r.read(65536))
        uid = data.get("id")
        if not uid:
            raise HTTPException(401, "Invalid sign-in")
        return str(uid)
    except urllib.error.HTTPError as e:
        if e.code in (400, 401, 403):
            raise HTTPException(401, "Please sign in again")
        raise HTTPException(503, "Sign-in service unavailable")
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(503, "Sign-in service unavailable")


def _client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    return (fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "unknown"))[:64]


def hit(key: str, limit: Tuple[int, int]) -> None:
    """Sliding-window limiter. Raises 429 when `key` made more than limit[0] requests in limit[1] seconds."""
    max_req, window = limit
    now = time.monotonic()
    with _LOCK:
        q = _HITS.setdefault(key, deque())
        while q and now - q[0] > window:
            q.popleft()
        if len(q) >= max_req:
            retry = max(1, int(window - (now - q[0])))
            raise HTTPException(429, "Too many requests. Please slow down.", headers={"Retry-After": str(retry)})
        q.append(now)
        if len(_HITS) > 5000:                                    # keep memory bounded
            for k in [k for k, v in _HITS.items() if not v or now - v[-1] > window][:1000]:
                _HITS.pop(k, None)


def _identify(request: Request) -> str:
    if not auth_enabled():
        return "ip:" + _client_ip(request)
    h = request.headers.get("authorization", "")
    if not h.lower().startswith("bearer ") or len(h) > 4096:
        raise HTTPException(401, "Please sign in to use predictions")
    token = h[7:].strip()
    key = hashlib.sha256(token.encode()).hexdigest()
    now = time.time()
    with _LOCK:
        hit_ = _CACHE.get(key)
    if hit_ and hit_[0] > now:
        return "user:" + hit_[1]
    uid = _verify_with_supabase(token)
    with _LOCK:
        if len(_CACHE) > 1000:
            _CACHE.clear()
        _CACHE[key] = (now + _CACHE_TTL, uid)
    return "user:" + uid


def guard_predict(request: Request) -> str:
    who = _identify(request)
    hit("p:" + who, config.RATE_PREDICT)
    return who


def guard_batch(request: Request) -> str:
    who = _identify(request)
    hit("b:" + who, config.RATE_BATCH)
    return who


def guard_chat(request: Request) -> str:
    """The chatbot is public, so it is limited per IP address (short window and daily)."""
    ip = _client_ip(request)
    hit("c:" + ip, config.RATE_CHAT)
    hit("cd:" + ip, config.RATE_CHAT_DAY)
    return ip


def reset_state() -> None:
    """Used by tests."""
    with _LOCK:
        _CACHE.clear()
        _HITS.clear()
