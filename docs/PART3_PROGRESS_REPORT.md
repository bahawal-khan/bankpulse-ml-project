# BankPulse — Progress Report (Part 3 / Week 11)
**CS-13410 Introduction to Machine Learning · Fall 2026**
**Group:** Bahawal Khan (70148648), Liaqat Fareed (70149802), Ali Farooq (70150406), Zeeshan Arif (70146333)
**Repository:** https://github.com/bahawal-khan/bankpulse-ml-project

## 1. Where we are
Parts 1-3 of the notebook are complete. The pipeline (Part 1), Naive Bayes / Decision Tree baselines (Part 2) and the ensemble, regularised and tuned models (Part 3) all share one stratified split (36,168 train / 9,043 test rows) and one 5-fold CV, so every number is comparable. `duration` is excluded because it is only known after the call.

## 2. What was done in Part 3
- Trained **Random Forest, AdaBoost and XGBoost** plus **Ridge / Lasso / Elastic Net** logistic regression (L2 / L1 / mixed penalty, the classification counterpart of those regressors).
- **Tuned systematically** on the training split only: `GridSearchCV` for Ridge and Lasso, `RandomizedSearchCV` for Elastic Net, Random Forest, AdaBoost and XGBoost, optimising ROC-AUC with stratified 5-fold CV.
- Chose a decision **threshold** from out-of-fold training predictions (no test labels used), because accuracy is misleading at an 88 / 12 class split.
- Saved `random_forest.pkl`, `adaboost.pkl`, `gradient_boost.pkl` (full pipelines), `logistic_elasticnet.pkl` and `part3_metrics.json`.

## 3. Results on the held-out test set
| Model | ROC-AUC | Recall | Precision | F1 @0.5 | F1 @tuned thr |
|---|---|---|---|---|---|
| XGBoost | 0.8085 | 0.466 | 0.520 | 0.492 | 0.497 |
| Random Forest | 0.7991 | 0.628 | 0.347 | 0.447 | 0.477 |
| AdaBoost | 0.7942 | 0.178 | 0.648 | 0.279 | 0.466 |
| Logistic ElasticNet | 0.7731 | 0.642 | 0.264 | 0.375 | 0.442 |
| Logistic Lasso (L1) | 0.7730 | 0.644 | 0.264 | 0.375 | 0.439 |
| Logistic Ridge (L2) | 0.7729 | 0.647 | 0.264 | 0.375 | 0.446 |
| Decision Tree (Part 2) | 0.7637 | 0.560 | 0.361 | 0.439 | 0.459 |

**Best model: XGBoost** with test ROC-AUC 0.8085, an improvement of +0.0448 over the Part 2 decision tree (0.7637).
Tuning raised cross-validated AUC for every model (see the tuning-gain table in 3.4). Boosting and bagging clearly beat the single tree, while the three penalised linear models cluster together, which suggests the signal is only moderately non-linear. AdaBoost ranks customers well but its F1 at 0.5 is low because it has no class weighting; the tuned threshold repairs this.

## 4. What remains
- **Part 4 (due 17-12-2026):** MLP neural network, K-Means + PCA customer segments, SHAP interpretability and a fairness check on age / marital status.
- **Part 5:** final notebook clean-up, written report, viva preparation.
- **Application track (extra scope):** landing page, OTP login, prediction API + PostgreSQL, dashboard and PDF / Word reports, deployment on Vercel and Hostinger.

## 5. Risks and mitigation
| Risk | Mitigation |
|---|---|
| Moderate ceiling: ROC-AUC around 0.80 without `duration` | Honest reporting; segmentation and explanations (Part 4) add business value beyond raw AUC |
| Class imbalance (11.7 % positives) | Class weights / `scale_pos_weight`, F1 and ROC-AUC as primary metrics, out-of-fold threshold tuning |
| Over-tuning to the training CV | Test set used once; CV standard deviations reported |
| Fairness (age, marital status are model inputs) | Dedicated group-wise evaluation planned in Part 4 |
| Team time vs application scope | The graded notebook is always finished first; the web app only consumes saved models |
