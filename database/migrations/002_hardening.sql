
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
