"""Source text of the BankPulse knowledge base. build_kb_pdf.py turns it into the PDF that the chatbot ingests.

Rules for this file: facts only (from the README, notebook and app), no secrets, no personal identifiers (no student
ID numbers, no e-mails). Every paragraph must make sense on its own, because retrieval returns single paragraphs.
"""

TITLE = "BankPulse Knowledge Base"
SUBTITLE = "Official reference document for the BankPulse chatbot (CS-13410 Introduction to Machine Learning, Fall 2026)"

SECTIONS = [
 ("1. Overview", [
  "BankPulse is a machine learning web application that predicts, before a phone call is made, how likely a bank customer is to subscribe to a term deposit. A bank team uses it to call the most promising customers first instead of dialling at random.",
  "BankPulse has two layers. The first is the machine learning notebook (Parts 1 to 5), which is the graded CS-13410 course project. The second is the web application, built on top of the notebook as extra scope. The application only loads and serves the models that the notebook produced; it never retrains anything.",
  "For every customer BankPulse returns four things: a probability of subscribing, a priority tier (High, Medium or Low), the reasons behind the score as a SHAP explanation, and the business impact of calling the top of the list first compared with random calling.",
  "The live web application is at https://bankpulse-app.vercel.app and the prediction API health check is at https://bankpulse-ml-project.vercel.app/api/health. The source code is on GitHub at https://github.com/bahawal-khan/bankpulse-ml-project.",
 ]),
 ("2. The business problem", [
  "Banks phone thousands of customers to sell term deposits, and only about 1 in 9 customers says yes. In the dataset used by BankPulse, 11.7 percent of customers subscribed and 88.3 percent did not.",
  "Because most calls fail, the value of a model is in ranking. If the customers with the highest predicted probability are called first, a team reaches many more subscribers with the same number of calls than by calling in random order. BankPulse shows this as a gain figure on the results page.",
  "A term deposit is a savings product where the customer locks money with the bank for a fixed period in return for a fixed interest rate. The prediction target in BankPulse is whether the customer subscribed to such a deposit (yes or no).",
 ]),
 ("3. Using the application", [
  "To use BankPulse, open the public site, create an account or log in, then go to the Predict page. There you either fill in a form for one customer or upload a CSV file with many customers. The app scores every customer and shows the results.",
  "The signed-in app has four pages. Dashboard shows activity over time, priority tiers and segment charts. Predict is where you score one customer or upload a CSV. History lists every earlier run, saved privately to your own account. Model explains the models, their test metrics, the neural network comparison and the fairness check.",
  "Results can be exported. After scoring a CSV you can download the ranked list as CSV, and a report as PDF or Word. The reports include charts and a written plain-English summary. The reports are generated in the browser.",
  "BankPulse has a dark mode and a light mode, and it is responsive: it works on screens from a 320 pixel phone up to a wide desktop.",
  "The public landing page (visible before login) contains the story of the project, a live demo card, the steps of the flow, and an FAQ. Making predictions requires an account.",
 ]),
 ("4. Accounts and sign-in", [
  "You can sign up with your name, email address and a password. The password must be at least 8 characters and at most 72 characters. After sign-up, a one-time code is emailed to you and you must enter it to confirm the email address.",
  "The confirmation code is 6 digits. Enter it on the code step of the login page. If the code does not arrive, check the spam folder, wait one to two minutes, and use the resend option. The email service limits how many emails can be sent per hour, so repeated retries in a short time can delay the email.",
  "You can also log in without a password. On the login page choose the option to email you a sign-in code, enter your email address, then type the code that arrives. You can switch back to password login with the link on the same page.",
  "For privacy, the app shows the same message whether or not an email address already has an account, so nobody can use the login page to find out who is registered.",
  "Authentication is handled by Supabase Auth. BankPulse itself does not store your password. Each user's data (profile, batches, predictions, reports) is private to that user through row-level security in the database.",
 ]),
 ("5. The CSV file format", [
  "The CSV you upload must contain these 15 columns: age, job, marital, education, default, balance, housing, loan, contact, day, month, campaign, pdays, previous and poutcome. A customer_id column is optional and is carried through to the results so you can match rows to your own records.",
  "The CSV limits are 5,000 rows and 4 MB per file. Comma, semicolon and tab separators are accepted. The file must be UTF-8 text. A sample CSV is available to download inside the Predict page, and it is the easiest way to see the correct format.",
  "Allowed values: job is one of admin., blue-collar, entrepreneur, housemaid, management, retired, self-employed, services, student, technician, unemployed or unknown. marital is divorced, married or single. education is primary, secondary, tertiary or unknown. default, housing and loan are yes or no. contact is cellular, telephone or unknown. month is a three-letter month such as jan or may. poutcome is failure, other, success or unknown.",
  "Allowed number ranges: age 18 to 100, balance from -20000 to 1,000,000 euros, day 1 to 31, campaign 1 to 100, pdays from -1 to 1000 where -1 means the customer was never contacted before, and previous 0 to 300.",
  "If some rows are invalid, BankPulse reports which rows and why, and it still scores the valid rows. The browser also checks the columns before upload, so most format mistakes are shown immediately.",
  "The call duration column is not part of the CSV. BankPulse deliberately does not use it, because the length of a call is only known after the call.",
 ]),
 ("6. Understanding the results", [
  "The probability is the model's estimate, between 0 and 1, that the customer subscribes. The overall base rate in the data is about 11.7 percent, so a customer with a probability far above that is a much better lead than average.",
  "The priority tier turns the probability into an action. High means the probability is at or above the model's tuned decision threshold, which is about 0.6 for the XGBoost model and was chosen in the notebook from out-of-fold training predictions, not from the test set. Medium means 0.20 up to that threshold. Low means below 0.20.",
  "The reasons for each score are a SHAP explanation. It lists the facts about the customer, such as the contact month, the contact channel or the outcome of the previous campaign, and shows whether each fact pushed the probability up or down. This makes each score explainable instead of a black box.",
  "Each customer also gets a segment. The segments come from K-Means clustering and group similar customers. Each segment has its own share of customers and its own subscription rate compared with the overall rate (the lift).",
  "The business impact view compares calling customers in BankPulse's ranked order with calling at random, and shows how many subscribers are reached by calling only the top part of the list.",
  "Every run is saved to the History page of your own account, where you can open it again and export it. Other users cannot see your history.",
 ]),
 ("7. The dataset", [
  "BankPulse uses the UCI Bank Marketing dataset (bank-full.csv). It is public, anonymised and free for academic use. It contains the results of phone marketing campaigns of a Portuguese bank, collected between 2008 and 2010.",
  "The dataset has 45,211 rows and 16 input features (7 numeric and 9 categorical) plus the target y, which says whether the customer subscribed. The class balance is 88.3 percent no and 11.7 percent yes.",
  "The data has no truly missing values. The word unknown appears in some categorical columns and is kept as a legitimate category instead of being dropped. There are 0 duplicate rows, and outliers were kept because they are genuine customers, not errors.",
  "For modelling, the data is split once into a stratified 80 percent training set (36,168 rows) and 20 percent test set (9,043 rows). The same split and the same 5-fold cross-validation are used in every part of the notebook so all model scores are comparable.",
 ]),
 ("8. Data leakage and the duration column", [
  "The duration column, the length of the last call in seconds, is excluded from the deployable model. It is only known after the call has ended, so using it to predict before the call would leak the future into the prediction.",
  "The notebook measures the leak: with duration the decision tree reaches a ROC-AUC of about 0.875, and without it about 0.755. The model looks brilliant in testing with duration but would be useless in real use, which is why BankPulse leaves it out.",
  "All preprocessing (scaling, one-hot encoding, imputation) is fitted on the training split only, inside a scikit-learn pipeline, so no information from the test set leaks into training.",
 ]),
 ("9. The models: Parts 1 to 3", [
  "Part 1 of the notebook is data preparation: framing the problem as binary classification, exploring the data with five visualisations, and building a leakage-free preprocessing pipeline.",
  "Part 2 compares Gaussian Naive Bayes with a Decision Tree using stratified 5-fold cross-validation. A dummy classifier that always says no scores 88.3 percent accuracy but an F1 of 0, which is why accuracy is not used as the main metric and F1 and ROC-AUC are used instead. The tuned tree reached a cross-validated ROC-AUC of 0.755 against 0.740 for Naive Bayes, and 0.764 against 0.751 on the held-out test set.",
  "An unpruned decision tree overfits: its training AUC is 1.00 but its validation AUC is only 0.62. Limiting the depth, found with a validation-curve sweep, fixes this. The notebook also computes Gini impurity and information gain by hand on a 20-customer sample and checks them against scikit-learn.",
  "Part 3 trains ensembles and regularised models: Random Forest, AdaBoost, XGBoost, and Ridge, Lasso and Elastic Net logistic regression. They are tuned with GridSearchCV and RandomizedSearchCV on the training split only, and the test set is scored once.",
  "The best model is XGBoost with a test ROC-AUC of about 0.81 (0.809). Random Forest reaches 0.799, AdaBoost 0.794, the three linear models about 0.773, and the Part 2 decision tree 0.764. XGBoost is the model that serves predictions in the app.",
  "Because only 11.7 percent of customers subscribe, the decision threshold is tuned instead of using 0.5. The threshold is chosen from out-of-fold training predictions so that no test labels are used. The notebook also demonstrates how L1 regularisation produces sparse models and L2 shrinks weights.",
  "ROC-AUC measures how well a model ranks customers: it is the probability that a random subscriber gets a higher score than a random non-subscriber. A ROC-AUC of 0.81 means about 81 percent of such pairs are ranked correctly. F1 is the balance of precision and recall for the positive class.",
 ]),
 ("10. Neural network and clustering (Part 4)", [
  "Part 4 trains a multilayer perceptron (MLP) in Keras with the architecture 50 inputs, a dense layer of 64 units, a dense layer of 32 units and one sigmoid output. It uses ReLU activations, dropout of 0.3, L2 weight decay, early stopping on validation AUC and balanced class weights.",
  "The notebook trains the same network without any regularisation to prove the regularisation is needed: the unregularised network overfits, while the regularised one keeps its training and validation scores close together.",
  "The MLP reaches a test ROC-AUC of about 0.795, compared with about 0.808 for XGBoost. A paired bootstrap confidence interval for the difference stays above zero, so XGBoost remains the best model. On a tabular dataset of this size with mostly categorical inputs, tree ensembles normally beat a feed-forward neural network.",
  "PCA (principal component analysis) shows that 17 components are needed to keep 90 percent of the variance, because one-hot encoded categories each add their own direction. PCA is unsupervised and does not see the target, so it cannot cleanly separate subscribers from non-subscribers.",
  "K-Means clustering finds k = 4 customer segments, chosen with the elbow method and the silhouette score. The clustering never uses the target, yet the segments differ in their subscription rate. One segment, about 15 percent of customers, subscribes at about 1.7 times the average rate. The segments hold up on unseen test customers.",
  "The segments are a prioritisation aid, not sharply separated customer types: the silhouette score is modest, so the groups overlap.",
 ]),
 ("11. Interpretability with SHAP", [
  "SHAP (SHapley Additive exPlanations) assigns each feature a contribution to each prediction, based on Shapley values from game theory. For tree models such as XGBoost the exact TreeSHAP algorithm is used, so explanations are fast and exact.",
  "SHAP answers two questions. Globally, which features matter most across all customers. Locally, why one particular customer got their score. The BankPulse results page shows the top local reasons for every customer.",
  "The strongest drivers of the model's predictions include the month of contact, the contact channel, the outcome of the previous campaign, the customer's balance, whether they have a housing loan, and age. Month and day describe when the bank called, not a customer trait, so they partly reflect the bank's own campaign timing.",
 ]),
 ("12. Fairness and responsible use", [
  "Age and marital status are inputs of the model and are sensitive attributes. The notebook runs a fairness audit on the test set, comparing groups by base rate, selection rate, true positive rate and false positive rate.",
  "The audit found that the model over-targets the oldest customers (the 60 plus age group): it selects them at a rate well above their true subscription rate, which wastes calls. The recall and selection rate differ across age bands and, less strongly, across marital status groups.",
  "Removing age and marital status from the model and retraining reduces accuracy only slightly but does not remove the gaps, because other features such as job, balance and housing loan act as proxies for the same information. Deleting sensitive columns is therefore not a complete fix.",
  "BankPulse is meant only to rank outreach and never to refuse anyone a service. A human should review the call list, group-wise recall and selection rates should be checked on every new campaign, and the model should be retrained on recent data. Age and marital status should be treated as sensitive attributes.",
  "Other risks: the data is from one Portuguese bank in 2008 to 2010, customers who were never called do not appear in it, past calling habits are baked into the labels, and economic conditions change so the model can drift and must be monitored.",
 ]),
 ("13. Architecture and technology", [
  "BankPulse has three deployed parts. The Next.js frontend (React, TypeScript, Tailwind CSS, Recharts, Framer Motion) is hosted on Vercel. The FastAPI backend (Python, Pydantic) serves the trained models and is also hosted on Vercel. Supabase provides authentication and the PostgreSQL database with row-level security.",
  "When a signed-in user predicts, the browser sends the customer data and the user's Supabase token to the FastAPI backend. The backend verifies the token with Supabase, scores the customers with the saved XGBoost model and K-Means segmenter, and returns probabilities, tiers, SHAP reasons and segments. Results are saved to the user's own history in Supabase.",
  "The machine learning stack is Python, pandas, NumPy, scikit-learn, XGBoost, SHAP and TensorFlow with Keras. Reports use jsPDF for PDF files and the docx library for Word files, both generated in the browser. Tests use pytest, Vitest and Playwright.",
  "The trained model files (such as the XGBoost pipeline and the K-Means segmenter) are produced by the notebook and loaded by the API. The API documentation is available at the /api/docs path of the backend.",
 ]),
 ("14. Security and privacy", [
  "BankPulse was audited by attacking it, then fixed and covered by tests. API calls for predictions need a valid Supabase login token, and there are per-user rate limits on single and batch predictions.",
  "Inputs are strictly validated. CSV uploads have limits on size, rows, columns and cell length, and error messages never echo the submitted values back. CORS allows only the exact BankPulse frontend origins, with no wildcard.",
  "The browser is protected by a Content-Security-Policy, X-Frame-Options DENY, nosniff and a strict referrer policy, plus HSTS in production. Exports have a CSV formula-injection guard, so a customer id such as =HYPERLINK(...) is exported as harmless plain text.",
  "The database has row-level security on every table, length limits as check constraints, and least-privilege grants, so each user can read only their own rows. Only the publishable Supabase key ever reaches the browser; service-role keys are never in the frontend or in Git.",
  "The npm audit of the frontend reports 0 vulnerabilities.",
  "Customer data you upload is used to compute predictions and is stored only in your own private history. The uploaded data is not used to retrain the model.",
 ]),
 ("15. Testing and quality", [
  "BankPulse has three automated test suites. The backend has 53 pytest tests covering the API contract, validation, authentication, rate limits and CSV attacks. The frontend has 27 Vitest unit tests for formatters, CSV safety, analysis text and the API client.",
  "There are 27 Playwright end-to-end tests that drive a real browser: login, sign-up, predictions, CSV upload, exports, security headers, cross-site-scripting checks and layouts from 320 px to 1440 px wide. The chatbot has its own test suite and a RAG evaluation described in the chatbot section.",
 ]),
 ("16. Team and course", [
  "BankPulse is the semester project of a four-member group of BSCS students: Bahawal Khan, Liaqat Fareed, Ali Farooq and Zeeshan Arif. The course is CS-13410 Introduction to Machine Learning, Fall 2026.",
  "The project has five graded parts. Part 1 is data preparation, Part 2 is Naive Bayes versus Decision Tree, Part 3 is ensembles and tuning, Part 4 is the neural network, clustering, interpretability and fairness, and Part 5 is the final notebook, report and viva. Parts 1 to 4 are complete.",
  "All code in the project is written and understood by the group members. Where external references or AI tools assisted development, the relevant sections are attributed, in line with the course's academic integrity policy.",
 ]),
 ("17. Limitations and honest expectations", [
  "BankPulse is a ranking aid, not a crystal ball. A ROC-AUC of about 0.81 is strong for this problem without the call duration, but it is far from perfect: many predicted High customers will still say no, and some Low customers will say yes.",
  "The model was trained on data from one Portuguese bank between 2008 and 2010. It may not transfer to another bank, country or time without re-checking its performance and retraining.",
  "BankPulse gives no financial advice and does not decide anything about a customer. It does not predict anything about a named individual outside the data you give it, and it does not guarantee any result.",
 ]),
 ("18. Running the project yourself", [
  "The repository contains the notebook at notebooks/BankPulse_ML_Project.ipynb, the backend folder with the FastAPI app, the frontend folder with the Next.js app, a database folder with the schema, and saved models. Clone it from https://github.com/bahawal-khan/bankpulse-ml-project.",
  "To run the API locally, install the backend requirements and start it with uvicorn on port 8000, then open /api/docs. To run the frontend, copy the example environment file, fill in the public Supabase URL, the publishable key and the API URL, run npm install and then npm run dev on port 3000.",
  "To run the notebook, create a virtual environment, install requirements.txt, open the notebook in VS Code, select the virtual environment kernel and use Run All.",
 ]),
 ("19. About this chatbot", [
  "This assistant is the BankPulse help chatbot. It answers questions about the BankPulse project, the app, the data, the models and the results, using only this knowledge base document. It retrieves the most relevant passages and builds its answer from them, and it shows the sources it used.",
  "If the knowledge base does not contain the answer, the chatbot says so instead of guessing. It does not give financial, legal or medical advice, it does not make predictions about individual customers, and it does not discuss topics unrelated to BankPulse.",
  "The chatbot has guardrails. Input guardrails check every message for prompt injection, attempts to reveal hidden instructions, personal data such as emails, phone numbers and card numbers, abusive language and off-topic requests. Output guardrails check each answer to make sure it is supported by the retrieved text, contains no personal data or secrets, and stays short and in scope.",
  "Please do not type personal or confidential information into the chatbot. Messages are not used to train any model, and personal data that is detected in a message is masked before the message is processed.",
 ]),
 ("20. Glossary", [
  "Data leakage means that information the model should not have at prediction time, such as the future or the test set, slips into training, which makes the model look better in testing than it really is.",
  "Overfitting means a model memorises the training data and performs worse on new data. Dropout, L2 weight decay, early stopping, pruning a tree and limiting its depth are ways to reduce overfitting.",
  "Cross-validation splits the training data into folds, trains on some and validates on the rest, repeating so every fold is used for validation once. BankPulse uses stratified 5-fold cross-validation, which keeps the class balance in every fold.",
  "Precision is the share of customers predicted to subscribe who really subscribe. Recall is the share of real subscribers that the model finds. F1 is their harmonic mean. Lift is how many times higher a group's subscription rate is than the overall rate.",
  "A decision threshold is the probability above which a customer is labelled as likely to subscribe. With imbalanced data the best threshold is usually not 0.5, so BankPulse tunes it.",
  "PCA reduces many columns to a few components that keep most of the variance. K-Means groups customers into k clusters by distance. The silhouette score and the elbow method help choose k. SHAP explains a prediction feature by feature.",
 ]),
 ("21. Frequently asked questions", [
  "What file do I upload? Upload a CSV with the 15 customer columns. A customer_id column is optional. The limit is 5,000 rows and 4 MB, and a sample file is available inside the app.",
  "Why is call duration not used? Because you only know how long a call lasted after it happened. Using it would make the model look brilliant in testing and be useless in real life. This is called data leakage, and BankPulse deliberately avoids it.",
  "How accurate is BankPulse? On held-out customers the best model reaches a ROC-AUC of about 0.81. That means it ranks a random subscriber above a random non-subscriber about 81 percent of the time. It is a strong ranking aid, not a crystal ball.",
  "Is my data safe? Your results are stored in your own account and protected by row-level security, so other users cannot read them. You confirm your email with a one-time code.",
  "Can I use BankPulse to refuse customers? No. Use the score only to prioritise outreach. Age and marital status are sensitive attributes, and the fairness section of the Model page explains the limits.",
 ]),
]
