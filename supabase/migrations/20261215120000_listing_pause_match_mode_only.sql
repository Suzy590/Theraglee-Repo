-- =============================================================================
-- "I'm full" turns off Theraglee Match Mode only; the listing and the bill stay.
-- -----------------------------------------------------------------------------
-- 20261214120000_listing_pause.sql made a paused listing leave the directory
-- and (through the listing-pause function) paused Stripe collection. The owner
-- decided otherwise on 2026-12-15: a therapist who is full keeps paying for
-- their membership, because the clinician library and the rest of the
-- dashboard are still theirs, and their listing stays in the directory. What
-- the switch does from here on:
--
--   therapist_profiles.paused_at   as before: set while "I'm full" is on,
--                                  written only by the listing-pause function
--                                  (which no longer touches Stripe) or an
--                                  admin; the therapist_guard trigger still
--                                  freezes it for the browser.
--
--   published                      back to the two facts of 20261007120000:
--                                  license verified and membership active.
--                                  paused_at plays no part, so a paused
--                                  listing stays in the directory, keeps its
--                                  contact form, session checkout and phone
--                                  number, and a founding therapist's listing
--                                  counts as live.
--
--   therapist_directory            gains `not_accepting` (paused_at is not
--                                  null), so the directory card and the public
--                                  profile show "Full · not accepting new
--                                  clients" while the switch is on.
--
--   Theraglee Match Mode           is off for a paused listing: member_discovery
--                                  shows them only the members they have
--                                  already written to (so conversations stay
--                                  open), note_match_sightings therefore
--                                  records nothing new, the outreach policy
--                                  refuses new outreach but allows writing
--                                  back, and founding_first_matches() skips
--                                  them, so a founding therapist's first match
--                                  (and first charge) cannot arrive while they
--                                  are full.
-- =============================================================================

-- 1. The live rule: verified and paid, nothing else -----------------------------

drop function if exists public.listing_can_go_live(uuid, public.verification_status, timestamptz);

create or replace function public.listing_can_go_live(
  p_user_id uuid, p_verification public.verification_status)
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select p_verification = 'verified'::public.verification_status
     and coalesce((select public.sub_active(p.subscription_status)
                     from public.profiles p where p.id = p_user_id), false);
$$;
revoke all on function public.listing_can_go_live(uuid, public.verification_status)
  from public, anon, authenticated;

create or replace function public.set_listing_live()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  new.published := public.listing_can_go_live(new.user_id, new.verification);
  return new;
end $$;

create or replace function public.sync_listing_live_for_user(p_user_id uuid)
returns void
language sql security definer set search_path to 'public'
as $$
  update public.therapist_profiles t
     set published = public.listing_can_go_live(t.user_id, t.verification)
   where t.user_id = p_user_id
     and t.published is distinct from
         public.listing_can_go_live(t.user_id, t.verification);
$$;
revoke all on function public.sync_listing_live_for_user(uuid) from public, anon, authenticated;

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
         -- live the moment it is verified, as long as the membership is active
         published = public.listing_can_go_live(t.user_id, v_verification)
   where id = p_therapist_id;

  return jsonb_build_object('verification_id', v_id, 'status', p_status,
    'live', public.listing_can_go_live(t.user_id, v_verification));
end $$;

-- A listing paused under the old rule comes back into the directory now.
update public.therapist_profiles t
   set published = public.listing_can_go_live(t.user_id, t.verification)
 where t.published is distinct from
       public.listing_can_go_live(t.user_id, t.verification);

comment on column public.therapist_profiles.paused_at is
  'Set while the therapist has flipped "I''m full": Theraglee Match Mode is off for them and the directory shows "not accepting new clients". The listing and the bill continue. Written only by the listing-pause function or an admin.';

-- 2. The directory says who is full ---------------------------------------------
-- The latest copy is 20261208180000_psychiatrists.sql; the new column is last.

create or replace view public.therapist_directory as
  select id,
    slug,
    first_name,
    last_name,
    credentials,
    gender,
    bio,
    photo_url,
    practice_photos,
    license_states,
    insurances,
    delivery,
    locations,
    website,
    fees,
    education,
    specialties,
    top_specialties,
    age_ranges,
    participants,
    treatment_modalities,
    languages,
    verified_at,
    created_at,
    proxy_phone as tracking_phone,
    contact_email is not null as accepts_messages,
    (accepts_payments and charges_enabled and session_fee_cents is not null) as accepts_payments,
    case when accepts_payments and charges_enabled then session_fee_cents end as session_fee_cents,
    identity_status = 'verified' as identity_verified,
    payment_methods,
    education_school,
    education_degree,
    education_year,
    age_range_1,
    age_range_2,
    genders_seen,
    exists (
      select 1 from public.profiles p
       where p.id = t.user_id and p.founding_member
    ) as founding_member,
    provider_type,
    paused_at is not null as not_accepting
  from public.therapist_profiles t
  where published and verification = 'verified';

