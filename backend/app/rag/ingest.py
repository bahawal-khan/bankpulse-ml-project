"""Ingestion: PDF -> clean text -> section-aware chunks -> knowledge/index.json.

Run after the PDF changes:   python -m app.rag.ingest
Needs `pypdf` (dev only). The deployed API just reads index.json, so it stays small and starts fast.
"""
import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Dict, List

from app.rag.text import normalize, split_sentences, word_count

KB_DIR = Path(__file__).resolve().parent.parent.parent / "knowledge"
PDF_PATH = KB_DIR / "BankPulse_Knowledge_Base.pdf"
INDEX_PATH = KB_DIR / "index.json"

CHUNK_WORDS = 85          # target size of a chunk
OVERLAP_SENTENCES = 1     # sentences repeated at the start of the next chunk, so context is not cut mid-thought
_HEADING = re.compile(r"^(\d{1,2})\.\s+([A-Z][^\n]{2,80})$")


def read_pdf_lines(path: Path) -> List[str]:
    from pypdf import PdfReader
    lines: List[str] = []
    for page in PdfReader(str(path)).pages:
        lines.extend((page.extract_text() or "").splitlines())
    return [l.rstrip() for l in lines]


def split_sections(lines: List[str]) -> List[Dict]:
    """Group lines under numbered headings ('7. The dataset'). Text before the first heading is the title block."""
    sections, cur = [], None
    for raw in lines:
        line = raw.strip()
        if not line:
            continue
        m = _HEADING.match(line)
        if m:
            cur = {"number": int(m.group(1)), "title": f"{m.group(1)}. {m.group(2).strip()}", "lines": []}
            sections.append(cur)
        elif cur is not None:
            cur["lines"].append(line)
    for s in sections:
        s["text"] = normalize(" ".join(s.pop("lines")))
    return sections


def chunk_section(text: str, target: int = CHUNK_WORDS, overlap: int = OVERLAP_SENTENCES) -> List[str]:
    sents = split_sentences(text)
    chunks, cur = [], []
    for s in sents:
        if cur and word_count(" ".join(cur + [s])) > target:
            chunks.append(" ".join(cur))
            cur = cur[-overlap:] if overlap else []
            if cur and word_count(" ".join(cur + [s])) > target * 1.6:     # a long overlap sentence would bloat the chunk
                cur = []
        cur.append(s)
    if cur and (not chunks or " ".join(cur) != chunks[-1]):
        # avoid a tail chunk that only repeats the overlap sentence
        if not (chunks and len(cur) <= overlap and all(c in chunks[-1] for c in cur)):
            chunks.append(" ".join(cur))
    return chunks


def build_index(pdf: Path = PDF_PATH) -> Dict:
    data = pdf.read_bytes()
    sections = split_sections(read_pdf_lines(pdf))
    if not sections:
        raise RuntimeError("No numbered sections found in the PDF")
    chunks = []
    for s in sections:
        for i, t in enumerate(chunk_section(s["text"]), 1):
            chunks.append({"id": f"S{s['number']:02d}-C{i}", "section": s["number"], "title": s["title"], "text": t})
    return {"source": pdf.name, "sha256": hashlib.sha256(data).hexdigest(), "n_sections": len(sections),
            "n_chunks": len(chunks), "chunk_words": CHUNK_WORDS, "chunks": chunks}


def main() -> int:
    idx = build_index()
    INDEX_PATH.write_text(json.dumps(idx, indent=1, ensure_ascii=False), encoding="utf-8")
    sizes = [word_count(c["text"]) for c in idx["chunks"]]
    print(f"{idx['n_sections']} sections, {idx['n_chunks']} chunks, words/chunk min {min(sizes)} avg {sum(sizes)/len(sizes):.0f} max {max(sizes)}")
    print("wrote", INDEX_PATH)
    return 0


if __name__ == "__main__":
    sys.exit(main())
