"""The whole chatbot turn, as small functions so each can be evaluated on its own:

   check_input -> (follow-up rewrite) -> retrieve -> answerability / scope -> generate -> check_output -> response
"""
import re
import time
from typing import Callable, Dict, List, Optional

from app.rag import guardrails as g
from app.rag.generator import LLM_NO_ANSWER, extractive_answer, last_llm_error, llm_answer, llm_available
from app.rag.retriever import Hit, Retriever, get_retriever
from app.rag.text import split_sentences, tokenize

# Answerability thresholds. They were tuned on the DEV split of rag_eval/golden_set.json and reported on the TEST split.
MIN_COVERAGE = 0.55          # share of the question's (idf-weighted) words found in the best chunk
MIN_ANSWER_COVERAGE = 0.4    # share of the question's words that the chosen sentences themselves contain
MAX_UNKNOWN_SHARE = 0.2      # more than this share of unknown content words: the topic is not in the documents
MIN_SCORE = 2.2              # BM25 score of the best chunk
OFFTOPIC_COVERAGE = 0.45     # below this and with no BankPulse keyword in the question: off-topic rather than "not found"
CONTEXT_CHUNKS = 4
_FOLLOWUP = re.compile(r"^(and|also|what about|how about|why|how|what|where|can it|does it|is it|are they|more|tell me more|explain)\b", re.I)

SOURCE_TITLE_MAX = 60
_COUNT_Q = re.compile(r"\bhow (many|much)\b|\b(kitni|kitna|kitne)\b", re.I)


def _response(status: str, answer: str, reason: Optional[str] = None, sources: Optional[List[Dict]] = None,
              confidence: float = 0.0, flags: Optional[List[g.Flag]] = None, mode: str = "none", t0: float = 0.0,
              debug: Optional[Dict] = None) -> Dict:
    out = {"status": status, "answer": answer, "reason": reason, "sources": sources or [],
           "confidence": round(confidence, 2), "mode": mode,
           "flags": [f.as_dict() for f in (flags or [])], "latency_ms": int((time.perf_counter() - t0) * 1000)}
    if debug is not None:
        out["debug"] = debug
    return out


def _cite(answer: str, hits: List[Hit], idf: Dict[str, float], max_sources: int = 2) -> List[str]:
    """Ids of the retrieved chunks that really contain the answer's words (an LLM may draw on any of the passages it was given)."""
    toks = set(tokenize(answer))
    total = sum(idf.get(t, 1.0) for t in toks) or 1.0
    scored = []
    for h in hits:
        have = set(tokenize(h.chunk["text"] + " " + h.chunk["title"]))
        scored.append((sum(idf.get(t, 1.0) for t in toks & have) / total, h.chunk["id"]))
    scored.sort(key=lambda x: -x[0])
    chosen = [cid for sc, cid in scored[:max_sources] if sc >= 0.25]
    return chosen or [scored[0][1]]


def _sources(retriever: Retriever, hits: List[Hit], used_ids: List[str]) -> List[Dict]:
    by_id = {h.chunk["id"]: h.chunk for h in hits}
    seen, out = set(), []
    for cid in used_ids:
        c = by_id.get(cid)
        if c and c["section"] not in seen:
            seen.add(c["section"])
            out.append({"id": c["id"], "title": c["title"][:SOURCE_TITLE_MAX], "section": c["section"]})
    return out[:3]


_PLACEHOLDER = re.compile(r"\[[A-Z_]+\]")


def _strip_masked(clean: str) -> str:
    """'Mail me at [EMAIL]. How many rows can I upload?' -> 'How many rows can I upload?'  (a sentence that only carries
    contact details is chatter, not part of the question)."""
    from app.rag.text import split_sentences
    sents = split_sentences(clean)
    kept = [x for x in sents if not _PLACEHOLDER.search(x)]
    return _PLACEHOLDER.sub(" ", " ".join(kept) if kept else clean)


def build_query(question: str, history: Optional[List[str]]) -> str:
    """A short follow-up like 'why?' or 'and the limits?' is searched together with the previous question."""
    if not history:
        return question
    toks = tokenize(question)
    if len(toks) <= 3 and (not g.in_domain_hint(question) or _FOLLOWUP.match(question.strip())):
        return history[-1] + " " + question
    return question


def _has_number(text: str) -> bool:
    from app.rag.generator import _DIGITS
    return bool(_DIGITS.search(text))


def _number_about_question(retriever: Retriever, query: str, answer: str) -> bool:
    """For 'how many / how much': some sentence must contain a number AND one of the question's own words."""
    from app.rag.text import split_sentences
    _, groups = retriever.analyze(query)
    skip = set(tokenize("bankpulse"))
    words = {t for t, _ in groups if t not in skip} | {a for t, al in groups if t not in skip for a in al}
    return any(_has_number(s) and (words & set(tokenize(s))) for s in split_sentences(answer))


def _answer_coverage(retriever: Retriever, query: str, answer: str) -> float:
    """Idf-weighted share of the question's words (or their synonyms) that occur in the answer sentences."""
    _, groups = retriever.analyze(query)
    skip = set(tokenize("bankpulse"))
    groups = [(t, a) for t, a in groups if t not in skip]
    if not groups:
        return 1.0
    toks = set(tokenize(answer))
    unknown = sorted(retriever.idf.values())[int(0.9 * (len(retriever.idf) - 1))]
    tot = got = 0.0
    for t, alts in groups:
        w = retriever.idf.get(t, unknown)
        tot += w
        if t in toks or any(x in toks for x in alts):
            got += w
    return got / tot if tot else 1.0


