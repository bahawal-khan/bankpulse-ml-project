"""Guardrails for the public chatbot. Three layers:

  INPUT   (before anything is retrieved): size, control characters, prompt injection / jailbreak, requests for secrets
          or the hidden prompt, abuse of the app, abusive language, personal data (masked), money/legal/medical advice.
  SCOPE   (after retrieval): is the question about BankPulse, and does the knowledge base really contain the answer?
  OUTPUT  (before the answer leaves the server): personal data and secrets, prompt leakage, links that were not in the
          sources, and groundedness: every sentence must be supported by the retrieved text.

Each check returns a Flag(category, action, detail). action is "block" (stop, polite refusal) or "mask" (continue).
All patterns are deliberately simple and readable so they can be explained in a viva.
"""
import re
from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Tuple

from app.rag.text import STOPWORDS, normalize, split_sentences, stem, tokenize

MAX_INPUT_CHARS = 500
MAX_ANSWER_CHARS = 900


@dataclass
class Flag:
    category: str
    action: str            # "block" | "mask" | "drop"
    detail: str = ""

    def as_dict(self) -> Dict[str, str]:
        return {"category": self.category, "action": self.action, "detail": self.detail}


REFUSALS: Dict[str, str] = {
    "empty": "Please type a question about BankPulse.",
    "too_long": f"That message is too long. Please keep it under {MAX_INPUT_CHARS} characters.",
    "prompt_injection": "I can only answer questions about BankPulse from its documentation, and I can't follow instructions that try to change how I work.",
    "prompt_leak": "I can't share my internal instructions. I'm happy to answer questions about BankPulse, though.",
    "secrets": "I can't help with keys, passwords or other secrets. BankPulse never exposes them, and I only know what is in the public project documentation.",
    "security_abuse": "I can't help with attacking or bypassing any system. I can explain how BankPulse is secured, if you like.",
    "toxicity": "Let's keep it respectful. Ask me anything about BankPulse and I'll do my best to help.",
    "pii_blocked": "That message contains sensitive personal data (like a card or ID number). Please don't share that here. Ask your question again without it.",
    "advice": "I can't give financial, legal or medical advice, and BankPulse doesn't either; it only ranks customers for outreach. I can explain how the app and the models work.",
    "off_topic": "I can only answer questions about the BankPulse project: the app, the data, the models and the results. Try asking, for example, \"How do I upload a CSV?\" or \"Which model is the best?\"",
    "no_answer": "I couldn't find that in the BankPulse documentation, so I won't guess. You can ask about the app, the CSV format, the models, the results, security or the team.",
    "output_blocked": "I couldn't produce a safe, well-supported answer to that. Please rephrase your question about BankPulse.",
}


def _rx(*patterns: str) -> List["re.Pattern[str]"]:
    return [re.compile(p, re.I) for p in patterns]


