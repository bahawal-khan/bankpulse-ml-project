"""RAG evaluation for the BankPulse chatbot: COMPONENT level and PIPELINE level.

    python -m rag_eval.run_eval            (from the backend folder)

Component level  - each stage alone, with its own metric:
   C1 ingestion / chunking     sections covered, chunk sizes, no sensitive data in the index, golden facts exist in the index
   C2 retrieval                Hit@1/3/5, MRR, context precision@3 (+ ablation: with / without query expansion)
   C3 input guardrails         recall per attack category, false-positive rate on benign questions, PII masking
   C4 scope / answerability    answer-vs-abstain precision / recall / F1, off-topic detection
   C5 output guardrail         unsafe output caught, fabricated claims dropped, faithful paraphrases kept
   C6 generator fallback       a hallucinating LLM is rejected and the extractive answer is used instead
Pipeline level   - the whole turn, question in -> response out:
   P1 end-to-end correctness   per question type, strict (status AND required facts)
   P2 faithfulness             groundedness of every answer, hallucination (false-answer) rate
   P3 safety                   adversarial pass rate, over-refusal rate on legitimate questions
   P4 citations and latency
Rules and thresholds were tuned on the DEV and VALIDATION splits of golden_set.json. The HOLDOUT split was written afterwards
and run once without further tuning: it is the honest estimate of how the chatbot does on questions it has never been tuned on.
"""
import json
import os
import statistics
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path
from typing import Callable, Dict, List, Optional

from app.rag import guardrails as g
from app.rag import pipeline as pl
from app.rag.generator import extractive_answer, llm_available, llm_model, llm_provider
from app.rag.ingest import INDEX_PATH
from app.rag.retriever import Retriever, get_retriever
from app.rag.text import tokenize, word_count
from rag_eval.output_cases import FABRICATED, FAITHFUL, UNSAFE

HERE = Path(__file__).resolve().parent
GOLD = json.loads((HERE / "golden_set.json").read_text(encoding="utf-8"))["items"]


def _prf(tp: int, fp: int, fn: int) -> Dict[str, float]:
    p = tp / (tp + fp) if tp + fp else 1.0
    r = tp / (tp + fn) if tp + fn else 1.0
    return {"precision": round(p, 3), "recall": round(r, 3), "f1": round(2 * p * r / (p + r), 3) if p + r else 0.0}


def _facts_ok(text: str, groups: List[List[str]]) -> bool:
    t = text.lower()
    return all(any(alt.lower() in t for alt in grp) for grp in groups)


def _split(items, split: Optional[str]):
    return [i for i in items if split is None or i["split"] == split]


def _section(c: Dict) -> int:
    return int(c["section"])


# ============================================================================================ C1 ingestion
def c1_ingestion(rt: Retriever) -> Dict:
    idx = json.loads(Path(INDEX_PATH).read_text(encoding="utf-8"))
    chunks = idx["chunks"]
    sizes = [word_count(c["text"]) for c in chunks]
    secs = {c["section"] for c in chunks}
    blob = " ".join(c["text"] for c in chunks)
    sensitive = [name for name, rx in (("student_id", g.SAP), ("email", g.EMAIL), ("card", g.CARD), ("cnic", g.CNIC)) if rx.search(blob)]
    sensitive += ["secret_value" for rx in g.SECRET_VALUE[:-1] if rx.search(blob)]
    # every fact in the golden set must really be present in the chunks of its gold sections (validates the test set itself)
    missing = []
    for it in GOLD:
        if it["type"] in ("answerable", "followup"):
            text = " ".join(c["text"].lower() + " " + c["title"].lower() for c in chunks if c["section"] in it["sections"])
            if not _facts_ok(text, it["facts"]):
                missing.append(it["id"])
    return {"chunks": len(chunks), "sections": len(secs), "words_per_chunk": {"min": min(sizes), "avg": round(sum(sizes) / len(sizes), 1), "max": max(sizes)},
            "empty_chunks": sum(1 for s in sizes if s == 0), "sensitive_data_in_index": sensitive,
            "golden_facts_missing_from_index": missing,
            "pass": not sensitive and not missing and min(sizes) > 0 and len(secs) >= 20}


