# BankPulse — Customer Subscription Prediction & Campaign Intelligence Platform

**Course:** CS-13410 — Introduction to Machine Learning | Fall 2026 | BSCS
**Dataset:** [UCI Bank Marketing Dataset](https://archive.ics.uci.edu/dataset/222/bank+marketing) (`bank-full.csv`)
**GitHub Repository:** https://github.com/bahawal-khan/bankpulse-ml-project.git

**Group Members:**
- Bahawal Khan (70148648)
- Liaqat Fareed (70149802)
- Ali Farooq (70150406)
- Zeeshan Arif (70146333)

This repository contains both:
1. The **semester project notebook** (`.ipynb`) — required deliverable for
   Assignments 1-4 (Parts 1-4 of the course brief).
2. A **full-stack web application** (FastAPI + PostgreSQL + Next.js) built on
   top of the trained models, as extra scope beyond the assignment requirement.

---

## Folder Structure

```
ML_Semester_Project/
├── notebooks/
│   └── BankPulse_ML_Project.ipynb   ← the graded notebook (Parts 1-4 live here)
├── data/
│   ├── bank-full.csv                 ← the dataset (45,211 rows)
│   └── bank-names.txt                ← UCI's official column descriptions
├── saved_models/                     ← trained artifacts, produced by the notebook
│   └── preprocessing.pkl
├── figures/                          ← exported chart images (for report/app)
├── docs/
│   └── PART1_PROPOSAL.md             ← 1-page proposal (Part 1 deliverable)
├── backend/                          ← FastAPI app (built from Phase 2 onward)
├── frontend/                         ← Next.js app (built from Phase 0.5 onward)
├── requirements.txt
└── README.md
```

---

## How to Run (VS Code)

1. Open this folder (`ML_Semester_Project`) in VS Code.
2. Create a virtual environment:
   ```bash
   python -m venv venv
   venv\Scripts\activate        # Windows
   # source venv/bin/activate   # macOS/Linux
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Open `notebooks/BankPulse_ML_Project.ipynb` in VS Code (Jupyter extension
   required), select the `venv` kernel, and run all cells top-to-bottom.

---

## Project Status

| Part | Status | Notebook Section |
|---|---|---|
| Part 1 — Data Preparation & Pipeline | ✅ Done | Section 1 |
| Part 2 — Naive Bayes + Decision Tree | ⬜ Not started | Section 2 |
| Part 3 — Ensembles + Tuning | ⬜ Not started | Section 3 |
| Part 4 — MLP + Clustering + Interpretability | ⬜ Not started | Section 4 |
| Part 5 — Final Integration + Report + Viva | ⬜ Not started | — |

| App Component | Status |
|---|---|
| Public landing page | ⬜ Not started |
| Auth (OTP signup/login) | ⬜ Not started |
| Prediction + CSV upload | ⬜ Not started |
| Dashboard (charts) | ⬜ Not started |
| PDF/Word report export | ⬜ Not started |
| Deployment (Vercel + Hostinger `khanova.tech`) | ⬜ Not started |

See `docs/ROADMAP.md` for the full phase-by-phase build plan.

---

## Dataset Summary

- **Rows:** 45,211
- **Target:** `y` — has the client subscribed to a term deposit? (binary: yes/no)
- **Class balance:** ~88.3% "no" / ~11.7% "yes" (imbalanced)
- **Features:** 16 (mix of numeric and categorical) — see `data/bank-names.txt`
- **Known caveat:** the `duration` column is excluded from the deployable model
  (see Section 1.7 of the notebook) because it is not available at real
  prediction time — including it would be data leakage.
