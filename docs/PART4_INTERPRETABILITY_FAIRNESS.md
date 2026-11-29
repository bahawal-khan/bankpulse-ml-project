# BankPulse - Interpretability & Fairness Discussion (Part 4)

## What drives the predictions
SHAP on the best model (XGBoost) ranks the following original features highest by mean absolute impact: `month`, `contact`, `poutcome`, `housing`, `balance`. Of the sensitive inputs, `age` ranks 8 and `marital` ranks 6 out of 15 original features, so they do influence the model; they are not negligible. Two cautions apply. First, `month` and `day` describe *when the bank called*, not a customer trait, so they partly capture the bank's own campaign timing and may not transfer to a new campaign. Second, `duration` was deliberately excluded (it is only known after the call), which is why the ROC-AUC stays around 0.81 instead of the inflated value a leaky model would show.

## What the unsupervised analysis adds
K-Means found 4 customer segments (silhouette 0.14); the best segment subscribes at 1.7x the overall rate. The segments hold up on unseen customers, so they can guide who is called first. Their separation is modest, so they are a prioritisation aid, not a hard classification.

## Fairness findings
- **By age**, the model selects the group "60+" most (n = 337, base rate 33%, selection rate 69%, false-positive rate 59%) and "45-59" least; the selection ratio is 0.13 and the recall gap between age bands is 0.45. That group is selected at roughly 2.1x its true subscription rate, so the model over-targets it and wastes calls; small groups also give unstable estimates. Part of the gap follows real differences in subscription rates, but the errors are not balanced across ages.
- **By marital status**, the selection ratio is 0.53 and the recall gap 0.15.
- **Removing `age` and `marital`** changed test AUC by -0.0035: the group gaps shrink only partly (see the table in 4.7) because correlated features such as job, balance and housing loan carry much of the same information, so deleting the columns is not a complete fix.

## Bias and responsible-use risks
1. **Sampling / historical bias:** the data are 2008-2010 calls of one Portuguese bank. Customers who were never called do not appear, and past calling habits are baked into the labels.
2. **Proxy features:** job, balance and housing loan can stand in for age or family status.
3. **Imbalanced target:** only 11.7 % subscribed; a model can look accurate while ignoring minorities.
4. **Model drift:** economic conditions and channels change, so performance must be monitored.

## Mitigations we recommend
Use the model to **rank** customers for call priority, never to refuse a service. Report recall and selection rate by age and marital status on every new campaign, and review a group when its gap grows. Keep a human in the loop, give each call-list decision a SHAP-based reason, and retrain on recent data. Treat age and marital status as sensitive attributes and document why they are (or are not) used.
