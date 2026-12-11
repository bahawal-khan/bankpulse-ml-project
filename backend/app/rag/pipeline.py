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


def _plain(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]+", " ", text.lower())).strip()


_SMALLTALK = [
    ("greet", re.compile(r"^(hi+|hii+|hello+|helo+|hey+|heya|yo|hola|salam|salaam|slam|assalam ?o ?alaikum|assalamu ?alaikum|aoa|namaste|greetings|good (morning|afternoon|evening|day))( (there|bot|assistant|bankpulse|everyone|sir|madam|bro))?$")),
    ("howru", re.compile(r"^(how are you( doing)?|how r u|how do you do|what s up|whats up|sup|kaise ho|kese ho|kaisay ho|kya haal hai|kia haal hai|aap kaise hain)( today)?$")),
    ("thanks", re.compile(r"^(thanks?|thank you|thank u|thx|ty|shukriya|shukria|jazak allah|great|awesome|nice|cool|ok|okay|got it|perfect)( (a lot|so much|very much|bankpulse|bot|assistant))*$")),
    ("bye", re.compile(r"^(bye|goodbye|good bye|see you|see ya|take care|allah hafiz|khuda hafiz|alvida)( now)?$")),
    ("who", re.compile(r"^(who are you|what are you|what is your name|your name|what can you do|what do you do|what can i ask( you| about)?|help|help me|can you help( me)?|how can you help( me)?|i need help|need help)$")),
]
_SMALLTALK_REPLY = {
    "greet": "Hi! I'm the BankPulse Assistant. I can help with how BankPulse works, the data and models, uploading a CSV, security, or the team. What would you like to know?",
    "howru": "I'm doing well, thank you! What would you like to know about BankPulse?",
    "thanks": "Glad to help! Ask me anything else about BankPulse.",
    "bye": "Goodbye! Come back any time you have a question about BankPulse.",
    "who": "I'm the BankPulse Assistant. Ask me how the app works, about the CSV format, the models and results, security and privacy, or the team. For example: \"How do I upload a CSV?\" or \"Which model is the best?\"",
}


def smalltalk_reply(text: str) -> Optional[str]:
    """Greetings, thanks, goodbyes and 'what can you do' get a friendly fixed reply instead of 'not found'."""
    t = _plain(text)
    if not t or len(t.split()) > 6:
        return None
    for kind, rx in _SMALLTALK:
        if rx.match(t):
            return _SMALLTALK_REPLY[kind]
    return None


_NAME_SET = re.compile(r"^(?:my name is|my name s|name is|call me|you can call me|mera naam|mera name|my good name is) ([a-z]{2,20})(?: ([a-z]{2,20}))?(?: hai| h)?$")
_NAME_ASK = re.compile(r"^(?:what is my name|whats my name|what s my name|do you know my name|do you remember my name|who am i|tell me my name|mera naam kya hai|mera name kya hai|mera naam kia hai)$")


_NAME_WORD = re.compile(r"\b(name|nane|nmae|naem|nam|naam|nme)\b")


def _asks_name(text: str) -> bool:
    """'what is my name', 'can you tell what is my nane ?', 'mera naam kya hai', 'do you know my name' (typos allowed)."""
    t = _plain(text)
    toks = t.split()
    if not 2 <= len(toks) <= 10 or "bankpulse" in toks:
        return False
    if _NAME_ASK.match(t):
        return True
    return bool(re.search(r"\b(my|mera|meri|mujhe|mujhy)\b", t) and _NAME_WORD.search(t)
                and re.search(r"\b(what|whats|tell|know|remember|say|who|kya|kia|bata|batao|btao|btaen)\b", t))


_NOT_NAMES = {"not", "the", "a", "an", "bankpulse", "what", "who", "kya", "kia", "hai", "h", "is", "this", "that", "my", "your", "unknown", "ignore", "system", "admin"}


def _name_in(text: str) -> Optional[str]:
    m = _NAME_SET.match(_plain(text))
    if not m or {w for w in m.groups() if w} & _NOT_NAMES:
        return None
    return " ".join(w.capitalize() for w in m.groups() if w)


def name_reply(text: str, history: Optional[List[str]]) -> Optional[str]:
    """'my name is khan' gets a friendly reply and 'what is my name' is answered from the earlier messages of THIS chat.
    Nothing is stored: the chat window sends its own earlier messages, and the name disappears when the chat is reset."""
    name = _name_in(text)
    if name:
        return f"Nice to meet you, {name}! I'm the BankPulse Assistant. What would you like to know about BankPulse?"
    if _asks_name(text):
        for h in reversed(history or []):
            found = _name_in(h)
            if found:
                return f"You told me earlier in this chat that your name is {found}. I only remember what is said in this chat window, and nothing is saved when you close it."
        return "I don't know your name yet. I only remember what is said in this chat window, and nothing is saved when you close it. You can tell me, for example: \"My name is Ali\"."
    return None