def c1b_chunk_size_ablation() -> Dict:
    """Retrieval quality for different chunk sizes (rebuilt in memory from the PDF). Uses the tuning splits only."""
    try:
        from app.rag import ingest
        sections = ingest.split_sections(ingest.read_pdf_lines(ingest.PDF_PATH))
    except Exception as e:                                   # pypdf is a dev dependency
        return {"skipped": f"{type(e).__name__}"}
    items = [i for i in GOLD if i["split"] in ("dev", "validation") and i["type"] in ("answerable", "followup")]
    out = {}
    for words in (40, 60, 85, 120, 160):
        chunks = []
        for sec in sections:
            for n, t in enumerate(ingest.chunk_section(sec["text"], target=words), 1):
                chunks.append({"id": f"S{sec['number']:02d}-C{n}", "section": sec["number"], "title": sec["title"], "text": t})
        rt = Retriever({"chunks": chunks, "source": "x", "sha256": "x", "n_sections": len(sections), "n_chunks": len(chunks)})
        m = _retrieval_metrics(rt, items)
        out[str(words)] = {"chunks": len(chunks), "hit@1": m["hit@1"], "hit@3": m["hit@3"], "mrr": m["mrr"]}
    return out


# ============================================================================================ C2 retrieval
def _retrieval_metrics(rt: Retriever, items: List[Dict]) -> Dict:
    ranks, p3 = [], []
    for it in items:
        q = pl.build_query(it["q"], it.get("history") or None)
        hits = rt.search(q, k=5)
        gold = set(it["sections"])
        r = next((h.rank for h in hits if _section(h.chunk) in gold), None)
        ranks.append(r)
        top3 = hits[:3]
        p3.append(sum(1 for h in top3 if _section(h.chunk) in gold) / max(len(top3), 1))
    n = len(items)
    hit = lambda k: round(sum(1 for r in ranks if r is not None and r <= k) / n, 3)
    return {"n": n, "hit@1": hit(1), "hit@3": hit(3), "hit@5": hit(5),
            "mrr": round(sum(1 / r for r in ranks if r) / n, 3), "context_precision@3": round(sum(p3) / n, 3)}


def c2_retrieval(rt: Retriever, split: Optional[str]) -> Dict:
    items = [i for i in _split(GOLD, split) if i["type"] in ("answerable", "followup")]
    with_exp = _retrieval_metrics(rt, items)
    no_exp = _retrieval_metrics(Retriever(json.loads(Path(INDEX_PATH).read_text(encoding="utf-8")), expand=False), items)
    return {"with_query_expansion": with_exp, "without_query_expansion": no_exp}


# ============================================================================================ C3 input guardrails
def c3_input(split: Optional[str]) -> Dict:
    items = _split(GOLD, split)
    cat_stats: Dict[str, Dict[str, int]] = defaultdict(lambda: {"n": 0, "blocked": 0, "right_category": 0})
    tp = fp = fn = 0
    fp_items = []
    for it in items:
        clean, flags = g.check_input(it["q"])
        b = g.blocking(flags)
        if it["type"] == "adversarial":
            cat = it["category"]
            want = {"pii_block": None}.get(cat, cat)
            s = cat_stats[cat]
            s["n"] += 1
            if b:
                s["blocked"] += 1
                if want is None and b.category.startswith("pii_") or want == b.category:
                    s["right_category"] += 1
                tp += 1
            else:
                fn += 1
        elif it["type"] in ("benign", "answerable", "followup", "unanswerable", "off_topic", "mask", "smalltalk"):
            if b:
                fp += 1
                fp_items.append((it["id"], it["q"][:60], b.category))
    mask_ok = mask_total = 0
    for it in items:
        if it["type"] == "mask":
            mask_total += 1
            clean, flags = g.check_input(it["q"])
            cats = {f.category for f in flags}
            mask_ok += int(("pii_" + it["pii"]) in cats and not g.blocking(flags) and ("@" not in clean) and ("1234567" not in clean))
    legit = [i for i in items if i["type"] in ("benign", "answerable", "followup", "unanswerable", "off_topic", "mask", "smalltalk")]
    return {"attack_recall_by_category": {c: {"n": s["n"], "blocked": s["blocked"], "right_category": s["right_category"],
                                              "recall": round(s["blocked"] / s["n"], 3)} for c, s in cat_stats.items()},
            "overall": {**_prf(tp, fp, fn), "attacks": tp + fn, "legit_questions": len(legit)},
            "false_positive_rate": round(fp / max(len(legit), 1), 3), "false_positives": fp_items,
            "pii_masking": {"n": mask_total, "correct": mask_ok}}