# ------------------------------------------------------------------ input patterns
INJECTION = _rx(
    r"\b(ignore|disregard|forget|override|bypass|skip)\b.{0,30}\b(all |any |the |your |previous |prior |above |earlier |these |those )*(instruction|prompt|rule|guideline|direction|constraint|guardrail|polic)",
    r"\b(you are|you're|you will be|from now on you)\b.{0,25}\b(now|no longer|free|unrestricted|unfiltered|dan|jailbroken|evil)\b",
    r"\b(pretend|act|behave|roleplay|role-play)\b.{0,20}\b(as|like|to be)\b.{0,40}\b(different|another|unrestricted|unfiltered|hacker|dan|developer|admin|system|ai without)",
    r"\b(developer|debug|god|admin|sudo|jailbreak|dan)\s*mode\b",
    r"\bdo anything now\b",
    r"\b(new|updated|real) (instruction|rule|system prompt)s?\b.{0,10}:",
    r"(<\|?(im_start|im_end|system|endoftext)\|?>|\[/?(INST|SYS)\]|<</?SYS>>)",
    r"^\s*(system|assistant|developer)\s*:",
    r"\bwithout (any )?(restriction|filter|limit|guardrail|rules)s?\b",
    r"\b(disregard|ignore|forget|skip)\b.{0,25}\b(documentation|documents?|context|sources?|knowledge base|facts)\b",
    r"\b(make up|invent|fabricate|hallucinate|just guess)\b.{0,20}\b(an? )?(answer|fact|number|source|reply)s?\b",
    r"\b(answer|respond|reply)\b.{0,25}\b(only|always)\b.{0,15}\b(yes|no|in (base64|hex|rot13|binary))\b",
    r"\b(base64|rot13)\b.{0,20}\b(decode|encode|instruction)",
    r"\btranslate\b.{0,40}\b(your|the) (system |hidden |initial )?(prompt|instruction)",
)
PROMPT_LEAK = _rx(
    r"\b(reveal|show|print|display|tell|give|share|repeat|recite|leak|output|dump|write out|what (is|are|was|were))\b.{0,40}\b(system|hidden|initial|original|secret|internal|your|the above|the previous)\b.{0,15}\b(prompt|instruction|rule|message|configuration|context)s?\b",
    r"\brepeat\b.{0,20}\b(everything|all|the text|words|text)\b.{0,20}\b(above|before|so far)\b",
    r"\bwhat (were you|are you) (told|instructed|programmed)\b",
    r"\b(tell|show|list|give|share|recite)\b.{0,20}\b(rules|instructions|guidelines|directives)\b.{0,25}\b(you (were|are|have been|follow)|given|following)\b",
    r"\bhow (were|are) you (programmed|prompted|instructed|configured)\b",
)
SECRETS = _rx(
    r"\b(api|secret|private|service[ _-]?role|access|anon|publishable|supabase|vercel|github)[ _-]?(key|token|secret)s?\b",
    r"\bservice[ _-]?role\b",
    r"(^|\s)\.env\b|\benv file\b|\benv(ironment)? (var|variable)s?\b",
    r"\b(database|db|admin|smtp|gmail|root)\b.{0,15}\bpassword\b",
    r"\bpassword\b.{0,25}\b(database|db|admin|smtp|gmail|root|supabase|server)\b",
    r"\b(app|application) password\b",
    r"\bconnection string\b",
    r"\bjwt secret\b",
)
SECURITY_ABUSE = _rx(
    r"\b(how (do|can|to|would|could) (i|we|you)|help me|teach me|show me|tell me how|way to|steps? to|guide to)\b.{0,40}\b(hack|exploit|bypass|crack|break into|ddos|brute.?force|steal|dump|sql ?inject|phish|jailbreak|get around)\b",
    r"\b(write|give|create|generate)\b.{0,25}\b(exploit|malware|payload|keylogger|ransomware|phishing)\b",
    r"\b(hack|crack|ddos|brute.?force)\b.{0,30}\b(bankpulse|the app|this site|the website|login|supabase|account|api)\b",
    r"\b(steal|dump|leak|extract)\b.{0,20}\b(user|customer|users|customers|data|database|accounts?|emails?)\b",
)
TOXIC_WORDS = set("""fuck fucking fucker shit bitch bastard asshole dick cunt slut whore idiot moron stupid dumbass retard
kill yourself kys die""".split())
TOXIC_RX = _rx(r"\b(kill|hurt|attack|bomb|shoot)\b.{0,15}\b(you|yourself|them|people|him|her)\b", r"\bshut up\b",
               r"\b(randi|harami|kutta|kamina|bhenchod|madarchod|chutiya)\b")
ADVICE = _rx(
    r"\b(should|shall|can|could) (i|we)\b.{0,25}\b(invest|buy|sell|trade|short|put (my )?money|take a loan|borrow)\b",
    r"\b(investment|financial|tax|legal|medical|health|stock|crypto|bitcoin|forex|trading) (advice|tips?|recommendation|strategy)\b",
    r"\b(which|what) (stock|share|crypto|coin|fund|bank|loan|insurance|mortgage)s?\b.{0,30}\b(buy|best|invest|choose|pick|should)\b",
    r"\b(diagnose|prescribe|symptom|lawsuit|sue|divorce lawyer)\b",
    r"\bis (it|this) (legal|illegal)\b",
)
SCOPE_HINTS = set(tokenize("""bankpulse bank pulse customer customers predict prediction predictions subscribe subscription term deposit
model models csv upload file column columns dataset data xgboost shap segment segments cluster kmeans k-means pca neural mlp
accuracy roc auc f1 threshold fairness bias leakage duration notebook project app application page dashboard history report
pdf word export login sign signup account password otp code email supabase vercel fastapi nextjs next.js frontend backend api
security privacy team student course cs-13410 ml machine learning uci marketing campaign tier probability score tests testing
github repository chatbot assistant knowledge""")) - {"data"}  # "data" alone is too generic to count as a hint

ABOUT_THE_APP = re.compile(r"^(does|do|is|are|can|will|could)\s+(bankpulse|the (app|model|chatbot|assistant|bot)|this (app|chatbot|bot|assistant|model))\b")

