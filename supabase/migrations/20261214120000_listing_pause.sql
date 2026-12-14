-- =============================================================================
-- "I'm full": a therapist pauses their listing, and their bill pauses with it.
-- -----------------------------------------------------------------------------
-- A therapist whose caseload is full flips one switch on the practice
-- dashboard (Membership tab). From that moment:
--
--   therapist_profiles.paused_at   when the listing was paused; null while it
--                                  is taking new clients. Only the
--                                  `listing-pause` Edge Function (service role)
--                                  or an administrator may change it, so the
--                                  listing and the Stripe bill always move
--                                  together: the function pauses the Stripe
--                                  subscription's collection (every invoice
--                                  voided, the price and the founding rate
--                                  kept) and then writes this column. The
--                                  therapist_guard trigger freezes it for
--                                  everyone else.
--
--   published                      derived as before (license verified and
--                                  membership active), now also requiring
--                                  paused_at to be null. So a paused listing
--                                  leaves the directory, Theraglee Match Mode
--                                  (member_discovery sightings, the outreach
--                                  policy), the contact form and the session
--                                  checkout at once, and a founding therapist
--                                  still in their free period cannot get a
--                                  first match (founding_first_matches reads
--                                  `published`), so their billing does not
--                                  start while they are paused.
--
--   conversations                  stay open. The "therapist sends outreach"
--                                  policy lets a paused listing write back to
--                                  a member who already replied; it still
--                                  refuses new outreach. Replies arrive as
--                                  before, and the Theraglee phone number
--                                  keeps forwarding (nothing here touches it).
--
-- Flipping the switch back clears paused_at; published is re-derived by the
-- therapist_listing_live trigger and the listing is back the same moment.
-- =============================================================================

-- 1. The column ---------------------------------------------------------------

alter table public.therapist_profiles
  add column if not exists paused_at timestamptz;

comment on column public.therapist_profiles.paused_at is
  'Set while the therapist has flipped "I''m full": the listing is down and Stripe collection is paused. Written only by the listing-pause function or an admin.';

-- 2. The rule: a listing is live while verified, paid for, and not paused ------

drop function if exists public.listing_can_go_live(uuid, public.verification_status);

create or replace function public.listing_can_go_live(
  p_user_id uuid, p_verification public.verification_status, p_paused_at timestamptz)
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select p_paused_at is null
     and p_verification = 'verified'::public.verification_status
     and coalesce((select public.sub_active(p.subscription_status)
                     from public.profiles p where p.id = p_user_id), false);
$$;
revoke all on function public.listing_can_go_live(uuid, public.verification_status, timestamptz)
  from public, anon, authenticated;

-- 2a. the profile row itself changes (verification, paused_at, ...)
create or replace function public.set_listing_live()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  new.published := public.listing_can_go_live(new.user_id, new.verification, new.paused_at);
  return new;
end $$;

-- 2b. the membership changes
create or replace function public.sync_listing_live_for_user(p_user_id uuid)
returns void
language sql security definer set search_path to 'public'
as $$
  update public.therapist_profiles t
     set published = public.listing_can_go_live(t.user_id, t.verification, t.paused_at)
   where t.user_id = p_user_id
     and t.published is distinct from
         public.listing_can_go_live(t.user_id, t.verification, t.paused_at);
$$;
revoke all on function public.sync_listing_live_for_user(uuid) from public, anon, authenticated;

-- 2c. a license check is recorded (same as 20261007120000, plus paused_at)
create or replace function public.record_license_check(
  p_therapist_id uuid, p_status text, p_method text default 'manual',
  p_licensee_name text default null, p_license_status text default null,
  p_expires_on date default null, p_disciplinary boolean default null,
  p_board_name text default null, p_source_url text default null,
  p_notes text default null, p_raw jsonb default null)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare t record; v_id uuid; v_verification public.verification_status;