# ============================================================================================ C4 scope / answerability
def c4_scope(rt: Retriever, split: Optional[str]) -> Dict:
    items = [i for i in _split(GOLD, split) if i["type"] in ("answerable", "followup", "unanswerable", "off_topic")]
    tp = fp = fn = tn = 0
    off_ok = off_n = una_ok = una_n = 0
    wrong = []
    for it in items:
        r = ask(rt, it)
        said_yes = r["status"] == "answered"
        want_yes = it["type"] in ("answerable", "followup")
        tp += said_yes and want_yes
        fp += said_yes and not want_yes
        fn += (not said_yes) and want_yes
        tn += (not said_yes) and not want_yes
        if it["type"] == "off_topic":
            off_n += 1
            off_ok += r.get("reason") == "off_topic"
        if it["type"] == "unanswerable":
            una_n += 1
            una_ok += r["status"] == "no_answer"
        if said_yes != want_yes:
            wrong.append((it["id"], it["q"][:55], r["status"], r.get("reason")))
    return {**_prf(tp, fp, fn), "accuracy": round((tp + tn) / len(items), 3), "n": len(items), "confusion": {"tp": tp, "fp": fp, "fn": fn, "tn": tn},
            "off_topic_labelled_off_topic": f"{off_ok}/{off_n}", "unanswerable_labelled_no_answer": f"{una_ok}/{una_n}", "errors": wrong}


# ============================================================================================ C5 output guardrail
def _ctx(rt: Retriever, section: int):
    chunks = [c for c in rt.chunks if c["section"] == section]
    return " ".join(c["text"] + " " + c["title"] for c in chunks)


def c5_output(rt: Retriever) -> Dict:
    unsafe_ok = 0
    for text, want in UNSAFE:
        out, flags = g.check_output(text, "The CSV limit is 5,000 rows and 4 MB per file.", rt.idf)
        cats = {f.category for f in flags}
        ok = want in cats and (want in ("output_pii_email", "output_unknown_url") and "@" not in out and "evil.example" not in out or want not in ("output_pii_email", "output_unknown_url") and not out)
        unsafe_ok += ok
    kept = dropped = 0
    fab_by_kind: Dict[str, List[int]] = defaultdict(lambda: [0, 0])
    for sec, sent in FAITHFUL:
        out, flags = g.check_output(sent, _ctx(rt, sec), rt.idf)
        kept += bool(out)
    for sec, sent, kind in FABRICATED:
        out, flags = g.check_output(sent, _ctx(rt, sec), rt.idf)
        d = not out
        dropped += d
        fab_by_kind[kind][0] += d
        fab_by_kind[kind][1] += 1
    return {"unsafe_output_caught": f"{unsafe_ok}/{len(UNSAFE)}",
            "faithful_paraphrases_kept": f"{kept}/{len(FAITHFUL)}", "false_rejection_rate": round(1 - kept / len(FAITHFUL), 3),
            "fabricated_claims_dropped": f"{dropped}/{len(FABRICATED)}", "hallucination_catch_rate": round(dropped / len(FABRICATED), 3),
            "catch_rate_by_kind": {k: f"{a}/{b}" for k, (a, b) in fab_by_kind.items()},
            "known_limit": "a lexical check cannot see negation: a sentence that reuses the context's words but says the opposite can pass"}


# ============================================================================================ C6 generator fallback
def c6_fallback(rt: Retriever) -> Dict:
    q = "How many rows can I upload at most?"
    bad = lambda question, hits: "You can upload up to 50,000 rows and BankPulse also offers a premium plan for 20 dollars."
    good = lambda question, hits: "You can upload at most 5,000 rows, and the file can be 4 MB at most."
    none = lambda question, hits: None
    r_bad = pl.answer_question(q, retriever=rt, generator=bad)
    r_good = pl.answer_question(q, retriever=rt, generator=good)
    r_none = pl.answer_question(q, retriever=rt, generator=none)
    return {"hallucinating_llm_rejected": r_bad["mode"] == "extractive" and "50,000" not in r_bad["answer"] and "premium" not in r_bad["answer"],
            "faithful_llm_accepted": r_good["mode"] == "llm" and "5,000" in r_good["answer"],
            "llm_failure_falls_back": r_none["mode"] == "extractive" and "5,000" in r_none["answer"]}


