# BankPulse Database (Supabase)

Supabase gives us the PostgreSQL database **and** the login system (email + one-time code), so the Vercel backend stays stateless.

```
Browser (Next.js on Vercel)
   |-- login / sign-up ------------------> Supabase Auth
   |-- score customers ------------------> FastAPI on Vercel   (no database access)
   '-- save + read results (own session)-> Supabase Postgres    (Row Level Security)
```

## Tables
| Table | One row per | Main columns |
|---|---|---|
| `profiles` | user (made automatically at sign-up) | full_name, company_name |
| `prediction_batches` | run: one customer or one uploaded CSV | title, source (`single`/`csv`), file_name, counts, avg_probability, tier counts |
| `predictions` | scored customer | batch_id, customer_ref, `input` (jsonb), probability, prediction, tier, segment_id, `reasons` (jsonb) |
| `reports` | generated PDF / Word report | batch_id, title, format |

Views for the dashboard (each user only sees their own numbers): `dashboard_summary`, `daily_predictions` (last 30 days), `segment_breakdown`.

## Security
- Row Level Security is on for every table: a user can only read, add, change or delete rows where `user_id = auth.uid()`.
- A prediction can only be added to a batch that belongs to the same user.
- Not signed in (`anon`) = no access at all.
- The views use `security_invoker`, so the same rules apply to them.
- Deleting a user (or a batch) deletes everything that belongs to it.
- The frontend only ever uses the **publishable (anon) key**. Never put the `service_role` key in the frontend or in Git.

The schema was tested on PostgreSQL 16 with two users: each sees only their own rows, cross-user inserts / updates / deletes are blocked, bad values (probability 1.5, unknown tier...) are rejected, and the script can be run twice without errors.

## Set-up steps (once)
1. https://supabase.com -> **New project** (name `bankpulse`, pick the region closest to you, set a database password and save it somewhere safe).
2. Wait until the project is ready, then open **SQL Editor -> New query**, paste the whole of `database/schema.sql`, press **Run**. It must finish with "Success".
3. **Authentication -> Sign In / Providers -> Email**: keep Email enabled and "Confirm email" on.
4. **Authentication -> Email Templates**: in the "Confirm signup" and "Magic Link" templates, put `{{ .Token }}` in the body so the email contains the 6-digit code.
5. **Authentication -> URL Configuration**: set Site URL to the Vercel frontend URL (later) and add `http://localhost:3000` as a redirect URL.
6. **Project Settings -> API**: copy the **Project URL** and the **anon / publishable key**. They go into the frontend as:
   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   NEXT_PUBLIC_API_URL=https://bankpulse-ml-project.vercel.app
   ```
7. Check: **Table Editor** should list `profiles`, `prediction_batches`, `predictions`, `reports`.

## Limits to remember
- Free plan: the project **pauses after about a week without activity**. Open the dashboard and press Restore before a demo.
- Free plan emails are rate-limited (a few per hour). For the live demo, sign up and log in once beforehand, and keep a second account ready.
