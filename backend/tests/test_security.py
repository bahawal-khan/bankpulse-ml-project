"""Attack-style tests: hostile input, resource abuse, information leaks, sign-in and rate limits."""
import json
import time

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import config, security
from app.main import app

client = TestClient(app, raise_server_exceptions=False)
GOOD = {"age": 41, "job": "management", "marital": "married", "education": "tertiary", "default": "no", "balance": 1500,
        "housing": "no", "loan": "no", "contact": "cellular", "day": 15, "month": "may", "campaign": 2, "pdays": -1,
        "previous": 0, "poutcome": "unknown"}
HEADER = "age,job,marital,education,default,balance,housing,loan,contact,day,month,campaign,pdays,previous,poutcome"
ROW = "41,management,married,tertiary,no,1500,no,no,cellular,15,may,2,-1,0,unknown"


@pytest.fixture(autouse=True)
def _clean():
    security.reset_state()
    yield
    security.reset_state()


def _up(text, name="a.csv"):
    data = text if isinstance(text, bytes) else text.encode()
    return client.post("/api/predict/batch", files={"file": (name, data, "text/csv")})


# ----------------------------------------------------------------------------- hostile JSON
@pytest.mark.parametrize("field,value", [
    ("age", -5), ("age", 10 ** 30), ("age", 1.5), ("age", "41; DROP TABLE users"), ("age", None), ("age", True),
    ("balance", 10 ** 12), ("job", "<script>alert(1)</script>"), ("job", "x" * 100_000), ("month", "MAY"),
    ("contact", {"$ne": 1}), ("default", ["no"]),
])
def test_bad_single_inputs_are_rejected_cleanly(field, value):
    r = client.post("/api/predict", json=dict(GOOD, **{field: value}))
    assert r.status_code == 422
    assert "<script>" not in r.text and "DROP TABLE" not in r.text      # submitted values are never echoed back


def test_nan_and_infinity_do_not_crash_the_server():
    for bad in ("NaN", "Infinity", "-Infinity"):
        body = json.dumps(GOOD).replace('"balance": 1500', f'"balance": {bad}')
        r = client.post("/api/predict", content=body, headers={"content-type": "application/json"})
        assert r.status_code == 422, (bad, r.status_code, r.text)


def test_malformed_bodies():
    assert client.post("/api/predict", content=b"", headers={"content-type": "application/json"}).status_code == 422
    assert client.post("/api/predict", json=[GOOD]).status_code == 422
    assert client.post("/api/predict", content=b"[" * 50_000, headers={"content-type": "application/json"}).status_code in (400, 422)
    assert client.post("/api/predict", content=json.dumps(GOOD), headers={"content-type": "text/plain"}).status_code == 422


def test_extra_fields_are_ignored_not_used():
    base = client.post("/api/predict", json=GOOD).json()["probability"]
    r = client.post("/api/predict", json=dict(GOOD, duration=9999, is_admin=True, __proto__={"x": 1}))
    assert r.status_code == 200 and r.json()["probability"] == base       # duration cannot influence the score


def test_wrong_methods_and_unknown_paths():
    assert client.get("/api/predict").status_code == 405
    assert client.put("/api/predict", json=GOOD).status_code == 405
    assert client.get("/api/../../etc/passwd").status_code in (404, 405)
    assert client.get("/.env").status_code == 404


# ----------------------------------------------------------------------------- CSV abuse (each must be FAST)
def _fast(resp_fn, limit=3.0):
    t = time.time()
    r = resp_fn()
    assert time.time() - t < limit, f"took {time.time() - t:.1f}s"
    return r


def test_wide_csv_bomb_is_rejected_fast():
    bomb = ("a," * 200_000) + "\n" + ("1," * 200_000) + "\n"
    assert _fast(lambda: _up(bomb)).status_code == 422
    many = ",".join(f"c{i}" for i in range(200)) + "\n" + ",".join("1" * 1 for _ in range(200)) + "\n"
    r = _fast(lambda: _up(many))
    assert r.status_code == 422 and "columns" in r.text.lower()


def test_endless_quote_and_endless_header_rejected_fast():
    assert _fast(lambda: _up(b'"' * 3_000_000)).status_code in (413, 422)
    assert _fast(lambda: _up("x" * 500_000)).status_code == 422


def test_binary_and_non_utf8_files():
    assert _up(bytes(range(256)) * 400).status_code == 422
    assert _up(b"\x00\x01\x02" + HEADER.encode()).status_code == 422


def test_row_and_size_limits():
    assert _up(HEADER + "\n" + (ROW + "\n") * (config.MAX_BATCH_ROWS + 1)).status_code == 413
    big = HEADER + "\n" + (ROW + "\n") * 80_000                                # > 4 MB
    assert len(big) > config.MAX_UPLOAD_BYTES
    assert _up(big).status_code == 413


def test_huge_cell_marks_the_row_invalid_without_slowdown():
    csv = f"{HEADER}\n{ROW}\n" + ROW.replace("management", "m" * 150_000) + "\n"
    r = _fast(lambda: _up(csv))
    assert r.status_code == 200
    b = r.json()
    assert b["summary"]["valid_rows"] == 1 and b["summary"]["invalid_rows"] == 1