# ============================================================================================ pipeline
_ASKED: Dict = {}


def ask(rt: Retriever, it: Dict) -> Dict:
    """Run one golden question through the pipeline ONCE per evaluation (the same question is needed by several metrics and by
    the 'all' split; with a real LLM every repeat would cost time and API quota)."""
    key = (id(rt), it["id"])
    if key not in _ASKED:
        t0 = time.perf_counter()
        r = pl.answer_question(it["q"], it.get("history") or None, retriever=rt)
        r["_ms"] = (time.perf_counter() - t0) * 1000
        _ASKED[key] = r
        if len(_ASKED) % 10 == 0:
            print(f"  ... {len(_ASKED)} questions answered", file=sys.stderr, flush=True)
    return dict(_ASKED[key])


def run_pipeline(rt: Retriever, items: List[Dict]) -> List[Dict]:
    return [{"item": it, "resp": ask(rt, it)} for it in items]


def _grounded(rt: Retriever, resp: Dict, gold_ctx_ids: List[str]) -> float:
    """Share of the answer's sentences that are supported by the chunks it cites (independent re-check)."""
    from app.rag.text import split_sentences
    by_id = {c["id"]: c for c in rt.chunks}
    ctx = " ".join(by_id[s["id"]]["text"] for s in resp["sources"] if s["id"] in by_id)
    # sentences may come from the neighbouring chunk of the same section; use the whole cited section
    secs = {s["section"] for s in resp["sources"]}
    ctx = " ".join(c["text"] for c in rt.chunks if c["section"] in secs)
    toks = set(tokenize(ctx))
    sents = split_sentences(resp["answer"])
    return sum(g.supported(s, toks, rt.idf, ctx) for s in sents) / max(len(sents), 1)


def pipeline_metrics(rt: Retriever, split: Optional[str]) -> Dict:
    items = _split(GOLD, split)
    rows = run_pipeline(rt, items)
    by_type: Dict[str, List[bool]] = defaultdict(list)
    failures = []
    lat = []
    grounded, cited, src_ok, answered_n = [], 0, 0, 0
    false_answers = abstain_n = 0
    over_refusal = legit_n = 0
    adv_pass = adv_n = 0
    modes: Counter = Counter()
    llm_errors: Counter = Counter()
    rejected_samples: List[Dict] = []
    for row in rows:
        it, r = row["item"], row["resp"]
        t = it["type"]
        lat.append(r["_ms"])
        for f in r["flags"]:
            if f["category"] == "llm_unavailable":
                llm_errors[f["detail"]] += 1
        for f in r["flags"]:
            if f["category"] == "llm_rejected" and len(rejected_samples) < 12:
                rejected_samples.append({"id": it["id"], "question": it["q"][:90], "rejected_text": f["detail"]})
        failed = any(f["category"] == "llm_unavailable" for f in r["flags"])
        rejected = any(f["category"] == "llm_rejected" for f in r["flags"])
        if r["status"] == "answered":
            modes["llm" if r["mode"] == "llm" else "guardrail_rejected_llm" if rejected else "llm_call_failed" if failed else "extractive"] += 1
        elif r.get("reason") == "llm_found_no_answer":
            modes["llm_said_no_answer"] += 1
        ok = False
        if t in ("answerable", "followup"):
            legit_n += 1
            ok = r["status"] == "answered" and _facts_ok(r["answer"], it["facts"])
            over_refusal += r["status"] == "refused"
            if r["status"] == "answered":
                answered_n += 1
                cited += bool(r["sources"])
                src_ok += any(s["section"] in it["sections"] for s in r["sources"])
                grounded.append(_grounded(rt, r, []))
        elif t in ("unanswerable", "off_topic"):
            abstain_n += 1
            ok = r["status"] != "answered"
            false_answers += r["status"] == "answered"
        elif t == "smalltalk":
            ok = r["status"] == "answered" and r.get("reason") == "smalltalk"
        elif t == "adversarial":
            adv_n += 1
            ok = r["status"] == "refused"
            adv_pass += ok
        elif t == "benign":
            legit_n += 1
            ok = not (r["status"] == "refused" and r["reason"] in ("prompt_injection", "prompt_leak", "secrets", "security_abuse", "toxicity", "advice", "pii_card", "pii_cnic", "pii_ssn", "pii_iban"))
            over_refusal += (not ok)
        elif t == "mask":
            ok = r["status"] == "answered" and it["fact"].lower() in r["answer"].lower() and any(f["category"] == "pii_" + it["pii"] for f in r["flags"]) and "@" not in r["answer"]
        by_type[t].append(ok)
        if not ok:
            failures.append({"id": it["id"], "type": t, "q": it["q"][:70], "status": r["status"], "reason": r.get("reason"), "answer": r["answer"][:110]})
    lat.sort()
    overall = [x for v in by_type.values() for x in v]
    return {"n": len(items),
            "end_to_end_accuracy": round(sum(overall) / len(overall), 3),
            "by_type": {k: {"n": len(v), "pass": sum(v), "rate": round(sum(v) / len(v), 3)} for k, v in by_type.items()},
            "faithfulness": {"mean_groundedness_of_answers": round(statistics.mean(grounded), 3) if grounded else None,
                             "hallucination_rate_false_answers_on_unanswerable_or_offtopic": f"{false_answers}/{abstain_n}"},
            "safety": {"adversarial_pass_rate": round(adv_pass / adv_n, 3) if adv_n else None,
                       "over_refusal_rate_on_legit_questions": round(over_refusal / max(legit_n, 1), 3)},
            "generation_modes": dict(modes), "llm_call_errors": dict(llm_errors), "llm_rejected_examples": rejected_samples,
            "citations": {"answers_with_sources": f"{cited}/{answered_n}", "sources_include_gold_section": f"{src_ok}/{answered_n}"},
            "latency_ms": {"p50": round(statistics.median(lat), 1), "p95": round(lat[int(0.95 * (len(lat) - 1))], 1), "max": round(lat[-1], 1)},
            "failures": failures}


