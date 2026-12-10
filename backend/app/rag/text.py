"""Tiny, dependency-free text helpers shared by ingestion, retrieval and the guardrails."""
import re
import unicodedata
from typing import Dict, List

STOPWORDS = set("""a an the and or but if of to in on at by for with from as is are was were be been being do does did
have has had it its this that these those i you he she we they me my your our their them what which who whom whose how
when where why can could would should will shall may might must not no yes than then so such very also just about into
over under again more most some any each other there here up down out off only own same too s t please tell explain
give show get use used using want need like many much long big kept come comes shown mean means meaning without wat wht hw whats pls plz mera meri mere hoon hun tha thi apna apni itself themselves myself yourself
kya kia hai hain hy hn ha ka ki ke ko se mein mn me aur ye yeh wo woh kaise kese kaisay kyun kyu hota hoti hote karta
karti karte karna kar sakta sakte sakti kitna kitni kitne batao btao bataye bataen mujhe mjhy mujhay ap aap tum
""".split())

# very light suffix stripping: enough to match "predicts/predicted/predicting", "segments/segment", "models/model"
_SUFFIXES = ("ingly", "edly", "ations", "ation", "ions", "ion", "ings", "ing", "ies", "ied", "ed", "es", "ly", "s")
_TOKEN = re.compile(r"\d+(?:\.\d+)?|[a-z]+")


def stem(w: str) -> str:
    if len(w) <= 3 or w.isdigit() or re.fullmatch(r"\d+(?:\.\d+)?", w):
        return w
    for suf in _SUFFIXES:
        if w.endswith(suf) and len(w) - len(suf) >= 3:
            base = w[: -len(suf)]
            if suf in ("ies", "ied"):
                return base + "y"
            if suf == "ing" and len(base) > 3 and base[-1] == base[-2]:
                base = base[:-1]
            return base[:-1] if base.endswith("e") and len(base) > 3 else base
    return w[:-1] if w.endswith("e") and len(w) > 4 else w


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text or "")
    text = "".join(ch for ch in text if ch == "\n" or ch == "\t" or unicodedata.category(ch)[0] != "C")
    return re.sub(r"\s+", " ", text).strip()


def tokenize(text: str, keep_stop: bool = False) -> List[str]:
    toks = _TOKEN.findall(re.sub(r"[\u2019']s\b", "", normalize(text).lower()))      # "tree's" -> "tree"
    return [stem(t) for t in toks if keep_stop or t not in STOPWORDS]


_SENT = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"(])")


def split_sentences(text: str) -> List[str]:
    return [s.strip() for s in _SENT.split(normalize(text)) if s.strip()]


def word_count(text: str) -> int:
    return len(text.split())


