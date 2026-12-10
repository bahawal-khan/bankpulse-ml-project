"""Server-sent events for the chatbot.

Why the answer is streamed only AFTER it has been checked: the output guardrail (every sentence must be supported by the
retrieved text) needs the whole answer. Streaming raw model tokens would show unchecked text, so the pipeline runs first
(a few milliseconds in the default extractive mode) and the verified answer is then delivered progressively.
"""
import asyncio
import json
import re
from typing import AsyncIterator, Dict

_TOKEN = re.compile(r"\S+\s*")


def sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def tokens(text: str, words: int = 2):
    """Split into small pieces that keep their own whitespace, so joining them gives back the exact text."""
    parts = _TOKEN.findall(text)
    lead = text[: len(text) - len(text.lstrip())]
    pieces = ["".join(parts[i:i + words]) for i in range(0, len(parts), words)]
    if lead and pieces:
        pieces[0] = lead + pieces[0]
    return pieces


async def events(out: Dict, delay: float = 0.0) -> AsyncIterator[str]:
    """start -> token* -> done. `done` carries everything except the text (status, sources, confidence, flags...)."""
    yield sse("start", {"status": out["status"]})
    for piece in tokens(out["answer"]):
        yield sse("token", {"t": piece})
        if delay:
            await asyncio.sleep(delay)
    meta = {k: v for k, v in out.items() if k not in ("answer", "debug")}
    # public output: flag CATEGORIES only. Flag details can hold internal diagnostics (e.g. a rejected model answer).
    meta["flags"] = sorted({f["category"] if isinstance(f, dict) else str(f) for f in out.get("flags", [])
                            if not isinstance(f, dict) or f.get("action") in ("block", "mask", "drop")})
    meta["chars"] = len(out["answer"])
    yield sse("done", meta)