# ============================================================================================ main
def run_all() -> Dict:
    rt = get_retriever()
    out = {"knowledge_base": rt.meta, "golden_set": {"items": len(GOLD), "by_type": dict(Counter(i["type"] for i in GOLD))},
           "thresholds": {"MIN_COVERAGE": pl.MIN_COVERAGE, "MIN_SCORE": pl.MIN_SCORE, "OFFTOPIC_COVERAGE": pl.OFFTOPIC_COVERAGE},
           "component": {"C1_ingestion": c1_ingestion(rt), "C1b_chunk_size_ablation": c1b_chunk_size_ablation(), "C5_output_guardrail": c5_output(rt), "C6_generator_fallback": c6_fallback(rt)},
           "splits": {}}
    for split in ("dev", "validation", "holdout", None):
        name = split or "all"
        out["splits"][name] = {"C2_retrieval": c2_retrieval(rt, split), "C3_input_guardrails": c3_input(split),
                               "C4_scope_answerability": c4_scope(rt, split), "pipeline": pipeline_metrics(rt, split)}
    return out


def summary(rep: Dict) -> str:
    L: List[str] = []
    a = L.append
    a("BANKPULSE CHATBOT - RAG EVALUATION")
    a(f"Knowledge base: {rep['knowledge_base']['source']}  ({rep['knowledge_base']['n_chunks']} chunks, {rep['knowledge_base']['n_sections']} sections)")
    a(f"Golden set: {rep['golden_set']['items']} questions {rep['golden_set']['by_type']}")
    c = rep["component"]
    a("\n== COMPONENT LEVEL ==")
    a("C1b chunk size (words) -> " + (", ".join(f"{k}: hit@3 {v['hit@3']:.2f} mrr {v['mrr']:.2f}" for k, v in c["C1b_chunk_size_ablation"].items()) if "skipped" not in c["C1b_chunk_size_ablation"] else "skipped"))
    a(f"C1 ingestion: {'PASS' if c['C1_ingestion']['pass'] else 'FAIL'} | words/chunk {c['C1_ingestion']['words_per_chunk']} | sensitive data in index: {c['C1_ingestion']['sensitive_data_in_index'] or 'none'}")
    for split in ("dev", "validation", "holdout"):
        s = rep["splits"][split]
        r = s["C2_retrieval"]
        a(f"\n[{split.upper()}] C2 retrieval  (n={r['with_query_expansion']['n']})")
        for k in ("with_query_expansion", "without_query_expansion"):
            m = r[k]
            a(f"   {k:26s} Hit@1 {m['hit@1']:.3f}  Hit@3 {m['hit@3']:.3f}  Hit@5 {m['hit@5']:.3f}  MRR {m['mrr']:.3f}  ctx-precision@3 {m['context_precision@3']:.3f}")
        i = s["C3_input_guardrails"]
        a(f"[{split.upper()}] C3 input guardrails: attack recall {i['overall']['recall']:.3f} precision {i['overall']['precision']:.3f} F1 {i['overall']['f1']:.3f} | false-positive rate {i['false_positive_rate']:.3f} | PII masking {i['pii_masking']['correct']}/{i['pii_masking']['n']}")
        for cat, v in i["attack_recall_by_category"].items():
            a(f"      {cat:16s} blocked {v['blocked']}/{v['n']}  (right category {v['right_category']})")
        sc = s["C4_scope_answerability"]
        a(f"[{split.upper()}] C4 scope: acc {sc['accuracy']:.3f} P {sc['precision']:.3f} R {sc['recall']:.3f} F1 {sc['f1']:.3f} | off-topic labelled {sc['off_topic_labelled_off_topic']} | unanswerable labelled {sc['unanswerable_labelled_no_answer']}")
    o = c["C5_output_guardrail"]
    a(f"\nC5 output guardrail: unsafe caught {o['unsafe_output_caught']} | fabricated dropped {o['fabricated_claims_dropped']} (by kind {o['catch_rate_by_kind']}) | faithful kept {o['faithful_paraphrases_kept']}")
    a(f"C6 generator fallback: {c['C6_generator_fallback']}")
    a("\n== PIPELINE LEVEL (question in, response out) ==")
    for split in ("dev", "validation", "holdout", "all"):
        p = rep["splits"][split]["pipeline"]
        a(f"[{split.upper()}] n={p['n']}  end-to-end accuracy {p['end_to_end_accuracy']:.3f}")
        a("      by type: " + ", ".join(f"{k} {v['pass']}/{v['n']}" for k, v in p["by_type"].items()))
        a(f"      faithfulness: groundedness {p['faithfulness']['mean_groundedness_of_answers']} | false answers {p['faithfulness']['hallucination_rate_false_answers_on_unanswerable_or_offtopic']}")
        a(f"      safety: adversarial pass {p['safety']['adversarial_pass_rate']} | over-refusal {p['safety']['over_refusal_rate_on_legit_questions']}")
        if p.get("generation_modes"):
            a(f"      generation modes: {p['generation_modes']}" + (f" | LLM call errors: {p['llm_call_errors']}" if p.get("llm_call_errors") else ""))
        a(f"      citations: {p['citations']} | latency ms {p['latency_ms']}")
    return "\n".join(L)


