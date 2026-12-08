-- The admin license queue's feed, under version control.
--
-- admin_pending_therapists() has fed the queue on site/admin.html since the
-- queue was built, but no migration in the repo carried it. It is the whole
-- therapist_profiles row (select *), pending licenses first, so every column
-- added to the table is in the feed the moment it exists: provider_type
-- (20261208180000_psychiatrists.sql) included, which is what puts the
-- "Psychiatrist" pill on a queue card. Re-running is harmless: the body is
-- the one the database already holds.

create or replace function public.admin_pending_therapists()
returns setof public.therapist_profiles
language sql
stable security definer
set search_path to 'public'
as $$
  select * from public.therapist_profiles
  where public.is_admin()
  order by (verification = 'pending') desc, created_at desc;
$$;

comment on function public.admin_pending_therapists() is
  'The admin license queue (site/admin.html): every therapist_profiles row, pending first, for an administrator only. Every column, provider_type included.';

grant execute on function public.admin_pending_therapists() to authenticated;
