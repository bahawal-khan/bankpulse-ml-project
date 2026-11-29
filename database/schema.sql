-- =====================================================================
-- BankPulse database schema for Supabase (PostgreSQL)
-- Run ONCE in Supabase: SQL Editor -> New query -> paste -> Run.
-- Login is handled by Supabase Auth (auth.users); every row below belongs to one user
-- and Row Level Security makes sure a user can only ever see / change their own rows.
-- The FastAPI backend on Vercel stays stateless: it only scores customers.
-- The web app saves the results here using the signed-in user's session.
-- =====================================================================

-- ---------------------------------------------------------------- tables
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  full_name    text,
  company_name text,
  created_at   timestamptz not null default now()
);

-- One row per "run": a single-customer prediction (source = 'single') or an uploaded CSV (source = 'csv').
create table if not exists public.prediction_batches (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title               text not null,
  source              text not null check (source in ('single', 'csv')),
  file_name           text,
  total_rows          integer not null default 0 check (total_rows >= 0),
  valid_rows          integer not null default 0 check (valid_rows >= 0),
  invalid_rows        integer not null default 0 check (invalid_rows >= 0),
  predicted_subscribe integer not null default 0 check (predicted_subscribe >= 0),
  avg_probability     numeric(5, 4) check (avg_probability between 0 and 1),
  tier_high           integer not null default 0 check (tier_high >= 0),
  tier_medium         integer not null default 0 check (tier_medium >= 0),
  tier_low            integer not null default 0 check (tier_low >= 0),
  created_at          timestamptz not null default now()
);

-- One row per scored customer.
create table if not exists public.predictions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  batch_id      uuid not null references public.prediction_batches (id) on delete cascade,
  row_number    integer check (row_number >= 1),
  customer_ref  text,
  input         jsonb not null,                      -- the 15 input fields exactly as sent to the API
  probability   numeric(5, 4) not null check (probability between 0 and 1),
  prediction    text not null check (prediction in ('subscribe', 'not_subscribe')),
  tier          text not null check (tier in ('High', 'Medium', 'Low')),
  segment_id    smallint,
  reasons       jsonb not null default '[]'::jsonb,  -- top SHAP reasons returned by the API
  created_at    timestamptz not null default now()
);

-- History of generated PDF / Word reports (the file itself is created in the browser).
create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  batch_id    uuid references public.prediction_batches (id) on delete cascade,
  title       text not null,
  format      text not null check (format in ('pdf', 'docx')),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------- indexes
create index if not exists idx_batches_user_created     on public.prediction_batches (user_id, created_at desc);
create index if not exists idx_predictions_batch        on public.predictions (batch_id);
create index if not exists idx_predictions_user_created on public.predictions (user_id, created_at desc);
create index if not exists idx_predictions_user_tier    on public.predictions (user_id, tier);
create index if not exists idx_reports_user_created     on public.reports (user_id, created_at desc);

-- ---------------------------------------------------------------- profile is created automatically at sign-up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, company_name)
  values (new.id,
          new.raw_user_meta_data ->> 'full_name',
          new.raw_user_meta_data ->> 'company_name')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- Row Level Security
alter table public.profiles            enable row level security;
alter table public.prediction_batches  enable row level security;
alter table public.predictions         enable row level security;
alter table public.reports             enable row level security;

drop policy if exists "profiles: own row"       on public.profiles;
drop policy if exists "batches: own rows"       on public.prediction_batches;
drop policy if exists "predictions: read own"   on public.predictions;
drop policy if exists "predictions: insert own" on public.predictions;
drop policy if exists "predictions: delete own" on public.predictions;
drop policy if exists "reports: own rows"       on public.reports;

create policy "profiles: own row" on public.profiles
  for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "batches: own rows" on public.prediction_batches
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "predictions: read own" on public.predictions
  for select to authenticated using (user_id = auth.uid());

-- a prediction may only be added to a batch that belongs to the same user
create policy "predictions: insert own" on public.predictions
  for insert to authenticated
  with check (user_id = auth.uid()
              and exists (select 1 from public.prediction_batches b
                          where b.id = batch_id and b.user_id = auth.uid()));