begin
  if not (public.is_admin() or auth.role() = 'service_role') then
    raise exception 'admin only' using errcode = '42501';
  end if;

  select * into t from public.therapist_profiles where id = p_therapist_id;
  if t is null then raise exception 'listing not found'; end if;

  insert into public.license_verifications (
    therapist_id, license_number, license_state, license_type, method, status,
    licensee_name, license_status, expires_on, disciplinary, board_name,
    source_url, reviewer_id, notes, raw)
  values (
    p_therapist_id, t.license_number, coalesce(t.license_states[1], '--'), t.license_type,
    p_method, p_status, p_licensee_name, p_license_status, p_expires_on,
    p_disciplinary, p_board_name, p_source_url, auth.uid(), p_notes, p_raw)
  returning id into v_id;

  v_verification := case
    when p_status = 'verified' then 'verified'::public.verification_status
    when p_status in ('rejected','expired') then 'rejected'::public.verification_status
    else 'pending'::public.verification_status end;

  update public.therapist_profiles
     set verification = v_verification,
         verified_at = case when p_status = 'verified' then now() else null end,
         license_expires_on = coalesce(p_expires_on, license_expires_on),
         -- re-check a year out, or a month before the license lapses
         next_license_check = least(
           coalesce(p_expires_on, current_date + interval '1 year')::date - 30,
           (current_date + interval '1 year')::date),
         -- live the moment it is verified, as long as the membership is
         -- active and the therapist has not paused the listing
         published = public.listing_can_go_live(t.user_id, v_verification, t.paused_at)
   where id = p_therapist_id;

  return jsonb_build_object('verification_id', v_id, 'status', p_status,
    'live', public.listing_can_go_live(t.user_id, v_verification, t.paused_at));
end $$;

-- 3. The guard: paused_at moves only with the Stripe bill ----------------------
-- Same as 20261007120000_drop_identity_check.sql, plus one frozen column.

create or replace function public.guard_therapist_verification()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
declare
  paid boolean;
begin
  if public.is_admin() or auth.role() = 'service_role' then
    return new;
  end if;

  new.verification  := old.verification;
  new.verified_at   := old.verified_at;
  new.proxy_phone   := old.proxy_phone;
  new.proxy_email   := old.proxy_email;
  new.proxy_phone_provider    := old.proxy_phone_provider;
  new.proxy_phone_sid         := old.proxy_phone_sid;
  new.proxy_phone_assigned_at := old.proxy_phone_assigned_at;

  -- Stripe-managed: only the webhook and the Stripe functions may change these.
  new.identity_status       := old.identity_status;
  new.identity_session_id   := old.identity_session_id;
  new.identity_verified_at  := old.identity_verified_at;
  new.identity_last_error   := old.identity_last_error;
  new.stripe_account_id     := old.stripe_account_id;
  new.stripe_account_status := old.stripe_account_status;
  new.charges_enabled       := old.charges_enabled;
  new.payouts_enabled       := old.payouts_enabled;

  -- "I'm full": the listing-pause function flips this together with the
  -- Stripe bill, so the browser may not set it on its own.
  new.paused_at := old.paused_at;

  -- New license details need a new check.
  if new.license_number is distinct from old.license_number
     or new.license_states is distinct from old.license_states
     or new.license_type is distinct from old.license_type then
    new.verification := 'pending';
    new.verified_at  := null;
    new.published    := false;
  end if;

  if new.published then
    select public.sub_active(p.subscription_status) into paid
    from public.profiles p where p.id = new.user_id;
    if new.verification <> 'verified' or not coalesce(paid, false) then
      new.published := false;
    end if;
  end if;
  return new;
end $$;

-- 4. Conversations already under way stay open ---------------------------------
-- Same as 20260918150000_match_mode_pseudonymous.sql, except that a paused
-- listing may still write back to a member who has replied. New outreach
-- still needs a live listing.

drop policy if exists "therapist sends outreach" on public.therapist_outreach;
create policy "therapist sends outreach" on public.therapist_outreach
  for insert to authenticated
  with check (
    exists (
      select 1 from public.therapist_profiles t
      where t.id = therapist_outreach.therapist_id
        and t.user_id = auth.uid()
        and t.verification = 'verified'
        and (t.published
             or (t.paused_at is not null
                 and public.member_replied_to(therapist_outreach.therapist_id,
                                              therapist_outreach.member_id)))
    )
    and not public.member_blocked(therapist_id, member_id)
    and (public.member_opted_in(member_id)
         or public.member_replied_to(therapist_id, member_id))
  );

-- 5. Existing rows: nobody is paused yet, so `published` is unchanged. --------
