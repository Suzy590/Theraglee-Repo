-- =============================================================================
-- Every member account is free, and has everything
-- -----------------------------------------------------------------------------
-- Theraglee no longer sells Basic or Premium memberships to members. A
-- registered member account (the member door: signup.html, no card) now
-- opens every piece of member content, whatever min_level a row carries.
--
-- Access is decided by the database, not the browser, so the one change
-- that matters is here: level_for() gives every registered account that is
-- not a therapist the top level, 3. Every RLS policy and content gate that
-- reads user_level() (= level_for(auth.uid())) follows on its own, and so do
-- the daily digest and the dashboard, which read the same function.
--
--   visitor (no account)      0   browses the open pages and tools
--   member or administrator   3   everything
--   therapist                 1   the practice side; member tools stay off,
--                                 as before (a therapist is a separate
--                                 membership, see docs/site.md)
--
-- Nothing else moves:
--   - min_level stays on every content row (articles are checked at 0 by
--     articles_free; quizzes, worksheets and trivia at 2; mandalas, goals
--     and playlists at 3). It still says who needs an account, and it keeps
--     the explore page's "no account needed" / "free account" filter honest.
--   - profiles.tier and the Stripe columns stay, written only by the
--     service role, so a member who bought a plan before today keeps a true
--     record of it until it is canceled; level_for() simply no longer reads
--     them for members.
--   - Therapists are untouched: their level, their membership and their
--     billing are exactly what they were.
--
-- The stripe-checkout Edge Function refuses the member plans from the same
-- day (supabase/functions/_shared/billing.ts, forSale()), so nobody can
-- buy what is already included.
-- =============================================================================

create or replace function public.level_for(p_user uuid)
returns smallint
language sql stable security definer
set search_path = public
as $$
  select case
    when p_user is null then 0::smallint
    else coalesce((
      select case
        when p.role = 'therapist' then 1::smallint
        else 3::smallint
      end
      from public.profiles p where p.id = p_user
    ), 3::smallint)
  end
$$;

comment on function public.level_for(uuid) is
  'A member''s access level: 0 for a visitor, 1 for a therapist account, 3 for every member or administrator. '
  'Member accounts are free and carry everything since 2026-12-19; profiles.tier is no longer read.';

revoke execute on function public.level_for(uuid) from public, anon, authenticated;
grant  execute on function public.level_for(uuid) to service_role;

-- user_level() is unchanged (select public.level_for(auth.uid())); it is
-- repeated here only so this file reads whole.
create or replace function public.user_level()
returns smallint
language sql stable security definer
set search_path = public
as $$
  select public.level_for(auth.uid())
$$;

-- The one gate whose words named the old plans. It still turns away a run
-- longer than a week from an account below level 2 (a therapist account on
-- the member pages); every member is above it now.
create or replace function public.guard_challenge_length()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if new.total_days > 7 and public.user_level() < 2 then
    raise exception 'Challenges longer than 7 days need a member account'
      using errcode = '42501';
  end if;
  return new;
end $$;