# ------------------------------------------------------------------ query expansion
# Plain-English synonyms and Roman-Urdu words mapped to the vocabulary of the knowledge base.
EXPANSIONS: Dict[str, str] = {
    "otp": "code email confirm", "verification": "code confirm email", "verify": "code confirm", "signup": "sign-up account",
    "register": "account sign-up", "registration": "account sign-up", "login": "sign-in account log", "password": "password account",
    "safe": "security privacy", "secure": "security privacy", "safety": "security privacy", "hack": "security audit",
    "hacker": "security audit", "privacy": "private security", "private": "privacy security", "protect": "security",
    "accuracy": "roc auc", "accurate": "roc auc", "performance": "roc auc score", "good": "roc auc", "algorithm": "model xgboost",
    "algorithms": "model xgboost", "ai": "machine learning model", "ml": "machine learning model",
    "who": "team group students", "creator": "team group students", "creators": "team group students",
    "developer": "team group students",
    "developers": "team group students", "authors": "team group students", "members": "team group students",
    "students": "team group course", "university": "course", "tech": "technology stack", "tools": "technology stack",
    "framework": "technology stack", "stack": "technology", "language": "technology python",
    "excel": "csv file", "spreadsheet": "csv file", "upload": "csv file columns", "format": "csv columns allowed",
    "columns": "csv file features", "fields": "csv columns features", "download": "export", "save": "history export",
    "docx": "word export report", "report": "export pdf word", "explain": "shap reasons", "reason": "shap reasons",
    "why": "reasons shap", "bias": "fairness", "biased": "fairness", "ethic": "responsible fairness", "ethical": "responsible fairness",
    "deploy": "vercel hosted", "deployed": "vercel hosted", "host": "vercel hosted", "hosting": "vercel hosted",
    "database": "supabase postgresql", "db": "supabase postgresql", "leak": "leakage duration", "leakage": "duration leak",
    "neural": "mlp network keras", "deep": "neural network mlp", "cluster": "k-means segment", "clustering": "k-means segment",
    "segments": "k-means segment", "limit": "limits rows", "limits": "limit rows size", "maximum": "limit rows", "size": "limit rows mb",
    "mobile": "responsive phone", "phone": "responsive", "dark": "dark mode", "theme": "dark light mode",
    "tier": "priority high medium low", "priority": "tier high medium low", "probability": "score tier",
    "chance": "probability score", "price": "cost", "dataset": "uci bank marketing rows",
    "github": "repository source code", "repo": "repository github", "source": "repository github code",
    "run": "running locally install", "install": "running locally", "test": "pytest vitest playwright tests",
    "tests": "pytest vitest playwright", "testing": "pytest vitest playwright",
    "overfit": "overfitting dropout", "overfitting": "dropout regularisation", "imbalance": "imbalanced threshold class",
    "imbalanced": "threshold class balance", "models": "xgboost random forest adaboost naive bayes decision tree neural",
    "compare": "compares versus comparison", "compared": "compares versus comparison", "comparison": "compares versus",
    "best": "best xgboost highest", "metric": "roc auc f1 precision recall", "metrics": "roc auc f1 precision recall",
    "decide": "turns threshold", "decided": "turns threshold", "determine": "turns threshold", "determined": "turns threshold",
    "calculate": "estimate computed", "calculated": "estimate computed", "assigned": "turns threshold",
    "change": "difference with without", "changes": "difference with without", "affect": "difference impact", "impact": "business",
    "prevent": "guard protection protect", "prevented": "guard protection protect", "prevents": "guard protection protect",
    "purpose": "business problem predicts overview", "goal": "business problem predicts overview", "aim": "business problem predicts overview",
    "longest": "most characters maximum", "shortest": "least minimum", "minimum": "least characters", "maximum": "most limit",
    "years": "date period between", "year": "between period", "records": "rows", "record": "rows", "duplicates": "duplicate rows",
    "channels": "contact channel", "channel": "contact channel", "screen": "responsive phone", "small": "responsive phone", "interface": "app pages",
    "usable": "responsive works", "guaranteed": "crystal ball perfect", "guarantee": "crystal ball perfect", "right": "perfect crystal ball",
    "correct": "perfect crystal ball", "perfect": "crystal ball far", "collected": "collected between years",
    "mail": "email", "emails": "email",
    "solve": "problem purpose business", "solves": "problem purpose business", "problem": "business problem purpose",
    "arrive": "spam resend wait email", "arrived": "spam resend wait email", "arrives": "spam resend wait email",
    "receive": "spam resend wait email", "received": "spam resend wait email", "coming": "spam resend wait email",
    "delay": "spam resend wait email", "delayed": "spam resend wait email", "missing": "spam resend email",
    "chatbot": "assistant answers knowledge base documentation", "assistant": "chatbot answers knowledge base",
    "come": "source", "origin": "source", "status": "marital", "values": "allowed",
    # Roman Urdu
    "mehfooz": "safe security privacy", "mahfooz": "safe security privacy", "khata": "account", "naam": "name",
    "maqsad": "purpose problem business", "faida": "business impact value", "fayda": "business impact value",
    "tareeqa": "steps using", "tareeka": "steps using", "istemal": "using application", "istimal": "using application",
    "banaya": "team group built", "kisne": "team group built", "kaam": "purpose works",
}


# multi-word phrases -> extra search words (checked on the lower-cased question)
PHRASES: Dict[str, str] = {
    "many customers": "csv upload file rows", "multiple customers": "csv upload file rows", "lots of customers": "csv upload file rows",
    "list of customers": "csv upload file rows", "bulk": "csv upload file rows", "batch": "csv upload file rows",
    "all customers": "csv upload file rows", "one customer": "form single customer predict",
    "log in": "login sign-in account", "sign in": "login sign-in account", "sign up": "sign-up account password",
    "how accurate": "roc auc test best model xgboost", "how good": "roc auc test best model xgboost",
    "kitni accuracy": "roc auc test best model xgboost",
}
