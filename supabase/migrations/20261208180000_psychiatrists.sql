-- =============================================================================
-- Psychiatrists list on Theraglee, and members say who they want to hear from.
-- -----------------------------------------------------------------------------
-- A psychiatrist is a medical doctor (MD or DO) who can prescribe medication.
-- From here on a listing says which it is, a member switching on Theraglee
-- Match Mode says whether they want a therapist, a psychiatrist or both, and
-- the match honors it:
--
--   therapist_profiles.provider_type   'therapist' (the default) or
--                                      'psychiatrist'. Shown as a pill on the
--                                      public profile and the directory card.
--   profiles.match_provider            'therapist', 'psychiatrist' or 'both',
--                                      asked in the Match Mode window
--                                      (site/assets/match.js). Null, for a
--                                      member who answered before the question
--                                      existed, means therapist, which is what
--                                      they were asked about.
--   match_fits()                       a member fits a listing only if its
--                                      provider_type is one they asked for.
--                                      Everything else (age, gender, topics,
--                                      who it's for, insurance, where) is
--                                      unchanged from 20261008150000.
--   member_discovery                   exposes the answer as `provider`, so
--                                      the practice dashboard card can say it.
--   therapist_directory                exposes provider_type, and
--   search_therapists                  takes p_provider to filter by it.
--   state_boards                       a `medical` row for every state: the
--                                      state medical board, which licenses
--                                      psychiatrists, and in its notes the
--                                      separate osteopathic board where one
--                                      exists. The verify-license function and
--                                      the admin queue send a psychiatrist's
--                                      license there (boardFor() in
--                                      supabase/functions/_shared/license.ts).
--
-- The two psychiatrist entries the therapist license list used to offer,
-- "MD (Psychiatrist)" and "DO (Psychiatrist)", are folded in: a listing that
-- chose one becomes a psychiatrist listing with MD or DO after the name.
-- =============================================================================

-- 1. What kind of listing --------------------------------------------------------

alter table public.therapist_profiles
  add column if not exists provider_type text not null default 'therapist';

alter table public.therapist_profiles
  drop constraint if exists therapist_profiles_provider_type_check;
alter table public.therapist_profiles
  add constraint therapist_profiles_provider_type_check
    check (provider_type in ('therapist', 'psychiatrist'));

comment on column public.therapist_profiles.provider_type is
  'therapist (talk therapy) or psychiatrist (a medical doctor who can prescribe). Shown on the listing and matched against profiles.match_provider.';

update public.therapist_profiles
   set provider_type = 'psychiatrist',
       credentials    = left(license_type, 2)
 where license_type in ('MD (Psychiatrist)', 'DO (Psychiatrist)')
   and provider_type = 'therapist';

-- 2. Who the member wants to hear from ---------------------------------------

alter table public.profiles
  add column if not exists match_provider text;

alter table public.profiles
  drop constraint if exists profiles_match_provider_check;
alter table public.profiles
  add constraint profiles_match_provider_check
    check (match_provider is null
           or match_provider in ('therapist', 'psychiatrist', 'both'));

comment on column public.profiles.match_provider is
  'Shown in Match Mode: whether the member wants a therapist, a psychiatrist or both. Null (answered before the question existed) means therapist.';

grant update (match_provider) on public.profiles to authenticated;

-- Members who switched Match Mode on before the question existed were asked
-- about therapists, so that is their answer.
update public.profiles
   set match_provider = 'therapist'
 where match_provider is null
   and (visible_to_therapists or match_pseudonym is not null);

-- 3. Read the answer back with the rest of the member's own profile ------------
-- Written from the latest copy (20261024120000_mood_reminder.sql) so no
-- match_* column is dropped; see docs/match-mode-consent.md.

create or replace function public.my_access()
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select jsonb_build_object(
    'level', public.user_level(),
    'authenticated', auth.uid() is not null,
    'profile', (
      select to_jsonb(x) from (
        select p.id, p.email, p.full_name, p.role, p.tier, p.subscription_status,
               p.current_period_end, p.cancel_at_period_end, p.visible_to_therapists,
               p.issues, p.zip, p.daily_email, p.daily_email_kinds, p.onboarded,
               p.match_pseudonym, p.match_age_range, p.match_topics, p.match_delivery,
               p.match_insurance, p.match_gender, p.deletion_requested_at,
               p.match_session_for, p.founding_member, p.first_match_at,
               p.mood_reminder, p.match_provider
        from public.profiles p where p.id = auth.uid()
      ) x
    ),
    'therapist', (
      select to_jsonb(t) from public.therapist_profiles t where t.user_id = auth.uid()
    )
  )
$function$;

-- 4. Does this member fit this listing? ----------------------------------------
-- The same six things as 20261008150000_match_mode_matching.sql, plus the kind
-- of listing the member asked for. True with no listing (an administrator).

create or replace function public.match_fits(p_member uuid, p_therapist uuid)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $$
  select p_therapist is null or exists (
    select 1
      from public.profiles p
      join public.therapist_profiles t on t.id = p_therapist
     where p.id = p_member
       -- Who they want to hear from: a therapist, a psychiatrist or both.
       and coalesce(p.match_provider, 'therapist') in ('both', t.provider_type)
       -- Age: the member's range falls in one of the Ages seen.
       and (p.match_age_range is null
            or coalesce(t.age_ranges, '{}') = '{}'
            or t.age_ranges @> array[case p.match_age_range
                                       when '18-24' then 'Young adults'
                                       when '65+'   then 'Senior adults'
                                       else 'Adults' end])
       -- Gender: one the listing works with, or not answered.
       and (p.match_gender is null
            or p.match_gender = 'prefer_not'
            or coalesce(t.genders_seen, '{}') = '{}'
            or t.genders_seen @> array[p.match_gender])
       -- Topics: at least one is a specialty of the listing.
       and (coalesce(nullif(p.match_topics, '{}'), p.issues, '{}') = '{}'
            or coalesce(t.specialties, '{}') = '{}'
            or exists (
              select 1
                from unnest(coalesce(nullif(p.match_topics, '{}'), p.issues)) m(topic)
                join unnest(t.specialties) s(name) on lower(s.name) = lower(m.topic)))
       -- Who the sessions are for: someone the listing sees.
       and (p.match_session_for is null
            or coalesce(t.participants, '{}') = '{}'
            or t.participants @> array[case p.match_session_for
                                         when 'couple' then 'Couples'
                                         when 'family' then 'Families'
                                         else 'Individuals' end])
       -- Insurance: a plan the listing accepts. Cash fits everyone.
       and (p.match_insurance is null
            or p.match_insurance in ('self_pay', 'unsure')
            or exists (
              select 1 from unnest(coalesce(t.insurances, '{}')) i(name)
               where lower(i.name) = lower(p.match_insurance)))
       -- Where: in person means an office in the zip code area; video means
       -- licensed in the member's state; either means one or the other.
       and (case
              when p.zip !~ '^[0-9]{5}' or p.match_delivery is null then true
              when p.match_delivery = 'in_person' then
                t.delivery in ('in_person', 'both') and public.match_nearby(t.locations, p.zip)
              when p.match_delivery = 'telehealth' then
                t.delivery in ('telehealth', 'both') and public.match_in_state(t.license_states, p.zip)
              else
                (t.delivery in ('telehealth', 'both') and public.match_in_state(t.license_states, p.zip))
                or (t.delivery in ('in_person', 'both') and public.match_nearby(t.locations, p.zip))
            end)
  )
$$;

comment on function public.match_fits(uuid, uuid) is
  'Whether a Match Mode member fits a listing on the kind of professional they asked for, age, gender, topics, who the sessions are for, insurance and location. True with no listing.';

-- 5. What a listing can see: the same view, plus who the member asked for -----
-- The columns stay in the order 20261008150000 left them; the new one is last.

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
  );