create policy "predictions: delete own" on public.predictions
  for delete to authenticated using (user_id = auth.uid());

create policy "reports: own rows" on public.reports
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid()
              and (batch_id is null or exists (select 1 from public.prediction_batches b
                                               where b.id = batch_id and b.user_id = auth.uid())));

-- ---------------------------------------------------------------- privileges (RLS still applies on top)
revoke all on public.profiles, public.prediction_batches, public.predictions, public.reports from anon;
grant select, insert, update, delete on public.profiles, public.prediction_batches,
                                        public.predictions, public.reports to authenticated;

-- ---------------------------------------------------------------- dashboard views (run with the caller's rights, so RLS applies)
create or replace view public.dashboard_summary
with (security_invoker = true) as
select
  count(*)                                              as total_predictions,
  count(distinct batch_id)                              as total_batches,
  count(*) filter (where prediction = 'subscribe')      as predicted_subscribe,
  round(avg(probability), 4)                            as avg_probability,
  count(*) filter (where tier = 'High')                 as tier_high,
  count(*) filter (where tier = 'Medium')               as tier_medium,
  count(*) filter (where tier = 'Low')                  as tier_low,
  max(created_at)                                       as last_prediction_at
from public.predictions;

create or replace view public.daily_predictions
with (security_invoker = true) as
select
  date_trunc('day', created_at)::date                   as day,
  count(*)                                              as predictions,
  count(*) filter (where prediction = 'subscribe')      as predicted_subscribe,
  round(avg(probability), 4)                            as avg_probability
from public.predictions
where created_at >= now() - interval '30 days'
group by 1
order by 1;

create or replace view public.segment_breakdown
with (security_invoker = true) as
select
  segment_id,
  count(*)                                              as customers,
  count(*) filter (where prediction = 'subscribe')      as predicted_subscribe,
  round(avg(probability), 4)                            as avg_probability
from public.predictions
where segment_id is not null
group by segment_id
order by segment_id;

grant select on public.dashboard_summary, public.daily_predictions, public.segment_breakdown to authenticated;


-- =====================================================================
-- Hardening (security review). Safe to run more than once.
-- =====================================================================

-- 0) A very long name in the sign-up form must never break sign-up: the trigger trims it instead.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, company_name)
  values (new.id,
          left(new.raw_user_meta_data ->> 'full_name', 100),
          left(new.raw_user_meta_data ->> 'company_name', 150))
  on conflict (id) do nothing;
  return new;
end;
$$;

-- 1) Nobody can call the sign-up trigger function directly (only the trigger itself uses it).
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 2) The app never edits a saved prediction, so nobody gets the right to.
revoke update on public.predictions from authenticated;

-- 3) Size limits, so one account cannot fill the free database with junk.
alter table public.profiles drop constraint if exists profiles_len;
alter table public.profiles add constraint profiles_len check (
  char_length(coalesce(full_name, '')) <= 100 and char_length(coalesce(company_name, '')) <= 150);

alter table public.prediction_batches drop constraint if exists batches_len;
alter table public.prediction_batches add constraint batches_len check (
  char_length(title) between 1 and 200 and char_length(coalesce(file_name, '')) <= 255
  and total_rows <= 5000 and valid_rows <= total_rows and invalid_rows <= total_rows
  and predicted_subscribe <= valid_rows and tier_high + tier_medium + tier_low <= valid_rows);

alter table public.predictions drop constraint if exists predictions_len;
alter table public.predictions add constraint predictions_len check (
  char_length(coalesce(customer_ref, '')) <= 100
  and (row_number is null or row_number <= 5000)
  and pg_column_size(input) <= 2000
  and pg_column_size(reasons) <= 3000
  and jsonb_typeof(input) = 'object' and jsonb_typeof(reasons) = 'array');

alter table public.reports drop constraint if exists reports_len;
alter table public.reports add constraint reports_len check (char_length(title) between 1 and 200);