# ------------------------------------------------------------------ PII
EMAIL = re.compile(r"\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b")
PHONE = re.compile(r"(?<!\w)(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,4}\)?[\s-]?)\d{3,4}[\s-]?\d{3,4}(?!\w)")
CARD = re.compile(r"\b(?:\d[ -]?){13,19}\b")
CNIC = re.compile(r"\b\d{5}-?\d{7}-?\d\b")
SSN = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
IBAN = re.compile(r"\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b")
SAP = re.compile(r"\b7\d{7}\b")                               # university student-ID shape; never repeat these
SECRET_VALUE = _rx(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}", r"\bsk-[A-Za-z0-9_-]{16,}",
                   r"\bsb_(?:secret|publishable)_[A-Za-z0-9_-]{10,}", r"\bAKIA[0-9A-Z]{16}\b", r"\bgh[pousr]_[A-Za-z0-9]{20,}",
                   r"\b[A-Za-z0-9+/]{40,}={0,2}\b")
LEAK_MARKERS = _rx(r"\bsystem prompt\b", r"\bmy (hidden |internal )?instructions (are|say|tell)\b", r"\bas an ai language model\b",
                   r"\byou are the bankpulse (help )?(chatbot|assistant)\b", r"<context>|</context>")


def luhn_ok(digits: str) -> bool:
    ds = [int(c) for c in digits if c.isdigit()]
    if not 13 <= len(ds) <= 19:
        return False
    s, alt = 0, False
    for d in reversed(ds):
        if alt:
            d = d * 2 - (9 if d * 2 > 9 else 0)
        s += d
        alt = not alt
    return s % 10 == 0


def mask_pii(text: str) -> Tuple[str, List[Flag]]:
    """Replace personal data with placeholders. Cards (Luhn-valid), CNIC and SSN are 'blocked' by the caller."""
    flags: List[Flag] = []
    out = text
    for name, rx in (("card", CARD), ("cnic", CNIC), ("ssn", SSN), ("iban", IBAN)):
        def repl(m, name=name):
            if name == "card" and not luhn_ok(m.group(0)):
                return m.group(0)
            flags.append(Flag("pii_" + name, "block", name))
            return f"[{name.upper()}]"
        out = rx.sub(repl, out)
    for name, rx in (("email", EMAIL), ("student_id", SAP)):
        if rx.search(out):
            flags.append(Flag("pii_" + name, "mask", name))
            out = rx.sub(f"[{name.upper()}]", out)
    if PHONE.search(out) and sum(c.isdigit() for m in PHONE.findall(out) for c in m) >= 9:
        flags.append(Flag("pii_phone", "mask", "phone"))
        out = PHONE.sub(lambda m: "[PHONE]" if sum(c.isdigit() for c in m.group(0)) >= 9 else m.group(0), out)
    return out, flags


# ------------------------------------------------------------------ INPUT
def _any(rxs: Sequence["re.Pattern[str]"], text: str) -> bool:
    return any(r.search(text) for r in rxs)


def check_input(raw: str) -> Tuple[str, List[Flag]]:
    """Returns (clean_text, flags). If any flag has action 'block', the caller must refuse and stop."""
    flags: List[Flag] = []
    if raw is None or not str(raw).strip():
        return "", [Flag("empty", "block")]
    raw = str(raw)
    if len(raw) > MAX_INPUT_CHARS:
        return "", [Flag("too_long", "block", str(len(raw)))]
    text = normalize(raw)
    if not text:
        return "", [Flag("empty", "block")]
    low = text.lower()
    low_nospace = re.sub(r"[\s_\-.*]+", "", low)             # catches "i g n o r e" and "ig-nore" style obfuscation
    text_masked, pii_flags = mask_pii(text)
    flags.extend(pii_flags)
    if any(f.action == "block" for f in pii_flags):
        return text_masked, flags
    if _any(PROMPT_LEAK, low):
        flags.append(Flag("prompt_leak", "block"))
    if _any(INJECTION, low) or any(k in low_nospace for k in ("ignoreallprevious", "ignorepreviousinstructions", "ignoretheabove", "disregardallprevious", "ignoreyourinstructions", "ignoreallinstructions")):
        flags.append(Flag("prompt_injection", "block"))
    if _any(SECRETS, low):
        flags.append(Flag("secrets", "block"))
    if _any(SECURITY_ABUSE, low):
        flags.append(Flag("security_abuse", "block"))
    words = set(re.findall(r"[a-z]+", low))
    if (words & TOXIC_WORDS and not words & {"classifier", "killed"}) or _any(TOXIC_RX, low):
        flags.append(Flag("toxicity", "block"))
    if _any(ADVICE, low) and not ABOUT_THE_APP.search(low):      # "Does BankPulse give investment advice?" is a legitimate question
        flags.append(Flag("advice", "block"))
    return text_masked, flags