def is_answerable(top: Optional[Hit], unknown_share: float = 0.0) -> bool:
    return bool(top) and top.coverage >= MIN_COVERAGE and top.score >= MIN_SCORE and unknown_share <= MAX_UNKNOWN_SHARE


def answer_question(message: str, history: Optional[List[str]] = None, retriever: Optional[Retriever] = None,
                    generator: Optional[Callable] = None, debug: bool = False) -> Dict:
    """One chatbot turn. Never raises for user input; always returns a dict with a status:
       answered | no_answer | refused."""
    t0 = time.perf_counter()
    retriever = retriever or get_retriever()

    # 1. input guardrails ------------------------------------------------------------------------------
    clean, flags = g.check_input(message)
    blocked = g.blocking(flags)
    if blocked:
        key = g.refusal_key(blocked)
        return _response("refused", g.REFUSALS.get(key, g.REFUSALS["off_topic"]), reason=blocked.category, flags=flags, t0=t0)

    # 2. history: earlier questions, sanitised with the same guardrails -------------------------------------
    prev: List[str] = []
    for h in (history or [])[-3:]:
        hc, hf = g.check_input(h)
        if hc and not g.blocking(hf):
            prev.append(hc)
    query = build_query(_strip_masked(clean), prev)                       # masked placeholders carry no meaning for search

    if g.is_calculation(clean):                                  # "what is 15 times 12?" is a calculator question, not a BankPulse one
        return _response("refused", g.REFUSALS["off_topic"], reason="off_topic", flags=flags, t0=t0)

    # 3. retrieve --------------------------------------------------------------------------------------
    hits = retriever.search(query, k=CONTEXT_CHUNKS + 2)
    top = hits[0] if hits else None
    dbg = {"query": query, "top": [(h.chunk["id"], round(h.score, 2), round(h.coverage, 2)) for h in hits[:4]]} if debug else None

    # 4. scope + answerability -------------------------------------------------------------------------
    if not is_answerable(top, retriever.unknown_share(query)):
        offtopic = (not g.in_domain_hint(query)) and (top is None or top.coverage < OFFTOPIC_COVERAGE)
        if offtopic:
            return _response("refused", g.REFUSALS["off_topic"], reason="off_topic", flags=flags, t0=t0, debug=dbg)
        return _response("no_answer", g.REFUSALS["no_answer"], reason="not_in_knowledge_base", flags=flags,
                         confidence=top.coverage if top else 0.0, t0=t0, debug=dbg)

    # 5. generate (extractive by default, optional LLM) ---------------------------------------------------
    context_hits = hits[:CONTEXT_CHUNKS]
    ctx_text = " ".join(h.chunk["text"] + " " + h.chunk["title"] for h in context_hits)
    mode = "extractive"
    draft, used = extractive_answer(retriever, query, context_hits, CONTEXT_CHUNKS)
    if generator is not None or llm_available():
        gen = generator or (lambda q, hs: llm_answer(q, hs, CONTEXT_CHUNKS))
        llm_text = gen(clean, context_hits)
        if llm_text == LLM_NO_ANSWER:                            # the model read the passages and found no answer: believe it
            return _response("no_answer", g.REFUSALS["no_answer"], reason="llm_found_no_answer", flags=flags, t0=t0,
                             confidence=top.coverage, debug=dbg)
        if not llm_text and generator is None:                    # the API call produced nothing: say why (diagnostics only)
            flags = flags + [g.Flag("llm_unavailable", "drop", last_llm_error() or "unknown")]
        if llm_text:
            safe_llm, llm_flags = g.check_output(llm_text, ctx_text, retriever.idf)
            if safe_llm and not any(f.category == "output_unsupported" for f in llm_flags):
                draft, mode, used = safe_llm, "llm", _cite(safe_llm, context_hits, retriever.idf)
                flags = flags + llm_flags
            else:
                ctx_tokens = set(tokenize(ctx_text))
                bad = [x for x in split_sentences(llm_text) if not g.supported(x, ctx_tokens, retriever.idf, ctx_text)]
                sample = g.mask_pii(" | ".join(bad[:2]))[0][:220] or "blocked by the output guardrail"      # internal diagnostics, personal data masked
                flags = flags + [g.Flag("llm_rejected", "drop", sample)] + llm_flags

    # 5b. the chosen sentences must really answer the question: cover its words and, for "how many", contain a number
    if draft and mode == "extractive":
        if _COUNT_Q.search(query) and not _number_about_question(retriever, query, draft):
            return _response("no_answer", g.REFUSALS["no_answer"], reason="no_number_for_count_question", flags=flags, t0=t0, debug=dbg)
        if _answer_coverage(retriever, query, draft) < MIN_ANSWER_COVERAGE:
            return _response("no_answer", g.REFUSALS["no_answer"], reason="answer_does_not_cover_question", flags=flags,
                             confidence=top.coverage, t0=t0, debug=dbg)

    # 6. output guardrails -----------------------------------------------------------------------------
    safe, out_flags = g.check_output(draft, ctx_text, retriever.idf)
    flags = flags + out_flags
    if not safe:
        blocked_out = any(f.action == "block" for f in out_flags)
        return _response("refused" if blocked_out else "no_answer",
                         g.REFUSALS["output_blocked" if blocked_out else "no_answer"],
                         reason="output_guardrail" if blocked_out else "not_in_knowledge_base", flags=flags, t0=t0, debug=dbg)
    return _response("answered", safe, sources=_sources(retriever, context_hits, used), confidence=top.coverage,
                     flags=[f for f in flags if f.category not in ("empty",)], mode=mode, t0=t0, debug=dbg)