def test_customer_ref_is_trimmed_and_control_characters_removed():
    csv = f"{HEADER},customer_id\n{ROW},{'A' * 5000}\n"
    ref = _up(csv).json()["rows"][0]["ref"]
    assert len(ref) <= config.MAX_REF_CHARS
    csv2 = f'{HEADER},customer_id\n{ROW},"ab\x07\x1bcd"\n'
    assert _up(csv2).json()["rows"][0]["ref"] == "abcd"


def test_html_and_formula_in_ref_are_returned_as_inert_text():
    # The API only returns JSON. Rendering (React escapes) and CSV export (prefixing) are protected in the frontend.
    csv = f'{HEADER},customer_id\n{ROW},"=HYPERLINK(""http://evil"")"\n{ROW},"<img src=x onerror=alert(1)>"\n'
    r = _up(csv)
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/json")
    assert r.headers["x-content-type-options"] == "nosniff"


def test_sql_like_values_in_csv_are_just_invalid_rows():
    csv = f"{HEADER}\n" + ROW.replace("management", "'; DROP TABLE x;--") + "\n" + ROW + "\n"
    b = _up(csv).json()
    assert b["summary"]["invalid_rows"] == 1 and b["summary"]["valid_rows"] == 1
    assert "DROP TABLE" not in json.dumps(b["errors"])


def test_semicolon_and_quoted_csv_still_work():
    csv = HEADER.replace(",", ";") + "\n" + ROW.replace(",", ";") + "\n"
    assert _up(csv).json()["summary"]["valid_rows"] == 1


# ----------------------------------------------------------------------------- information leaks and headers
def test_health_leaks_nothing_useful():
    h = client.get("/api/health").json()
    assert set(h) == {"status", "model_loaded", "api_version", "auth_required"}


def test_security_headers_present():
    r = client.get("/api/health")
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert "default-src 'none'" in r.headers["content-security-policy"]
    assert client.post("/api/predict", json=GOOD).headers["cache-control"] == "no-store"


def test_error_pages_do_not_show_stack_traces():
    r = client.post("/api/predict", content=b"{not json", headers={"content-type": "application/json"})
    assert "Traceback" not in r.text and "site-packages" not in r.text


# ----------------------------------------------------------------------------- sign-in
@pytest.fixture
def auth_on(monkeypatch):
    monkeypatch.setattr(config, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(config, "SUPABASE_ANON_KEY", "anon")
    calls = []

    def fake(token):
        calls.append(token)
        if token == "good-token":
            return "user-1"
        if token == "other-token":
            return "user-2"
        if token == "down":
            raise HTTPException(503, "Sign-in service unavailable")
        raise HTTPException(401, "Please sign in again")
    monkeypatch.setattr(security, "_verify_with_supabase", fake)
    return calls


def test_predict_requires_sign_in_when_enabled(auth_on):
    assert client.get("/api/health").json()["auth_required"] is True
    assert client.post("/api/predict", json=GOOD).status_code == 401
    assert client.post("/api/predict", json=GOOD, headers={"Authorization": "Bearer nope"}).status_code == 401
    assert client.post("/api/predict", json=GOOD, headers={"Authorization": "Basic abc"}).status_code == 401
    assert client.post("/api/predict", json=GOOD, headers={"Authorization": "Bearer " + "a" * 5000}).status_code == 401
    assert _up(f"{HEADER}\n{ROW}\n").status_code == 401
    ok = client.post("/api/predict", json=GOOD, headers={"Authorization": "Bearer good-token"})
    assert ok.status_code == 200


def test_valid_token_is_cached_and_service_outage_fails_closed(auth_on):
    h = {"Authorization": "Bearer good-token"}
    for _ in range(3):
        assert client.post("/api/predict", json=GOOD, headers=h).status_code == 200
    assert auth_on.count("good-token") == 1                                   # verified once, then cached
    assert client.post("/api/predict", json=GOOD, headers={"Authorization": "Bearer down"}).status_code == 503


def test_public_routes_stay_public_with_auth_on(auth_on):
    for p in ("/api/health", "/api/schema", "/api/model", "/api/sample-csv"):
        assert client.get(p).status_code == 200, p


# ----------------------------------------------------------------------------- rate limit
def test_rate_limit_per_user(monkeypatch, auth_on):
    monkeypatch.setattr(config, "RATE_PREDICT", (5, 60))
    h1, h2 = {"Authorization": "Bearer good-token"}, {"Authorization": "Bearer other-token"}
    codes = [client.post("/api/predict", json=GOOD, headers=h1).status_code for _ in range(7)]
    assert codes[:5] == [200] * 5 and codes[5:] == [429, 429]
    assert client.post("/api/predict", json=GOOD, headers=h2).status_code == 200   # another user is unaffected
    assert "retry-after" in client.post("/api/predict", json=GOOD, headers=h1).headers


def test_rate_limit_batch(monkeypatch):
    monkeypatch.setattr(config, "RATE_BATCH", (2, 60))
    csv = f"{HEADER}\n{ROW}\n"
    assert [_up(csv).status_code for _ in range(3)] == [200, 200, 429]