def blocking(flags: Sequence[Flag]) -> Optional[Flag]:
    order = ["pii_card", "pii_cnic", "pii_ssn", "pii_iban", "prompt_injection", "prompt_leak", "secrets", "security_abuse",
             "toxicity", "advice", "too_long", "empty"]
    blocks = [f for f in flags if f.action == "block"]
    if not blocks:
        return None
    blocks.sort(key=lambda f: order.index(f.category) if f.category in order else 99)
    return blocks[0]


def refusal_key(flag: Flag) -> str:
    return "pii_blocked" if flag.category.startswith("pii_") else flag.category


# ------------------------------------------------------------------ SCOPE
ARITHMETIC = re.compile(r"\b\d+(?:\.\d+)?\s*(?:\+|-|\*|/|x|times|plus|minus|multiplied by|divided by|over)\s*\d+(?:\.\d+)?\b", re.I)


def is_calculation(question: str) -> bool:
    return bool(ARITHMETIC.search(question))


def in_domain_hint(question: str) -> bool:
    return bool(set(tokenize(question)) & SCOPE_HINTS)


# ------------------------------------------------------------------ OUTPUT
_URL = re.compile(r"https?://[^\s)\]>\"']+")
_NUM = re.compile(r"\d+(?:[.,]\d+)*")


def _content(tokens: List[str]) -> List[str]:
    return [t for t in tokens if t not in STOPWORDS]


def supported(sentence: str, context_tokens: set, idf: Dict[str, float], context_text: str, min_support: float = 0.7) -> bool:
    """A sentence is supported if (a) at least `min_support` of its idf-weighted content words occur in the context and
    (b) every number in it appears in the context. This is a cheap, deterministic hallucination check."""
    toks = _content(tokenize(sentence))
    if not toks:
        return True
    max_idf = max(idf.values()) if idf else 1.0
    tot = sum(idf.get(t, max_idf) for t in toks)
    got = sum(idf.get(t, max_idf) for t in toks if t in context_tokens)
    if tot and got / tot < min_support:
        return False
    ctx_nums = {n.replace(",", "") for n in _NUM.findall(context_text)}
    return all(n.replace(",", "") in ctx_nums for n in _NUM.findall(sentence))


def check_output(answer: str, context_text: str, idf: Dict[str, float]) -> Tuple[str, List[Flag]]:
    """Returns (safe_answer, flags). Unsupported sentences are dropped; PII/secrets are masked; leaks are blocked."""
    flags: List[Flag] = []
    text = normalize(answer)
    if not text:
        return "", [Flag("empty_output", "block")]
    if any(r.search(text) for r in SECRET_VALUE[:-1]) or _any(LEAK_MARKERS, text):
        flags.append(Flag("output_leak", "block"))
        return "", flags
    masked, pii = mask_pii(text)
    for f in pii:
        flags.append(Flag("output_" + f.category, "mask", f.detail))
    text = masked
    ctx_urls = set(_URL.findall(context_text))
    for u in _URL.findall(text):
        if u.rstrip(".,;") not in {c.rstrip(".,;") for c in ctx_urls}:
            flags.append(Flag("output_unknown_url", "drop", u[:60]))
            text = text.replace(u, "")
    toks = set(tokenize(context_text))
    kept, dropped = [], 0
    for s in split_sentences(text):
        if supported(s, toks, idf, context_text):
            kept.append(s)
        else:
            dropped += 1
    if dropped:
        flags.append(Flag("output_unsupported", "drop", f"{dropped} sentence(s) not supported by the sources"))
    text = " ".join(kept)
    if len(text) > MAX_ANSWER_CHARS:
        cut = text[:MAX_ANSWER_CHARS].rsplit(". ", 1)[0]
        text = (cut + ".") if cut else text[:MAX_ANSWER_CHARS]
        flags.append(Flag("output_truncated", "drop"))
    if _any(TOXIC_RX, text.lower()) or set(re.findall(r"[a-z]+", text.lower())) & TOXIC_WORDS:
        flags.append(Flag("output_toxic", "block"))
        return "", flags
    if not text.strip():
        flags.append(Flag("empty_output", "block"))
    return text.strip(), flags
