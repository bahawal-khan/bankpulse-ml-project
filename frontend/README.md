# BankPulse frontend

Next.js 16 (App Router) + TypeScript + Tailwind + Recharts + Framer Motion. Deployed on Vercel.

| Part | Where |
|---|---|
| Public landing page | `app/page.tsx`, `components/landing.tsx` |
| Login / sign-up (email one-time code) | `app/login/page.tsx` (Supabase Auth) |
| Dashboard, Predict, History, Model | `app/(dashboard)/*` |
| Charts, explainability, CSV results | `components/charts.tsx`, `ExplainPanel.tsx`, `BatchResults.tsx` |
| API client (FastAPI on Vercel) | `lib/api.ts` |
| Database access (Supabase, RLS) | `lib/store.ts`, `lib/supabase.ts` |
| PDF / Word reports | `lib/report.ts` |

## Run locally
```
cd frontend
copy .env.example .env.local      (then fill in the two Supabase values)
npm install
npm run dev                        -> http://localhost:3000
```
`NEXT_PUBLIC_API_URL` defaults to `http://localhost:8000` (run the backend with uvicorn) or point it at the deployed backend.

## Environment variables
| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the anon / publishable key (never the service_role key) |
| `NEXT_PUBLIC_API_URL` | URL of the backend Vercel project |

## Deploy on Vercel
New Project -> import this repo -> **Root Directory: `frontend`** -> add the 3 variables -> Deploy.
After the first deploy add the Vercel URL in Supabase: Authentication -> URL Configuration -> Site URL.
