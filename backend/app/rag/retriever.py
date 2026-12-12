"""BM25 retrieval over the chunk index, with domain query expansion. Pure Python: no model download, no GPU."""
import difflib
import json
import math
import re
from collections import Counter
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from app.rag.ingest import INDEX_PATH
from app.rag.text import EXPANSIONS, PHRASES, STOPWORDS, normalize, stem, tokenize

K1, B = 1.4, 0.75
EXPANSION_WEIGHT = 0.5          # expanded terms count half as much as the words the user actually typed
UNKNOWN_IDF_PCT = 0.9          # a question word the knowledge base never uses counts as a rare word that is NOT covered
TITLE_BOOST = 2                 # the section title is repeated in the indexed text of every chunk


@dataclass
class Hit:
    chunk: Dict
    score: float
    coverage: float             # share of the (idf-weighted) query terms found in the chunk, 0..1
    rank: int = 0


class Retriever:
    def __init__(self, index: Dict, expand: bool = True):
        self.chunks: List[Dict] = index["chunks"]
        self.meta = {k: index[k] for k in ("source", "sha256", "n_sections", "n_chunks")}
        self.expand = expand
        self.tf: List[Counter] = []
        self.len: List[int] = []
        for c in self.chunks:
            toks = tokenize(c["title"]) * TITLE_BOOST + tokenize(c["text"])
            self.tf.append(Counter(toks))
            self.len.append(len(toks))
        self.avg_len = sum(self.len) / max(len(self.len), 1)
        df: Counter = Counter()
        for tf in self.tf:
            df.update(tf.keys())
        n = len(self.chunks)
        self.idf = {t: math.log(1 + (n - d + 0.5) / (d + 0.5)) for t, d in df.items()}
        self.vocab = set(df)
        self._vocab_list = sorted(t for t in self.vocab if len(t) >= 5 and not t.isdigit())

    def correct(self, token: str) -> str:
        """Fix a likely typo ('uplaod' -> 'upload') by matching against the knowledge-base vocabulary."""
        if token in self.vocab or len(token) < 5 or token.isdigit() or token in EXPANSIONS:
            return token
        m = difflib.get_close_matches(token, self._vocab_list, n=1, cutoff=0.8)
        return m[0] if m else token

    # ---------------------------------------------------------------- query
    def analyze(self, query: str) -> Tuple[Dict[str, float], List[Tuple[str, List[str]]]]:
        """Returns (term -> weight, groups). Typed words weigh 1.0, synonyms from the expansion table weigh
        EXPANSION_WEIGHT. A group is a typed word plus its synonyms; a chunk 'covers' the word if it has any of them."""
        weights: Dict[str, float] = {}
        groups: List[Tuple[str, List[str]]] = []
        words = [w for w in (normalize(query).lower().replace("-", " ").split())]
        for w in words:
            w = re.sub(r"[\u2019']s$", "", w)
            w = "".join(ch for ch in w if ch.isalnum() or ch == ".").strip(".")
            if not w or w in STOPWORDS:
                continue
            toks = tokenize(w)
            if not toks:
                continue
            t = self.correct(toks[0])
            weights[t] = 1.0
            alts: List[str] = []
            if self.expand:
                for extra in (EXPANSIONS.get(w, "") + " " + EXPANSIONS.get(stem(w), "")).split():
                    for et in tokenize(extra):
                        if et != t:
                            alts.append(et)
                            weights.setdefault(et, EXPANSION_WEIGHT)
            groups.append((t, alts))
        if self.expand:
            low = " " + normalize(query).lower() + " "
            for phrase, extra in PHRASES.items():
                if f" {phrase}" in low:
                    for et in tokenize(extra):
                        weights.setdefault(et, EXPANSION_WEIGHT)
        if self.expand and {g[0] for g in groups} <= set(tokenize("bankpulse")):          # "What is BankPulse?" -> the overview
            for et in tokenize("overview machine learning application predicts term deposit customer"):
                weights[et] = 1.0
        return weights, groups

    def query_terms(self, query: str) -> Dict[str, float]:
        return self.analyze(query)[0]

    def _score(self, i: int, terms: Dict[str, float]) -> float:
        tf, dl, s = self.tf[i], self.len[i], 0.0
        for t, w in terms.items():
            f = tf.get(t)
            if not f:
                continue
            s += w * self.idf.get(t, 0.0) * (f * (K1 + 1)) / (f + K1 * (1 - B + B * dl / self.avg_len))
        return s

    def coverage(self, i: int, groups: List[Tuple[str, List[str]]]) -> float:
        """Idf-weighted share of the typed words that this chunk covers (directly or through a synonym).
        A word that is not in the knowledge base at all counts as uncovered, with the highest idf."""
        if not groups:
            return 0.0
        unknown_idf = sorted(self.idf.values())[int(UNKNOWN_IDF_PCT * (len(self.idf) - 1))]     # a word the KB never uses counts as a typical rare word
        tot = got = 0.0
        for t, alts in groups:
            w = self.idf.get(t, unknown_idf)
            tot += w
            if t in self.tf[i] or any(a in self.tf[i] for a in alts):
                got += w
        return got / tot if tot else 0.0

    def search(self, query: str, k: int = 5) -> List[Hit]:
        terms, groups = self.analyze(query)
        scored = [(self._score(i, terms), i) for i in range(len(self.chunks))]
        scored = [x for x in scored if x[0] > 0]
        scored.sort(key=lambda x: -x[0])
        # re-rank the best candidates: a chunk that covers more of the question's words is preferred over one with a
        # slightly higher raw BM25 score that only matches part of it
        cand = [(s * (0.4 + 0.6 * self.coverage(i, groups)), s, i) for s, i in scored[: max(k, 8)]]
        cand.sort(key=lambda x: -x[0])
        return [Hit(self.chunks[i], s, self.coverage(i, groups), r) for r, (_, s, i) in enumerate(cand[:k], 1)]

    def unknown_share(self, query: str) -> float:
        """Share of the question's content words that the knowledge base never uses and that no synonym rule covers."""
        _, groups = self.analyze(query)
        skip = set(tokenize("bankpulse"))
        groups = [(t, a) for t, a in groups if t not in skip]
        if not groups:
            return 0.0
        return sum(1 for t, a in groups if t not in self.vocab and not any(x in self.vocab for x in a)) / len(groups)

    def unknown_term_ratio(self, query: str) -> float:
        """Share of typed content words that never occur anywhere in the knowledge base (a strong off-topic signal)."""
        toks = tokenize(query)
        if not toks:
            return 1.0
        return sum(1 for t in toks if t not in self.vocab) / len(toks)


@lru_cache(maxsize=1)
def get_retriever() -> Retriever:
    path = Path(INDEX_PATH)
    if not path.exists():                                 # first run in a fresh checkout: build it from the PDF
        from app.rag.ingest import build_index
        idx = build_index()
    else:
        idx = json.loads(path.read_text(encoding="utf-8"))
    return Retriever(idx)