-- 3. Match Mode is off for a paused listing --------------------------------------
-- Same view as 20261208180000_psychiatrists.sql, plus the last condition: a
-- paused therapist sees only the members they have already written to.

create or replace view public.member_discovery
with (security_invoker = off) as
select
  p.id,
  p.match_age_range as age_range,
  p.match_delivery  as delivery,
  coalesce(nullif(p.match_topics, '{}'), p.issues) as issues,
  case when p.zip ~ '^[0-9]{5}' then left(p.zip, 3) || 'xx' end as area,
  p.created_at,
  exists (
    select 1
    from public.therapist_outreach o
    join public.therapist_profiles t on t.id = o.therapist_id
    where o.member_id = p.id and t.user_id = auth.uid()
  ) as already_contacted,
  exists (
    select 1
    from public.outreach_replies r
    join public.therapist_profiles t on t.id = r.therapist_id
    where r.member_id = p.id and t.user_id = auth.uid()
  ) as has_replied,
  p.match_pseudonym   as pseudonym,
  p.match_insurance   as insurance,
  p.match_gender      as gender,
  p.match_session_for as session_for,
  coalesce(p.match_provider, 'therapist') as provider
from public.profiles p
where p.visible_to_therapists
  and p.role = 'member'
  and (public.is_active_therapist() or public.is_admin())
  and not exists (
    select 1
    from public.member_blocks b
    join public.therapist_profiles t on t.id = b.therapist_id
    where b.member_id = p.id and t.user_id = auth.uid()
  )
  and (
    public.match_fits(p.id, (select t.id from public.therapist_profiles t
                              where t.user_id = auth.uid() limit 1))
    or exists (
      select 1
      from public.therapist_outreach o
      join public.therapist_profiles t on t.id = o.therapist_id
      where o.member_id = p.id and t.user_id = auth.uid()
    )
  )
  -- "I'm full": nobody new while the listing is paused.
  and (
    not exists (
      select 1 from public.therapist_profiles t
      where t.user_id = auth.uid() and t.paused_at is not null
    )
    or exists (
      select 1
      from public.therapist_outreach o
      join public.therapist_profiles t on t.id = o.therapist_id
      where o.member_id = p.id and t.user_id = auth.uid()
    )
  );

revoke all on public.member_discovery from anon;
grant select on public.member_discovery to authenticated;

-- New outreach needs a live, unpaused listing; writing back needs only a live one.
drop policy if exists "therapist sends outreach" on public.therapist_outreach;
create policy "therapist sends outreach" on public.therapist_outreach
  for insert to authenticated
  with check (
    exists (
      select 1 from public.therapist_profiles t
      where t.id = therapist_outreach.therapist_id
        and t.user_id = auth.uid()
        and t.published
        and t.verification = 'verified'
        and (t.paused_at is null
             or public.member_replied_to(therapist_outreach.therapist_id,
                                         therapist_outreach.member_id))
    )
    and not public.member_blocked(therapist_id, member_id)
    and (public.member_opted_in(member_id)
         or public.member_replied_to(therapist_id, member_id))
  );

-- 4. No first match, and so no first charge, while a founding therapist is full --
-- Same as 20261125090000_founding_match_definition_and_notice.sql, plus one line.

create or replace function public.founding_first_matches()
returns table (
  user_id       uuid,
  therapist_id  uuid,
  first_name    text,
  contact_email text,
  email         text
)
language sql
stable security definer
set search_path to 'public'
as $$
  select p.id, t.id, t.first_name, t.contact_email, p.email
    from public.profiles p
    join public.therapist_profiles t on t.user_id = p.id
   where p.role = 'therapist'
     and p.founding_member
     and p.first_match_at is null
     and p.subscription_status = 'trialing'
     and t.published
     and t.paused_at is null
     and t.verification = 'verified'
     and (
       exists (
         select 1
           from public.match_sightings s
           join public.profiles m on m.id = s.member_id
          where s.therapist_id = t.id
            and m.role = 'member'
            and public.match_profile_complete(m.id)
       )
       or exists (
         select 1
           from public.profiles m
          where m.visible_to_therapists
            and m.role = 'member'
            and public.match_profile_complete(m.id)
            and not exists (
              select 1 from public.member_blocks b
               where b.member_id = m.id and b.therapist_id = t.id)
            and public.match_fits(m.id, t.id)
       )
     )
$$;
