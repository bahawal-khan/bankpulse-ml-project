# BankPulse — Combined Roadmap (Assignments + Application)

Two tracks run side by side: the **graded notebook track** (Parts 1-4, tied to
assignment deadlines) and the **application track** (frontend + backend +
database, extra scope). The notebook track always comes first in each phase —
the application only ever *consumes* what the notebook has already produced,
so the graded deliverable is never blocked by app work.

---

## Phase 0 — Setup ✅

- [x] Dataset finalized: UCI Bank Marketing (`bank-full.csv`, 45,211 rows)
- [x] Project folder structure created (`ML_Semester_Project/`)
- [x] GitHub repo created (private), instructor added as collaborator
- [ ] Dataset approval requested from instructor (see `docs/PART1_PROPOSAL.md`)
- [ ] Group registered (3-4 members) by Week 3

## Phase 0.5 — Public Landing Page (parallel, not graded)

- [ ] Next.js app scaffolded, deployed to Vercel, domain `khanova.tech` connected
- [ ] Navbar + footer + hero (typing effect) + feature cards (scroll animation)
- [ ] shadcn/ui components, Framer Motion scroll/hover effects

## Phase 1 — ML: Part 1, Data Preparation ✅ (Due 08-10-2026)

- [x] Problem framing (target `y`, binary classification, Accuracy/F1/ROC-AUC)
- [x] Data cleaning (missing/"unknown", duplicates, outliers, class imbalance)
- [x] EDA — 5 visualizations (target dist., age dist., balance vs y,
      poutcome vs y, correlation heatmap)
- [x] Leakage-free `Pipeline` + `ColumnTransformer` (fit on train only)
- [x] `duration` leakage trap documented and excluded from the feature set
- [x] `saved_models/preprocessing.pkl` saved
- [x] 1-page proposal finalized with real group member names (`docs/PART1_PROPOSAL.md`)
- [x] Submitted on Slate/LMS with Assignment 1 (GitHub link)

## Phase 2 — Auth System (parallel, Weeks 2-5, not graded)

- [ ] `companies`, `otp_verifications` tables (PostgreSQL)
- [ ] `POST /auth/register` → OTP email
- [ ] `POST /auth/verify-otp`
- [ ] `POST /auth/login` → JWT
- [ ] `POST /auth/forgot-password`, `POST /auth/reset-password`
- [ ] `/register`, `/verify-otp`, `/login`, `/forgot-password` pages (Next.js)

## Phase 3 — ML: Part 2, Supervised Baseline ✅ (Due 05-11-2026)

- [x] Train Naive Bayes (GaussianNB) on preprocessed data
- [x] Train Decision Tree (unpruned, depth 5, tuned depth 8 + balanced) with a CV depth sweep
- [x] Manual Gini / Information-Gain calculation on a 20-customer sample, verified against scikit-learn
- [x] Stratified 5-fold cross-validation; Accuracy, Precision, Recall, F1, ROC-AUC
- [x] Final held-out test evaluation (confusion matrices, ROC curves, feature importance)
- [x] `duration` benchmark (leakage quantified, not deployed)
- [x] Comparison write-up (½ page): which model wins and why (notebook Section 2.10)
- [x] Save `naive_bayes.pkl`, `decision_tree.pkl`, `part2_metrics.json`
- [ ] Push to GitHub and submit link on Slate with Assignment 2

## Phase 4 — Core Backend: Prediction + Data Ingestion (Weeks 6-9, not graded)

- [ ] `customers` table + `POST /customers` (single entry)
- [ ] `POST /customers/upload-csv` (bulk, validated)
- [ ] `POST /predict/single`, `POST /predict/batch` (loads `.pkl` from Part 2/3)
- [ ] `predictions` table + `GET /predictions` (company-scoped)
- [ ] `/predict`, `/upload`, `/history` pages (Next.js)

## Phase 5 — ML: Part 3, Ensembles + Tuning (Due 19-11-2026)

- [ ] Random Forest, AdaBoost, Gradient Boosting (XGBoost)
- [ ] Ridge/Lasso/Elastic Net where relevant
- [ ] Hyperparameter tuning (GridSearchCV / RandomizedSearchCV / Optuna)
- [ ] Held-out test performance report
- [ ] 1-2 page progress report (doubles as Week 11 progress report)
- [ ] Save `random_forest.pkl`, `adaboost.pkl`, `gradient_boosting.pkl`
- [ ] Backend switched to serve the new best model (`model_version` updated)

## Phase 6 — Dashboard (Weeks 12-13, not graded)

- [ ] `GET /dashboard/summary`, `GET /dashboard/model-comparison`
- [ ] `/dashboard` page: stat cards, prediction-split donut, model-comparison bar chart

## Phase 7 — ML: Part 4, Neural Net + Unsupervised (Due 17-12-2026)

- [ ] MLP (Keras or PyTorch) with Dropout / weight decay / early stopping
- [ ] K-Means clustering (and/or PCA) + interpretation of clusters
- [ ] Compare MLP vs. best Part 3 model
- [ ] Interpretability + fairness discussion (SHAP / feature importance)
- [ ] Save `mlp.keras` (or `.pt`), `kmeans.pkl`
- [ ] `GET /predictions/{id}/explain`, `GET /dashboard/segments`
- [ ] `/segments` page + explanation panel on `/predict` result

## Phase 8 — Report Generation (Weeks 14-15, not graded)

- [ ] Shared `COLORS` theme (same hex codes in Tailwind config and matplotlib)
- [ ] Chart image generation (matplotlib) matching dashboard styling
- [ ] `GET /reports/{prediction_id}/pdf` (WeasyPrint)
- [ ] `GET /reports/{prediction_id}/docx` (python-docx)
- [ ] Batch (CSV) PDF/Word summary report endpoints
- [ ] "Download PDF" / "Download Word" buttons on result pages

## Phase 9 — Part 5: Final Integration (Week 16)

- [ ] Consolidate Parts 1-4 into one clean final notebook
- [ ] Push final notebook + all supporting files to GitHub
- [ ] Final written report, 8-12 pages (Intro, Dataset, Methods, Results,
      Discussion, Conclusion, References)
- [ ] Deployment/monitoring note + responsible-use/limitations statement
- [ ] 10-12 minute presentation prepared
- [ ] Viva prep — every member can explain every part of the pipeline
- [ ] App deployed: frontend → Vercel (`khanova.tech`), backend → Hostinger
      (`api.khanova.tech`), DNS + SSL configured, CORS locked down

---

## Key Principle

The notebook (graded) always leads; the application (extra) always follows
and reuses what the notebook already produced (`saved_models/*.pkl`). This
way a slipped app deadline never puts the graded deliverable at risk.
