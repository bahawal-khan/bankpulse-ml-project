<div align="center">

# 🏦 BankPulse
### Customer Subscription Prediction & Campaign Intelligence Platform

*An end-to-end Machine Learning system — from raw data to a deployed, explainable prediction app.*

![Status](https://img.shields.io/badge/status-in%20progress-yellow?style=flat-square)
![Course](https://img.shields.io/badge/course-CS--13410-blue?style=flat-square)
![Python](https://img.shields.io/badge/python-3.11-3776AB?style=flat-square&logo=python&logoColor=white)
![scikit--learn](https://img.shields.io/badge/scikit--learn-ML-F7931E?style=flat-square&logo=scikit-learn&logoColor=white)
![FastAPI](https://img.shields.io/badge/backend-FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![Next.js](https://img.shields.io/badge/frontend-Next.js-000000?style=flat-square&logo=next.js&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/database-PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)

</div>

---

## 📌 What Is This Project?

BankPulse predicts whether a bank customer will subscribe to a **term deposit**,
based on their demographic, account, and prior-campaign information — so a
bank can prioritize the right customers instead of cold-calling everyone.

This repository contains **two layers**, built on top of each other:

| Layer | What It Is | Required By |
|---|---|---|
| 🧠 **ML Notebook** | Data prep → models → neural net → clustering, in one evolving `.ipynb` | ✅ CS-13410 course (graded) |
| 🖥️ **Web Application** | FastAPI + PostgreSQL + Next.js app serving the trained models | ➕ Extra scope (not graded, built on top) |

> The notebook is always the source of truth for the ML work. The application
> only *consumes* what the notebook has already produced — it never retrains
> anything.

---

## 👥 Team

| Name | SAP ID |
|---|---|
| Bahawal Khan | 70148648 |
| Liaqat Fareed | 70149802 |
| Ali Farooq | 70150406 |
| Zeeshan Arif | 70146333 |

**Course:** CS-13410 — Introduction to Machine Learning · Fall 2026 · BSCS
**Repository:** https://github.com/bahawal-khan/bankpulse-ml-project

---

## 🗂️ Dataset at a Glance

<div align="center">

| 📊 Rows | 📋 Features | 🎯 Target | ⚖️ Class Balance |
|:---:|:---:|:---:|:---:|
| **45,211** | **16** (7 numeric, 9 categorical) | `y` — subscribed? (yes/no) | 88.3% no / 11.7% yes |

</div>

**Source:** [UCI Bank Marketing Dataset](https://archive.ics.uci.edu/dataset/222/bank+marketing) — public, anonymized, free for academic use.

> ⚠️ **Known trap:** the `duration` column (call length) is excluded from the
> deployable model — it's only known *after* a call happens, so including it
> would leak future information into a "before-the-call" prediction. See
> Section 1.7 of the notebook for the full discussion.

---

## 🔄 The Full Project Flow

```mermaid
flowchart TD
    A["Raw Dataset: bank-full.csv"] --> B["Part 1: Data Preparation"]
    B --> C["Part 2: Naive Bayes and Decision Tree"]
    C --> D["Part 3: Ensembles and Tuning"]
    D --> E["Part 4: Neural Net and Clustering"]
    E --> F["Part 5: Final Notebook and Report"]

    B --> M1["preprocessing.pkl"]
    C --> M2["naive_bayes.pkl / decision_tree.pkl"]
    D --> M3["random_forest.pkl / adaboost.pkl / gradient_boost.pkl"]
    E --> M4["mlp.keras / kmeans.pkl"]

    M1 --> G["FastAPI Backend"]
    M2 --> G
    M3 --> G
    M4 --> G

    G --> H["PostgreSQL Database"]
    G --> I["Next.js Frontend"]
    G --> J["PDF / Word Report"]

    style A fill:#2563EB,color:#ffffff
    style B fill:#16A34A,color:#ffffff
    style C fill:#16A34A,color:#ffffff
    style D fill:#16A34A,color:#ffffff
    style E fill:#16A34A,color:#ffffff
    style F fill:#16A34A,color:#ffffff
    style G fill:#D97706,color:#ffffff
    style H fill:#D97706,color:#ffffff
    style I fill:#D97706,color:#ffffff
    style J fill:#D97706,color:#ffffff
```

---

## 🧭 Part-by-Part Progress (Notebook Track — Graded)

<div align="center">

| Part | Focus | Due Date | Status |
|:---:|---|:---:|:---:|
| **1** | Data Preparation & Leakage-Free Pipeline | 08-10-2026 | ✅ **Done** |
| **2** | Naive Bayes vs. Decision Tree + Manual Gini | 05-11-2026 | ✅ **Done** |
| **3** | Ensembles + Hyperparameter Tuning | 19-11-2026 | ✅ **Done** |
| **4** | MLP + Clustering + Interpretability/Fairness | 17-12-2026 | ✅ **Done** |
| **5** | Final Notebook + Report + Viva | Week 16 | ⬜ Not started |

</div>

### ✅ Part 1 Highlights
- Problem framed as **binary classification** (Accuracy / F1 / ROC-AUC)
- No true missing values — `"unknown"` categorical placeholders kept as a
  legitimate category (not dropped)
- **0 duplicate rows**, outliers kept (genuine, not errors)
- **5 EDA visualizations**: target distribution, age distribution, balance
  vs. target, previous-outcome vs. target, correlation heatmap
- Leakage-free `Pipeline` + `ColumnTransformer` — fit only on the training
  split (36,168 rows), applied to the test split (9,043 rows)
- `duration` excluded — see the leakage discussion above
- `preprocessing.pkl` saved for reuse in every later part

### ✅ Part 2 Highlights
- **Stratified 5-fold CV** with preprocessing *inside* the pipeline (no leakage in any fold)
- Dummy baseline scores 88.3 % accuracy but F1 = 0, so **F1 / ROC-AUC** drive the comparison
- Gaussian Naive Bayes vs. Decision Tree (unpruned, depth 5, tuned depth 8 + balanced weights)
- Tuned tree edges out Naive Bayes: CV ROC-AUC 0.755 vs 0.740, held-out test 0.764 vs 0.751
- Unpruned tree overfits (train AUC 1.00 vs validation 0.62), fixed by a validation-curve depth sweep
- **Gini / Information Gain computed by hand** on a 20-customer sample and verified against scikit-learn
- `duration` leak quantified in a benchmark (tree AUC 0.755 → 0.875) and kept out of the deployable model
- Saved `naive_bayes.pkl`, `decision_tree.pkl` (full pipelines) and `part2_metrics.json`

### ✅ Part 3 Highlights
- **Random Forest, AdaBoost, XGBoost** plus **Ridge / Lasso / Elastic Net** (penalised logistic regression), with the same split and CV as Parts 1-2
- Tuned with `GridSearchCV` and `RandomizedSearchCV` on the training split only; the test set is scored once
- Best model: **XGBoost, test ROC-AUC 0.809** (Part 2 tree 0.764); Random Forest 0.799, AdaBoost 0.794, linear models 0.773
- Out-of-fold **threshold tuning** for the imbalanced target; L1 vs L2 sparsity demonstrated
- Saved `random_forest.pkl`, `adaboost.pkl`, `gradient_boost.pkl` and `part3_metrics.json`; progress report in [`docs/PART3_PROGRESS_REPORT.md`](docs/PART3_PROGRESS_REPORT.md)

### ✅ Part 4 Highlights
- **Keras MLP** (50-64-32-1) with dropout, L2 weight decay, early stopping and class weights; the unregularised twin overfits (train-validation AUC gap 0.09), the regularised one does not
- **MLP vs XGBoost** on the same test set: AUC 0.795 vs 0.808 (5-seed MLP mean 0.794), difference +0.013 with a paired-bootstrap 95 % CI [+0.007, +0.020], so XGBoost stays the best model
- **PCA** (17 components for 90 % variance) and **K-Means** (k = 4, elbow + silhouette): one segment (15 % of customers) subscribes at 1.7x the average rate, and the segments hold on unseen customers
- **SHAP** (global + per-customer explanations) and a **fairness audit** by age and marital status; the 60+ group is over-targeted, and dropping the sensitive columns does not remove the gaps
- Saved `mlp.keras`, `mlp_preprocessor.pkl`, `kmeans.pkl`, `part4_metrics.json`, ten `figures/part4_*.png`; write-up in [`docs/PART4_INTERPRETABILITY_FAIRNESS.md`](docs/PART4_INTERPRETABILITY_FAIRNESS.md)

---

## 🧩 Application Track (Extra Scope — Not Graded)

<div align="center">

| Phase | What Gets Built | Status |
|:---:|---|:---:|
| 0.5 | Public landing page (Next.js, shadcn/ui, animations) | ⬜ Not started |
| 2 | Auth — OTP signup/login, JWT | ⬜ Not started |
| 4 | Prediction + CSV upload (FastAPI + PostgreSQL) | ⬜ Not started |
| 6 | Dashboard — charts, stats, model comparison | ⬜ Not started |
| 8 | PDF / Word report generation (with charts + explanation) | ⬜ Not started |
| 9 | Deployment — Vercel (`khanova.tech`) + Hostinger (`api.khanova.tech`) | ⬜ Not started |

</div>

> Full phase-by-phase breakdown: [`docs/ROADMAP.md`](docs/ROADMAP.md)

### 🏗️ Application Architecture

```mermaid
flowchart LR
    U["Company User"] --> FE["Next.js Frontend: Vercel, khanova.tech"]
    FE --> BE["FastAPI Backend: Hostinger, api.khanova.tech"]
    BE --> DB["PostgreSQL: companies, customers, predictions, reports"]
    BE --> ML["Saved ML Models from the notebook"]
    BE --> RPT["PDF / Word Report Generator"]

    style FE fill:#2563EB,color:#ffffff
    style BE fill:#16A34A,color:#ffffff
    style DB fill:#D97706,color:#ffffff
    style ML fill:#DC2626,color:#ffffff
    style RPT fill:#7C3AED,color:#ffffff
```

**Core idea:** the backend only ever *loads and serves* `.pkl`/`.keras`
files the notebook already produced — it never retrains a model.

---

## 📁 Repository Structure

```
ML_Semester_Project/
├── 📓 notebooks/
│   └── BankPulse_ML_Project.ipynb     ← the graded notebook (Parts 1–5 live here)
├── 📊 data/
│   ├── bank-full.csv                   ← dataset (45,211 rows)
│   └── bank-names.txt                  ← UCI's official column reference
├── 🧠 saved_models/                    ← trained artifacts, produced by the notebook
│   ├── preprocessing.pkl
│   ├── naive_bayes.pkl, decision_tree.pkl                      ← Part 2
│   ├── random_forest.pkl, adaboost.pkl, gradient_boost.pkl     ← Part 3
│   └── mlp.keras, mlp_preprocessor.pkl, kmeans.pkl             ← Part 4
├── 🖼️ figures/                         ← exported chart images
├── 📄 docs/
│   ├── PART1_PROPOSAL.md               ← 1-page Part 1 proposal
│   ├── PART3_PROGRESS_REPORT.md        ← Part 3 / Week 11 progress report
│   ├── PART4_INTERPRETABILITY_FAIRNESS.md  ← Part 4 interpretability & fairness discussion
│   └── ROADMAP.md                      ← full phase-by-phase build plan
├── ⚙️ backend/                         ← FastAPI app (built from Phase 2 onward)
├── 🖥️ frontend/                        ← Next.js app (built from Phase 0.5 onward)
├── requirements.txt
└── README.md                           ← you are here
```

---

## 🚀 Getting Started (Notebook)

```bash
# 1. Clone the repo
git clone https://github.com/bahawal-khan/bankpulse-ml-project.git
cd bankpulse-ml-project

# 2. Create & activate a virtual environment
python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # macOS/Linux

# 3. Install dependencies
pip install -r requirements.txt

# 4. Open notebooks/BankPulse_ML_Project.ipynb in VS Code
#    → select the venv kernel → Run All
```

---

## 🛠️ Tech Stack

<div align="center">

| Layer | Tools |
|---|---|
| **ML / Notebook** | Python · pandas · NumPy · scikit-learn · XGBoost · SHAP · TensorFlow/Keras |
| **Backend** | FastAPI · Pydantic · SQLAlchemy · JWT Auth |
| **Database** | PostgreSQL |
| **Frontend** | Next.js · Tailwind CSS · shadcn/ui · Framer Motion |
| **Reports** | WeasyPrint (PDF) · python-docx (Word) |
| **Deployment** | Vercel (frontend) · Hostinger VPS (backend) — domain `khanova.tech` |

</div>

---

## 📜 Academic Integrity Note

All code in this repository is written and understood by the group members.
Where external references or AI tools assisted development, the relevant
sections are attributed, in line with the course's academic integrity policy.

---

<div align="center">

**Built for CS-13410 — Introduction to Machine Learning · Fall 2026**

</div>