revoke all on public.member_discovery from anon;
grant select on public.member_discovery to authenticated;

-- 6. The public listing says what kind it is, added at the end of the view ----
-- The latest copy is 20261023180000_founding_free_until_first_match.sql.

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
    provider_type
  from public.therapist_profiles t
  where published and verification = 'verified';

-- 7. The directory search can ask for therapists or psychiatrists only ---------
-- The old signature goes first: with both in place a call that leaves
-- p_provider out would be ambiguous. Every caller names its arguments, so the
-- county landing pages (p_state only) and the directory page keep working.

drop function if exists public.search_therapists(text, text, text, text, text, text, text, text, integer, integer);

create or replace function public.search_therapists(
  p_q text default null,
  p_zip text default null,
  p_state text default null,
  p_specialty text default null,
  p_insurance text default null,
  p_gender text default null,
  p_delivery text default null,
  p_language text default null,
  p_limit integer default 24,
  p_offset integer default 0,
  p_provider text default null)
returns setof public.therapist_directory
language sql
stable
set search_path to 'public'
as $$
  with ask as (
    select nullif(regexp_replace(coalesce(p_zip, ''), '[^0-9]', '', 'g'), '') as digits,
           coalesce(p_delivery, '') as delivery
  ), area as (
    select digits is not null as has_zip,
           left(digits, 5) as zip,
           left(digits, 3) as prefix,
           public.zip_state(digits) as state,
           delivery
      from ask
  )
  select d.*
    from public.therapist_directory d
   cross join area a
   where (p_q is null or p_q = '' or
          (d.first_name || ' ' || d.last_name || ' ' || coalesce(d.bio, '')) ilike '%' || p_q || '%')
     and (p_provider is null or p_provider = '' or d.provider_type = p_provider)
     and (p_state is null or p_state = '' or d.license_states @> array[p_state])
     and (p_specialty is null or p_specialty = '' or d.specialties @> array[p_specialty])
     and (p_insurance is null or p_insurance = '' or d.insurances @> array[p_insurance])
     and (p_gender is null or p_gender = '' or d.gender = p_gender)
     and (p_language is null or p_language = '' or d.languages @> array[p_language])
     -- How they meet. With a zip code, Either means by video, like Telehealth.
     and (case
            when a.delivery = 'in_person' then d.delivery in ('in_person', 'both')
            when a.delivery = 'telehealth' or a.has_zip then d.delivery in ('telehealth', 'both')
            else true
          end)
     -- Where. In person: an office in the zip code area. Telehealth or
     -- either: licensed in the zip code's state, anywhere in it.
     and (not a.has_zip
          or (a.delivery = 'in_person' and exists (
                select 1 from jsonb_array_elements(coalesce(d.locations, '[]'::jsonb)) loc
                 where left(regexp_replace(coalesce(loc->>'zip', ''), '[^0-9]', '', 'g'), 3) = a.prefix))
          or (a.delivery <> 'in_person' and a.state is not null and d.license_states @> array[a.state]))
   -- For an in-person search, an office in the very same zip code comes first.
   order by case when a.has_zip and a.delivery = 'in_person' and exists (
              select 1 from jsonb_array_elements(coalesce(d.locations, '[]'::jsonb)) loc
               where left(regexp_replace(coalesce(loc->>'zip', ''), '[^0-9]', '', 'g'), 5) = a.zip)
            then 0 else 1 end,
            array_length(d.top_specialties, 1) desc nulls last,
            d.created_at desc
   limit least(coalesce(p_limit, 24), 100) offset coalesce(p_offset, 0);
