<div align="center">

# 🏦 BankPulse
### Know who will say *yes* before you pick up the phone.

*An end-to-end Machine Learning project, from raw bank data to a live, explainable prediction app.*

<br>

[![Live App](https://img.shields.io/badge/🚀_Live_App-bankpulse--app.vercel.app-10b981?style=for-the-badge&logo=vercel&logoColor=white)](https://bankpulse-app.vercel.app)
[![API Health](https://img.shields.io/badge/⚙️_API_Health-online-6366f1?style=for-the-badge&logo=fastapi&logoColor=white)](https://bankpulse-ml-project.vercel.app/api/health)

![Course](https://img.shields.io/badge/course-CS--13410-2563eb?style=flat-square)
![Python](https://img.shields.io/badge/python-3.11-3776AB?style=flat-square&logo=python&logoColor=white)
![XGBoost](https://img.shields.io/badge/model-XGBoost-189AB4?style=flat-square)
![FastAPI](https://img.shields.io/badge/backend-FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![Next.js](https://img.shields.io/badge/frontend-Next.js-000000?style=flat-square&logo=next.js&logoColor=white)
![Supabase](https://img.shields.io/badge/database-Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white)
![Tests](https://img.shields.io/badge/tests-53_+_27_+_27_passing-10b981?style=flat-square)
![Audit](https://img.shields.io/badge/npm_audit-0_vulnerabilities-10b981?style=flat-square)

</div>

---

<div align="center">

### ✨ See how it flows

<picture>
  <source media="(max-width: 700px)" srcset="docs/assets/flow-mobile.svg">
  <img src="docs/assets/flow-desktop.svg" alt="Animated isometric flow of BankPulse: open the app, sign up or log in, upload a CSV, score and explain, get a ranked call list" width="100%">
</picture>

<sub>Animated, and it adapts to the screen: a wide layout on desktop, a vertical one on phones.</sub>

</div>

---

## 📸 The app

<div align="center">

<a href="https://bankpulse-app.vercel.app"><img src="docs/assets/landing.png" alt="BankPulse landing page" width="900"></a>

<sub>**The public landing page.** The card on the right shows what a score looks like: a probability, the reasons behind it, and a priority tier.</sub>

<br><br>

<a href="https://bankpulse-app.vercel.app"><img src="docs/assets/results.png" alt="BankPulse results after uploading a CSV" width="900"></a>

<sub>**Upload a CSV, get a ranked call list.** A plain-English summary, key numbers, and charts, with CSV, PDF and Word exports.</sub>

</div>

> 👉 **Try it:** [bankpulse-app.vercel.app](https://bankpulse-app.vercel.app). Create an account, then use *Download sample CSV* on the Predict page for a ready-made file.

---

## 📌 What is BankPulse?

Banks call thousands of customers to sell **term deposits**, and only about **1 in 9** says yes.
BankPulse predicts, *before the call*, how likely each customer is to subscribe, so a team can
**call the most promising people first** instead of dialling at random.

For every customer the app gives you:

| | |
|---|---|
| 🎯 **A probability** | How likely this person is to subscribe |
| 🏷️ **A priority tier** | High, Medium or Low, so the list is easy to act on |
| 🔍 **The reasons** | A SHAP explanation: which facts pushed the score up or down |
| 📈 **The business impact** | How many subscribers you reach by calling the top of the list first, compared with random calling |

This repository holds **two layers**, one built on top of the other:

| Layer | What it is | Role |
|---|---|---|
| 🧠 **ML Notebook** | Data prep, models, neural net and clustering in one evolving `.ipynb` | ✅ CS-13410 course project (graded) |
| 🖥️ **Web application** | FastAPI + Supabase + Next.js app that *serves* the trained models | ➕ Extra scope, built on top |

> The notebook is the source of truth for the ML work. The app only **loads and serves**
> the models the notebook produced. It never retrains anything.

---

## 🧭 How a user moves through the app

| Step | What the user does | What happens behind the scenes |
|:---:|---|---|
| **1** | Opens the public site | Static landing page with the story, a live demo and an FAQ |
| **2** | Creates an account or logs in | Supabase Auth: password, confirmed with a one-time email code |
| **3** | Uploads a CSV (up to 5,000 rows) or fills in one customer | The browser checks the columns first, then sends rows to the API |
| **4** | Reads the results | The API scores every row with XGBoost and returns SHAP reasons and a segment |
| **5** | Acts on the ranked list | Exports CSV, PDF or Word; every run is saved privately to *History* |

---

## ✅ Features

- **Ranked call list** from a CSV, or a single-customer form with a plain-English explanation
- **Explainable by default**: SHAP reasons for every customer, not just a score
- **Customer segments** (K-Means) found without using the answer, with different subscription rates
- **Dashboard** with activity over time, priority tiers and segment charts
- **Model page**: model comparison, test metrics, neural net vs XGBoost, and a **fairness check**
- **Reports** in **PDF and Word**, with charts and a written summary
- **Private workspace**: each user sees only their own data (row-level security)
- **Dark and light mode**, fully **responsive** from a 320 px phone to a wide desktop
- **No leakage**: the call duration is excluded, because it is only known *after* the call

---

## 🏗️ Architecture

```mermaid
flowchart LR
    U["👤 User"] --> FE["Next.js app<br/>Vercel"]
    FE -- "login, history, dashboard" --> SB[("Supabase<br/>Auth + Postgres + RLS")]
    FE -- "predictions + user token" --> API["FastAPI<br/>Vercel"]
    API -- "verify token" --> SB
    API --> ML["Trained models<br/>XGBoost, K-Means"]

    style FE fill:#2563EB,color:#ffffff
    style API fill:#16A34A,color:#ffffff
    style SB fill:#0F766E,color:#ffffff
    style ML fill:#DC2626,color:#ffffff
```

**Core idea:** the API loads the saved model files and serves predictions. Everything a user
owns (profile, batches, predictions, reports) lives in Supabase, protected by row-level security.

---

## 🔄 The full project flow

```mermaid
flowchart TD
    A["Raw dataset: bank-full.csv"] --> B["Part 1: Data preparation"]
    B --> C["Part 2: Naive Bayes and Decision Tree"]
    C --> D["Part 3: Ensembles and tuning"]
    D --> E["Part 4: Neural net and clustering"]
    E --> F["Part 5: Final notebook and report"]

    D --> M["Saved models"]
    E --> M
    M --> G["FastAPI backend"]
    G --> H["Next.js app"]
    H --> I["PDF / Word reports"]

    style A fill:#2563EB,color:#ffffff
    style B fill:#16A34A,color:#ffffff
    style C fill:#16A34A,color:#ffffff
    style D fill:#16A34A,color:#ffffff
    style E fill:#16A34A,color:#ffffff
    style F fill:#D97706,color:#ffffff
    style G fill:#7C3AED,color:#ffffff
    style H fill:#7C3AED,color:#ffffff
```

---

## 🗂️ Dataset at a glance

<div align="center">

| 📊 Rows | 📋 Features | 🎯 Target | ⚖️ Class balance |
|:---:|:---:|:---:|:---:|
| **45,211** | **16** (7 numeric, 9 categorical) | `y`: subscribed? (yes / no) | 88.3 % no / 11.7 % yes |

</div>

**Source:** [UCI Bank Marketing Dataset](https://archive.ics.uci.edu/dataset/222/bank+marketing): public, anonymised, free for academic use.

> ⚠️ **Known trap:** the `duration` column (call length) is excluded from the deployable model.
> It is only known *after* a call, so using it would leak the future into a "before-the-call"
> prediction. The leak is quantified in the notebook (tree AUC 0.755 → 0.875) and kept out of the app.

---

## 🧭 Notebook progress (graded track)

<div align="center">

| Part | Focus | Due | Status |
|:---:|---|:---:|:---:|
| **1** | Data preparation and a leakage-free pipeline | 08-10-2026 | ✅ Done |
| **2** | Naive Bayes vs Decision Tree + manual Gini | 05-11-2026 | ✅ Done |
| **3** | Ensembles + hyperparameter tuning | 19-11-2026 | ✅ Done |
| **4** | MLP + clustering + interpretability and fairness | 17-12-2026 | ✅ Done |
| **5** | Final notebook + report + viva | Week 16 | ⬜ Not started |

</div>

<details>
<summary><b>✅ Part 1: Data preparation</b></summary>

- Problem framed as **binary classification** (Accuracy / F1 / ROC-AUC)
- No true missing values; `"unknown"` placeholders kept as a legitimate category (not dropped)
- **0 duplicate rows**, outliers kept (genuine, not errors)
- **5 EDA visualisations**: target distribution, age distribution, balance vs target, previous outcome vs target, correlation heatmap
- Leakage-free `Pipeline` + `ColumnTransformer`, fit only on the training split (36,168 rows) and applied to the test split (9,043 rows)
- `duration` excluded; `preprocessing.pkl` saved for reuse in every later part

</details>

<details>
<summary><b>✅ Part 2: Naive Bayes vs Decision Tree</b></summary>

- **Stratified 5-fold CV** with preprocessing *inside* the pipeline (no leakage in any fold)
- Dummy baseline scores 88.3 % accuracy but F1 = 0, so **F1 / ROC-AUC** drive the comparison
- Gaussian Naive Bayes vs Decision Tree (unpruned, depth 5, tuned depth 8 + balanced weights)
- Tuned tree edges out Naive Bayes: CV ROC-AUC 0.755 vs 0.740, held-out test 0.764 vs 0.751
- Unpruned tree overfits (train AUC 1.00 vs validation 0.62), fixed by a validation-curve depth sweep
- **Gini / Information Gain computed by hand** on a 20-customer sample and verified against scikit-learn
- Saved `naive_bayes.pkl`, `decision_tree.pkl` and `part2_metrics.json`

</details>

<details>
<summary><b>✅ Part 3: Ensembles and tuning</b></summary>

- **Random Forest, AdaBoost, XGBoost** plus **Ridge / Lasso / Elastic Net**, with the same split and CV as Parts 1 and 2
- Tuned with `GridSearchCV` and `RandomizedSearchCV` on the training split only; the test set is scored once
- Best model: **XGBoost, test ROC-AUC 0.809** (Part 2 tree 0.764); Random Forest 0.799, AdaBoost 0.794, linear models 0.773
- Out-of-fold **threshold tuning** for the imbalanced target; L1 vs L2 sparsity demonstrated
- Progress report: [`docs/PART3_PROGRESS_REPORT.md`](docs/PART3_PROGRESS_REPORT.md)

</details>

<details>
<summary><b>✅ Part 4: Neural net, clustering, interpretability and fairness</b></summary>

- **Keras MLP** (50-64-32-1) with dropout, L2 weight decay, early stopping and class weights; the unregularised twin overfits, the regularised one does not
- **MLP vs XGBoost** on the same test set: AUC 0.795 vs 0.808; paired-bootstrap 95 % CI of the gap [+0.007, +0.020], so XGBoost stays the best model
- **PCA** (17 components for 90 % variance) and **K-Means** (k = 4, elbow + silhouette): one segment (15 % of customers) subscribes at 1.7x the average rate, and the segments hold on unseen customers
- **SHAP** (global and per-customer) and a **fairness audit** by age and marital status; the 60+ group is over-targeted, and dropping the sensitive columns does not remove the gaps
- Write-up: [`docs/PART4_INTERPRETABILITY_FAIRNESS.md`](docs/PART4_INTERPRETABILITY_FAIRNESS.md)

</details>

---

## 🔐 Security

The app was audited by attacking it, then fixed and covered by tests.

| Area | What is in place |
|---|---|
| **API access** | Calls need a valid Supabase login token; per-user rate limits on single and batch predictions |
| **Input safety** | Strict validation, CSV size / column / row / cell limits, no input echoed back in errors |
| **CORS** | Exact allowed origins only, no wildcards |
| **Browser** | Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, referrer policy, HSTS in production |
| **Database** | Row-level security on every table, length limits as check constraints, least-privilege grants |
| **Exports** | CSV formula-injection guard, so a customer id like `=HYPERLINK(...)` is exported as plain text |
| **Accounts** | Same message whether or not an email exists (no account probing); password + email-code confirmation |
| **Supply chain** | `npm audit`: 0 vulnerabilities; only the public (publishable) Supabase key ever reaches the browser |

---

## 🧪 Testing

| Suite | Tool | Tests | What it covers |
|---|---|:---:|---|
| Backend | `pytest` | **53** | API contract, validation, auth, rate limits, CSV attacks |
| Frontend unit | `vitest` | **27** | Formatters, CSV safety, analysis text, API client |
| End-to-end | `Playwright` | **27** | Real browser: login, sign-up, predictions, CSV, exports, security headers, XSS, layouts from 320 px to 1440 px |

```bash
# Backend (virtual environment active)
cd backend
pip install -r requirements-dev.txt
python -m pytest -q

# Frontend
cd frontend
npm install
npx playwright install chromium
npm test              # unit tests
npm run test:e2e      # end-to-end (starts the API and the built app by itself)
npm audit
```

---

## 🛠️ Tech stack

<div align="center">

| Layer | Tools |
|---|---|
| **ML / Notebook** | Python · pandas · NumPy · scikit-learn · XGBoost · SHAP · TensorFlow / Keras |
| **Backend** | FastAPI · Pydantic · Uvicorn · hosted on Vercel |
| **Database and Auth** | Supabase (PostgreSQL, Auth, row-level security) |
| **Frontend** | Next.js · React · TypeScript · Tailwind CSS · Recharts · Framer Motion |
| **Reports** | jsPDF (PDF) · docx (Word), generated in the browser |
| **Testing** | pytest · Vitest · Playwright |
| **Deployment** | Vercel (frontend and API) · Supabase (database and auth) |

</div>

---

## 🚀 Run it yourself

### 1. The notebook

```bash
git clone https://github.com/bahawal-khan/bankpulse-ml-project.git
cd bankpulse-ml-project

python -m venv venv
venv\Scripts\activate          # Windows
# source venv/bin/activate     # macOS / Linux

pip install -r requirements.txt
# open notebooks/BankPulse_ML_Project.ipynb in VS Code → select the venv kernel → Run All
```

### 2. The API

```bash
cd backend
pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8000
# open http://localhost:8000/api/docs for the interactive API docs
```

### 3. The web app

```bash
cd frontend
copy .env.example .env.local      # macOS / Linux: cp .env.example .env.local
# fill in NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and NEXT_PUBLIC_API_URL
npm install
npm run dev                       # http://localhost:3000
```

The database schema is in [`database/schema.sql`](database/schema.sql); run it once in the Supabase SQL editor.
Only the **publishable** key belongs in the frontend. Never commit `.env.local` or a service-role key.

---

## 📁 Repository structure

```
bankpulse-ml-project/
├── 📓 notebooks/
│   └── BankPulse_ML_Project.ipynb      ← the graded notebook (Parts 1–5)
├── 📊 data/                            ← bank-full.csv + UCI column reference
├── 🧠 saved_models/                    ← artefacts produced by the notebook
├── 🖼️ figures/                         ← exported chart images
├── ⚙️ backend/                         ← FastAPI: models, security, tests
│   ├── app/                            ← config, security, schemas, services
│   ├── models/                         ← the model files the API serves
│   └── tests/                          ← 53 pytest tests
├── 🖥️ frontend/                        ← Next.js app
│   ├── app/ · components/ · lib/       ← pages, UI, API + Supabase clients
│   └── tests/                          ← unit (Vitest) and end-to-end (Playwright)
├── 🗄️ database/                        ← schema.sql + migrations (RLS, hardening)
├── 📄 docs/                            ← part reports, API contract, roadmap, README images
├── requirements.txt
└── README.md                           ← you are here
```

---

## ⚖️ Responsible use

BankPulse exists to **rank outreach**, never to refuse anyone a service. The fairness audit in the
notebook (and on the app's *Model* page) shows where outcomes differ by age and marital status, and why
those gaps need a human to look at them before any campaign decision.

---

## 👥 Team

| Name | SAP ID |
|---|---|
| Bahawal Khan | 70148648 |
| Liaqat Fareed | 70149802 |
| Ali Farooq | 70150406 |
| Zeeshan Arif | 70146333 |

**Course:** CS-13410 · Introduction to Machine Learning · Fall 2026 · BSCS

---

## 📜 Academic integrity

All code in this repository is written and understood by the group members. Where external
references or AI tools assisted development, the relevant sections are attributed, in line with the
course's academic integrity policy.

---

<div align="center">

**[🚀 Open the live app](https://bankpulse-app.vercel.app)** · **[⚙️ API health](https://bankpulse-ml-project.vercel.app/api/health)** · **[🐙 Repository](https://github.com/bahawal-khan/bankpulse-ml-project)**

<sub>Built for CS-13410 · Introduction to Machine Learning · Fall 2026</sub>

</div>