_LEAD = re.compile(r"^\s*((hi+|hii+|hello+|helo+|hey+|heya|hola|yo|salam|salaam|assalam ?o ?alaikum|assalamu ?alaikum|aoa|namaste|good (morning|afternoon|evening|day))\b"
                   r"([\s,!.:;-]+(there|bot|assistant|bankpulse|everyone|sir|madam|bro)\b)?|(thanks?|thank you|thx)( (a lot|so much))?( for (the )?(help|answer|info|reply))?\b|(excuse me|sorry|please|plz|pls|kindly|um+|uh+|so|ok(ay)?)\b)[\s,!.:;-]*", re.I)
_TRAIL = re.compile(r"[\s,;-]+(please|plz|pls|thanks|thank you|thx|shukriya)[\s.!]*(?=\?|$)|^[\s]+|[\s]+$", re.I)


def strip_courtesy(text: str) -> str:
    """'hello, what is bankpulse?' -> 'what is bankpulse?'. A greeting or 'please' in front of a question is not part of the question."""
    out, prev = text, None
    while out != prev:                                  # "hi, please tell me ..." has two such openers
        prev = out
        m = _LEAD.match(out)
        if m and m.end() < len(out.rstrip()):
            out = out[m.end():]
    out = _TRAIL.sub("", out)
    return out if len(re.findall(r"[A-Za-z0-9]", out)) >= 2 else text


_STRONG_FOLLOWUP = re.compile(r"^(and|also|then|but|what about|how about|which one|which is (better|best)|what else|more|tell me more|explain more|"
                              r"is it|does it|can it|are they|do they|what does it|how does it|how is it|why)\b", re.I)


def _is_followup_cue(question: str) -> bool:
    """Clear signs that the message depends on the previous one: 'and the limits?', 'why?', 'which one is better?'."""
    q = question.strip()
    return bool(_STRONG_FOLLOWUP.match(q)) and len(tokenize(q)) <= 5


def _could_be_followup(question: str) -> bool:
    """Short messages such as 'why?' or 'and the limits?' may refer to the previous question."""
    return len(tokenize(question)) <= 3 and (not g.in_domain_hint(question) or bool(_FOLLOWUP.match(question.strip())))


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

    chat = smalltalk_reply(clean)
    if chat:
        return _response("answered", chat, reason="smalltalk", confidence=1.0, flags=flags, mode="smalltalk", t0=t0)

    named = name_reply(clean, history)
    if named:
        return _response("answered", named, reason="smalltalk", confidence=1.0, flags=flags, mode="smalltalk", t0=t0)

    clean = strip_courtesy(clean)

    # 2. history: earlier questions, sanitised with the same guardrails -------------------------------------
    prev: List[str] = []
    for h in (history or [])[-3:]:
        hc, hf = g.check_input(h)
        if hc and not g.blocking(hf):
            prev.append(hc)
    standalone = _strip_masked(clean)                                     # masked placeholders carry no meaning for search

    if g.is_calculation(clean):                                  # "what is 15 times 12?" is a calculator question, not a BankPulse one
        return _response("refused", g.REFUSALS["off_topic"], reason="off_topic", flags=flags, t0=t0)

    # 3. retrieve: the question ALONE first. Earlier questions are added only when the question alone is not
    #    answerable and looks like a follow-up, so an unrelated earlier message ("hello") can never spoil a new question.
    query = standalone
    hits = retriever.search(query, k=CONTEXT_CHUNKS + 2)
    top = hits[0] if hits else None
    answerable = is_answerable(top, retriever.unknown_share(query))
    if prev and (_is_followup_cue(standalone) or (not answerable and _could_be_followup(standalone))):
        for earlier in reversed(prev[-2:]):
            q2 = earlier + " " + standalone
            h2 = retriever.search(q2, k=CONTEXT_CHUNKS + 2)
            t2 = h2[0] if h2 else None
            if is_answerable(t2, retriever.unknown_share(q2)) and (not answerable or t2.coverage >= (top.coverage if top else 0) - 0.05):
                query, hits, top, answerable = q2, h2, t2, True
                break
    dbg = {"query": query, "top": [(h.chunk["id"], round(h.score, 2), round(h.coverage, 2)) for h in hits[:4]]} if debug else None

    # 4. scope + answerability -------------------------------------------------------------------------
    if not answerable:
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
        llm_text = gen(clean if query == standalone else query, context_hits)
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