$$;

comment on function public.search_therapists(text, text, text, text, text, text, text, text, integer, integer, text) is
  'The directory search behind therapists.html. With p_zip, p_delivery in_person means an office in the zip code area (same first three digits); telehealth or empty means licensed in the zip code''s state and offering telehealth. p_provider narrows to therapist or psychiatrist listings.';

grant execute on function public.search_therapists(text, text, text, text, text, text, text, text, integer, integer, text)
  to anon, authenticated, service_role;

-- 8. The state medical boards, which license psychiatrists ---------------------
-- One `medical` row per state: the board that licenses MDs, and in its notes
-- the separate osteopathic board that licenses DOs where a state keeps one
-- (Arizona, California, Florida, Maine, Michigan, Nevada, New Mexico,
-- Oklahoma, Pennsylvania, Tennessee, Utah, Vermont, Washington and West
-- Virginia). Where the state's lookup is statewide the URL is the same as the
-- behavioral_health row. Every verify_url was requested on 2026-12-08; the
-- ones that refuse automated requests were taken from the board's own site.
-- As with the other rows, api_url stays null and automatable false: an
-- administrator confirms by hand against the lookup.
--
-- Re-running is harmless: the upsert refreshes a row that already exists and
-- keeps its id.

insert into public.state_boards (state, profession, board_name, verify_url, notes)
values
  ('AL', 'medical', 'Alabama Board of Medical Examiners',
   'https://abme.igovsolution.net/online/Lookups/Lookup_Individual.aspx',
   'MDs and DOs. The Medical Licensure Commission issues the license; the board runs the lookup. Board site: https://www.albme.gov/'),
  ('AK', 'medical', 'Alaska State Medical Board',
   'https://www.commerce.alaska.gov/cbp/main/search/professional',
   'MDs and DOs, in the statewide professional license search (pick Medical Board). The same lookup as the behavioral_health row.'),
  ('AZ', 'medical', 'Arizona Medical Board',
   'https://www.azmd.gov/',
   'MDs only: use the Look Up a Doctor / Verify a License link. DOs are licensed by the Arizona Board of Osteopathic Examiners in Medicine and Surgery: https://www.azdo.gov/ (Verify a License).'),
  ('AR', 'medical', 'Arkansas State Medical Board',
   'https://www.armedicalboard.org/public/verify/default.aspx',
   'MDs and DOs. Search by name or license number.'),
  ('CA', 'medical', 'Medical Board of California',
   'https://search.dca.ca.gov/',
   'MDs: Physician''s and Surgeon''s license, in the DCA statewide search. DOs are licensed by the Osteopathic Medical Board of California, in the same DCA search.'),
  ('CO', 'medical', 'Colorado Medical Board',
   'https://apps2.colorado.gov/dora/licensing/lookup/licenselookup.aspx',
   'MDs and DOs, in the DORA statewide lookup (the same lookup as the behavioral_health row).'),
  ('CT', 'medical', 'Connecticut Medical Examining Board',
   'https://www.elicense.ct.gov/Lookup/LicenseLookup.aspx',
   'MDs and DOs (Physician/Surgeon license), licensed by the Department of Public Health; the board is its disciplinary arm.'),
  ('DE', 'medical', 'Delaware Board of Medical Licensure and Discipline',
   'https://delpros.delaware.gov/OH_VerifyLicense',
   'MDs and DOs, in the DELPROS statewide verification.'),
  ('DC', 'medical', 'District of Columbia Board of Medicine',
   'https://dchealth.dc.gov/bomed',
   'MDs and DOs (Medicine and Surgery license). Use the License Verification link on the board page.'),
  ('FL', 'medical', 'Florida Board of Medicine',
   'https://mqa-internet.doh.state.fl.us/MQASearchServices/HealthCareProviders',
   'MDs (license prefix ME). DOs are licensed by the Florida Board of Osteopathic Medicine (prefix OS), in the same MQA search. Board sites: https://flboardofmedicine.gov/ and https://floridasosteopathicmedicine.gov/'),
  ('GA', 'medical', 'Georgia Composite Medical Board',
   'https://medicalboard.georgia.gov/',
   'MDs and DOs. Use the License Verification link (https://gcmb.mylicense.com/verification/).'),
  ('HI', 'medical', 'Hawaii Medical Board',
   'https://mypvl.dcca.hawaii.gov/public-license-search/',
   'MDs and DOs, in the DCCA statewide search (the same lookup as the behavioral_health row).'),
  ('ID', 'medical', 'Idaho Board of Medicine',
   'https://dopl.idaho.gov/license-search/',
   'MDs and DOs, in the Division of Occupational and Professional Licenses statewide search (the same lookup as the behavioral_health row).'),
  ('IL', 'medical', 'Illinois Department of Financial and Professional Regulation',
   'https://online-dfpr.micropact.com/lookup/licenselookup.aspx',
   'MDs and DOs (Physician and Surgeon, license 036), under the Medical Board. The same lookup as the behavioral_health row.'),
  ('IN', 'medical', 'Indiana Medical Licensing Board',
   'https://mylicense.in.gov/everification/',
   'MDs and DOs, in the Professional Licensing Agency statewide verification.'),
  ('IA', 'medical', 'Iowa Board of Medicine',
   'https://amanda-portal.idph.state.ia.us/ibm/portal/',
   'MDs and DOs. Use the License Lookup on the board portal.'),
  ('KS', 'medical', 'Kansas State Board of Healing Arts',
   'https://www.kansas.gov/ssrv-ksbhada/search.html',
   'MDs and DOs. Search by name or license number.'),
  ('KY', 'medical', 'Kentucky Board of Medical Licensure',
   'https://kbml.ky.gov/',
   'MDs and DOs. Use the Verify a License link.'),
  ('LA', 'medical', 'Louisiana State Board of Medical Examiners',
   'https://online.lasbme.org/#/verifylicense',
   'MDs and DOs. Search by name or license number.'),
  ('ME', 'medical', 'Maine Board of Licensure in Medicine',
   'https://www.pfr.maine.gov/ALMSOnline/ALMSQuery/SearchIndividual.aspx',
   'MDs only, in the statewide ALMS search. DOs are licensed by the Maine Board of Osteopathic Licensure, in the same search. Board sites: https://www.maine.gov/md/ and https://www.maine.gov/osteo/'),
  ('MD', 'medical', 'Maryland Board of Physicians',
   'https://www.mbp.state.md.us/bpqapp/',
   'MDs and DOs. Practitioner profile search by name or license number.'),
  ('MA', 'medical', 'Massachusetts Board of Registration in Medicine',
   'https://findmydoctor.mass.gov/',
   'MDs and DOs (Full license). Physician Profiles, the board''s own lookup.'),
  ('MI', 'medical', 'Michigan Board of Medicine',
   'https://aca-prod.accela.com/MILARA/GeneralProperty/PropertyLookUp.aspx',
   'MDs only, in the LARA statewide verification. DOs are licensed by the Michigan Board of Osteopathic Medicine and Surgery, in the same search.'),
  ('MN', 'medical', 'Minnesota Board of Medical Practice',
   'https://mn.gov/boards/medical-practice/',
   'MDs and DOs (Physician and Surgeon). Use the License Lookup link.'),
  ('MS', 'medical', 'Mississippi State Board of Medical Licensure',
   'https://gateway.msbml.ms.gov/verification/search.aspx',
   'MDs and DOs. Search by name or license number.'),
  ('MO', 'medical', 'Missouri State Board of Registration for the Healing Arts',
   'https://mopro.mo.gov/license/s/license-search',
   'MDs and DOs (Physician and Surgeon), in the Division of Professional Registration statewide search (the same lookup as the behavioral_health row).'),
  ('MT', 'medical', 'Montana Board of Medical Examiners',
   'https://ebizws.mt.gov/PUBLICPORTAL/searchform?mylist=licensees',
   'MDs and DOs, in the statewide licensee search.'),
  ('NE', 'medical', 'Nebraska Board of Medicine and Surgery',
   'https://www.nebraska.gov/LISSearch/search.cgi',
   'MDs and DOs, licensed by the DHHS Licensure Unit; statewide license information search.'),
  ('NV', 'medical', 'Nevada State Board of Medical Examiners',
   'https://medboard.nv.gov/',
   'MDs only: use the License Verification link. DOs are licensed by the Nevada State Board of Osteopathic Medicine: https://bom.nv.gov/ (License Verification).'),
  ('NH', 'medical', 'New Hampshire Board of Medicine',
   'https://forms.nh.gov/licenseverification/',
   'MDs and DOs, in the OPLC statewide verification (the same lookup as the behavioral_health row).'),
  ('NJ', 'medical', 'New Jersey State Board of Medical Examiners',
   'https://newjersey.mylicense.com/verification/',
   'MDs and DOs (Physician and Surgeon), in the Division of Consumer Affairs verification.'),
  ('NM', 'medical', 'New Mexico Medical Board',
   'https://www.nmmb.state.nm.us/',
   'MDs only: use the License Verification link. DOs are licensed by the New Mexico Board of Osteopathic Medicine under the Regulation and Licensing Department: https://nmrldlpi.my.site.com/bcd/s/'),
  ('NY', 'medical', 'New York State Education Department, Office of the Professions',
   'https://www.op.nysed.gov/verification-search',
   'MDs and DOs (Physician), in the statewide verification search (the same lookup as the behavioral_health row).'),
  ('NC', 'medical', 'North Carolina Medical Board',
   'https://portal.ncmedboard.org/verification/search.aspx',
   'MDs and DOs. Licensee search by name or license number.'),
  ('ND', 'medical', 'North Dakota Board of Medicine',
   'https://www.ndbom.org/public/find_verify/verify.asp',
   'MDs and DOs. Find and verify a license.'),
  ('OH', 'medical', 'State Medical Board of Ohio',
   'https://elicense.ohio.gov/oh_verifylicense',
   'MDs and DOs, in the eLicense statewide verification (the same lookup as the behavioral_health row).'),
  ('OK', 'medical', 'Oklahoma State Board of Medical Licensure and Supervision',
   'https://www.okmedicalboard.org/search',
   'MDs only. DOs are licensed by the Oklahoma State Board of Osteopathic Examiners: https://www.osboe.ok.gov/ (License Verification).'),
  ('OR', 'medical', 'Oregon Medical Board',
   'https://omb.oregon.gov/search',
   'MDs and DOs. Licensee search by name or license number.'),
  ('PA', 'medical', 'Pennsylvania State Board of Medicine',
   'https://www.pals.pa.gov/#/page/search',
   'MDs only (Medical Physician and Surgeon), in the PALS statewide search. DOs are licensed by the Pennsylvania State Board of Osteopathic Medicine, in the same search.'),
  ('RI', 'medical', 'Rhode Island Board of Medical Licensure and Discipline',
   'https://healthri.mylicense.com/Verification/',
   'MDs and DOs, in the Department of Health statewide verification (the same lookup as the behavioral_health row).'),
  ('SC', 'medical', 'South Carolina Board of Medical Examiners',
   'https://verify.llronline.com/LicLookup/',
   'MDs and DOs, in the LLR statewide lookup (the same lookup as the behavioral_health row).'),
  ('SD', 'medical', 'South Dakota Board of Medical and Osteopathic Examiners',
   'https://www.sdbmoe.gov/',
   'MDs and DOs, one board. Use the Verify a License link.'),
  ('TN', 'medical', 'Tennessee Board of Medical Examiners',
   'https://apps.health.tn.gov/Licensure/',
   'MDs only, in the Department of Health statewide verification (the same lookup as the behavioral_health row). DOs are licensed by the Tennessee Board of Osteopathic Examination, in the same search.'),
  ('TX', 'medical', 'Texas Medical Board',
   'https://profile.tmb.state.tx.us/Search.aspx',
   'MDs and DOs. Look up a license by name or number.'),
  ('UT', 'medical', 'Utah Physicians Licensing Board',
   'https://secure.utah.gov/llv/search/index.html',
   'MDs only (Physician and Surgeon), in the DOPL statewide verification (the same lookup as the behavioral_health row). DOs are licensed by the Utah Osteopathic Physician and Surgeon''s Licensing Board, in the same search.'),
  ('VT', 'medical', 'Vermont Board of Medical Practice',
   'https://www.healthvermont.gov/health-professionals-systems/board-medical-practice/look-license',
   'MDs only. DOs are licensed by the Vermont Board of Osteopathic Physicians and Surgeons under the Office of Professional Regulation: https://sos.vermont.gov/opr/find-a-professional/'),
  ('VA', 'medical', 'Virginia Board of Medicine',
   'https://dhp.virginiainteractive.org/lookup/index',
   'MDs and DOs, in the Department of Health Professions statewide lookup.'),
  ('WA', 'medical', 'Washington Medical Commission',
   'https://fortress.wa.gov/doh/providercredentialsearch/',
   'MDs only (Physician and Surgeon), in the Department of Health credential search (the same lookup as the behavioral_health row). DOs are licensed by the Washington Board of Osteopathic Medicine and Surgery, in the same search.'),
  ('WV', 'medical', 'West Virginia Board of Medicine',
   'https://wvbom.wv.gov/',
   'MDs only: use the Verify a License link. DOs are licensed by the West Virginia Board of Osteopathic Medicine: https://www.wvbdosteo.org/verify/'),
  ('WI', 'medical', 'Wisconsin Medical Examining Board',
   'https://license.wi.gov/s/license-lookup',
   'MDs and DOs, in the DSPS statewide lookup (the same lookup as the behavioral_health row).'),
  ('WY', 'medical', 'Wyoming Board of Medicine',
   'https://wyomedboard.wyo.gov/',
   'MDs and DOs. Use the Licensee Lookup link.')
on conflict (state, profession) do update
  set board_name = excluded.board_name,
      verify_url = excluded.verify_url,
      notes      = excluded.notes;