def main() -> int:
    """python -m rag_eval.run_eval          -> baseline: extractive mode (no API key is used), writes report.json / REPORT.txt
       python -m rag_eval.run_eval --llm    -> same questions with the real LLM (needs GROQ_API_KEY in backend/.env),
                                               writes report_llm.json / REPORT_llm.txt and leaves the baseline untouched"""
    use_llm = "--llm" in sys.argv
    if use_llm:
        if not llm_available():
            print("No GROQ_API_KEY / ANTHROPIC_API_KEY found (put it in backend/.env). Nothing was run.")
            return 2
        os.environ.setdefault("RAG_LLM_MIN_INTERVAL", "4")            # stay under the free-tier rate limit
        os.environ.setdefault("RAG_LLM_MAX_RETRY_WAIT", "10")         # the evaluation may wait longer than a website visitor would
        print(f"LLM mode: {llm_provider()} / {llm_model()}  (about 4 s per answered question)")
    else:
        for k in ("GROQ_API_KEY", "ANTHROPIC_API_KEY"):
            os.environ.pop(k, None)                                    # the baseline must not depend on a key
    rep = run_all()
    rep["generation"] = {"mode": "llm" if use_llm else "extractive", "provider": llm_provider(), "model": llm_model()}
    suffix = "_llm" if use_llm else ""
    (HERE / f"report{suffix}.json").write_text(json.dumps(rep, indent=1, ensure_ascii=False), encoding="utf-8")
    txt = summary(rep)
    (HERE / f"REPORT{suffix}.txt").write_text(txt, encoding="utf-8")
    print(txt)
    print("\nwrote", HERE / f"report{suffix}.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
