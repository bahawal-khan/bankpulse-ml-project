# Part 1 Proposal — BankPulse

**Course:** CS-13410 — Introduction to Machine Learning
**Group Members:**
- Bahawal Khan (70148648)
- Liaqat Fareed (70149802)
- Ali Farooq (70150406)
- Zeeshan Arif (70146333)

**GitHub Repository:** https://github.com/bahawal-khan/bankpulse-ml-project.git

---

## 1. Problem Statement

A bank runs telemarketing campaigns to sell term deposits to its customers.
Contacting every customer is costly and inefficient, since most contacted
customers decline. This project builds a machine learning system that
predicts, from a customer's demographic, account, and prior-campaign
information, how likely they are to subscribe to a term deposit — allowing
the bank to prioritize high-probability customers and design more effective,
targeted campaigns.

## 2. Dataset Description

| Item | Detail |
|---|---|
| Name | Bank Marketing Dataset |
| Source | UCI Machine Learning Repository |
| Link | https://archive.ics.uci.edu/dataset/222/bank+marketing |
| File used | `bank-full.csv` |
| Rows | 45,211 |
| Features | 16 (7 numeric, 9 categorical) |
| License | Public, citation-only, fully anonymized — no personal identifiers |

**Feature list:** `age`, `job`, `marital`, `education`, `default`, `balance`,
`housing`, `loan`, `contact`, `day`, `month`, `duration`, `campaign`, `pdays`,
`previous`, `poutcome`.

## 3. Target Variable

| Item | Value |
|---|---|
| Target | `y` — has the client subscribed to a term deposit? |
| Task type | Binary Classification |
| Class balance | ~88.3% "no" / ~11.7% "yes" (imbalanced) |
| Success metrics | Accuracy, F1-score, ROC-AUC (F1/ROC-AUC prioritized) |

## 4. Why This Dataset Fits the Semester Project

- Well above the 1,000-row minimum (45,211 rows).
- Natural mix of numeric and categorical features for preprocessing practice.
- Supports every required model family: Naive Bayes, Decision Tree, Random
  Forest, AdaBoost, Gradient Boosting (XGBoost), MLP, and K-Means/PCA for
  customer segmentation.
- Class imbalance gives a genuine reason to use F1/ROC-AUC and stratified
  cross-validation, not just accuracy.
- Contains a well-documented "leakage trap" (the `duration` feature), which
  supports a strong data-leakage / responsible-ML discussion for the final
  report.
- Publicly available, free for academic use, no privacy concerns.

## 5. Planned Approach

Raw Data → Leakage-free Pipeline (impute/scale/encode) → Naive Bayes +
Decision Tree (Part 2) → Random Forest / AdaBoost / Gradient Boosting +
Hyperparameter Tuning (Part 3) → MLP + K-Means/PCA + Interpretability (Part 4)
→ Final Integrated Notebook, Report, and Viva (Part 5).
