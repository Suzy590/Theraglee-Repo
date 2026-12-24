# Theraglee — how the site is put together

Live site: **https://theraglee.com** (also reachable at
`https://theraglee-site.vercel.app`)

Moving the domain off HostGator is written up step by step in
[`hosting-migration.md`](hosting-migration.md).

> This file used to live at `site/README.md`. It moved here because `site/` is
> deployed verbatim — see "Everything in `site/` is public" below.

## The pieces

| Piece | What it does | Where |
|---|---|---|
| Front end | Every page you see. Plain HTML/CSS/JavaScript — no build tools needed. | `site/` |
| Database + logins | Members, therapists, all content, all progress. | Supabase project `oekqzuguruyqkafsqhos` |
| Payments | Stripe: Checkout, billing portal, Tax, Radar, Connect. See [`stripe.md`](stripe.md). | `supabase/functions/`, deployed as Supabase Edge Functions |
| Hosting | Serves the site. | Vercel project `theraglee-site` |
| Sunday tool email | One free discovery tool a week to visitors with no account, from the box above the footer. See [`weekly-tool-email.md`](weekly-tool-email.md). | `site/index.html` `#inbox`, `supabase/functions/tool-signup`, `supabase/functions/weekly-tools` |
| Search landing pages | Real HTML at `/articles/<slug>` for every article, a hub per topic at `/articles/topics/<tag>`, a page per challenge theme and checklist, a page per Discover topic, the journal prompts, `/tools/...` landing pages and catalogs, plus `sitemap.xml`, `robots.txt` and `llms.txt`, so the library is indexable. See [`seo.md`](seo.md) for the build and [`seo-plan.md`](seo-plan.md) for the strategy. | `data/seo-pages.json`, `tools/build_seo_pages.py` |
| Feature showcase | The column of feature cards beside the content, in the right third of every page but the admin page, the For Therapists pages (`for-therapists.html`, `for-therapists/match-mode`, `for-therapists/compare`) and the therapist dashboard, sign-in, sign-up and profile pages; on the landing page it stands in the explore panel beside "Today on Theraglee". See [below](#the-feature-showcase-beside-the-page). | `site/assets/showcase.js`, placed by `chrome()` in `site/assets/app.js`, styles in `site/assets/styles.css` |
| Google Analytics | The admin screen's Google Analytics tab: the GA4 settings, the tag on every page (off until the privacy policy allows it), and the property's reports. See [`google-analytics.md`](google-analytics.md). | `site/assets/admin-analytics.js`, `site/assets/analytics-tag.js`, `supabase/functions/google-analytics` |
| Domain | `theraglee.com`. | Registered at Network Solutions, served by Vercel |

## Two front doors: members and therapists

Members and therapists are separate memberships (psychiatrists use the
therapist door and are marked on their listing; see
[`psychiatrists.md`](psychiatrists.md)), so each has its own sign-in
page, its own sign-up page and its own dashboard. Nothing on one side is part of
the other.

| | Members | Therapists |
|---|---|---|
| Sign up | `signup.html` (free, no card) | `therapist-signup.html` |
| Sign in | `login.html` | `therapist-login.html` |
| Forgot password | the link in the reset email opens `reset-password.html`, which sets the new password and opens the member dashboard; see [`auth-emails.md`](auth-emails.md) | the same page, which opens the practice dashboard |
| Home after signing in | `dashboard.html` | `therapist-dashboard.html` |
| Account page | `account.html` (tier, profile, privacy, inbox, history) | `account.html` shows a short therapist version (membership, sign-in and data) |
| Plans | `pricing.html` (one free membership, everything included; nothing is sold) | `for-therapists.html#membership` (one flat price); billing starts from the practice dashboard |
| Header links | Dashboard (signed in only), For Therapists; visitors also get Sign in and Join free | Dashboard, Stats, Messages, Library, My profile, Directory |

The member dashboard opens on a **Today** tab (the daily affirmation beside
the greeting, the quote, tip and fun fact, then for members with a goal
today's stepping stones from their Mental Health Goals trail
(`assets/today-step.js`, see `docs/quest-map.md`), the mood check-in, and under it
the member's progress: the week's counts, challenges in progress, favorites,
saved for later and unfinished items, at `dashboard.html#progress`), which
is what a member sees first after signing in. Signing in on `login.html` always
lands on Today: a `?next=` that points back into the dashboard, or one left by
an inactivity sign-out, is dropped (`site/assets/auth.js`); only a destination
that finishes something the member asked for, such as buying a plan or starting
a challenge, is kept. The tab row sits at the very top,
above the date. Its other tabs are **Journal** (the day's prompt, the entry
form and earlier entries with search, each one editable in place; `journal.html` forwards there), **Mood** (the
one-tap mood check-in, a 1 to 10 rating of what may be shaping it, the weather,
and after seven days the patterns; see [`mood.md`](mood.md)), **Playlists**
(pick a mood, then a genre, and get forty songs curated for the pair,
each linking to a search on Apple Music and Spotify; the lists are
`site/assets/playlists.js`, the tab is `site/assets/playlists-ui.js`, and
[`playlists.md`](playlists.md) is the guide), **Mental Health Goals** (
one goal in the member's words, its milestones and today's stepping stones
with the trail map, drawn from `site/assets/goals-ui.js`; `goals.html`
forwards here; see [`quest-map.md`](quest-map.md)), **Explore
Library** (the whole library with search and filters, the 360 free discovery
tools among it with their topic chips, the same browser as `explore.html`,
drawn from `site/assets/explore-ui.js`; there is no separate Discover or Tools
tab), **Fun** (the
desktop pet, mental health trivia and mandalas), **Messages**
(every conversation with a therapist: replies from therapists the member wrote
to from a profile, and messages from therapists who reached out through Match
Mode, with the member's replies and blocks, drawn from `site/assets/inbox.js`,
the same inbox as the account page's Inbox tab), **Nearby help** (a map of clinics,
treatment centers and crisis services near a zip code or town, plus the
national lines, drawn from `site/assets/nearby-ui.js`; see
[`nearby-help.md`](nearby-help.md)) and **Therapist directory**, which is not
a panel but a link to the Find a therapist page (`therapists.html`). Each
panel tab has an address, for example `dashboard.html#journal`. The **Theraglee Match Mode** switch (a
smaller copy of the one on the landing page) sits under the greeting with ON
or OFF beside it; while it is on, a "What therapists see" link beside that
opens the line therapists read on hover or tap, and under the switch "How
Theraglee Match Mode works" opens what it does the same way. To the right of
the greeting sits the open tab's white card (Today's affirmation, or the pill
and line naming the tab), which moves under the greeting on narrower screens.
The morning email is switched on and off on the account page
(`account.html#profile`). The header no longer links to Today, the
library, Discover, Challenges, Journal, Articles or the therapist directory: the
dashboard, the landing page's feature showcase and the pages themselves do.
The membership page, `pricing.html`, is reached from the "needs an account"
notices and the footer. `explore.html` still
answers every existing link into it (`explore.html?type=quiz` and so on).

The four sign-in and sign-up pages share one script, `site/assets/auth.js`,
which owns the form and what happens on submit; each page owns only its copy.
The sign-up page decides the account type (`role` in the sign-up metadata, read
by `handle_new_user`), so there is no "I am joining as" choice any more. The
old address `login.html?mode=signup` redirects to `signup.html`.

Using the wrong door still works, but says so: a therapist who signs in on the
member page (or the other way round) sees a notice naming their own sign-in
page and is taken to their own dashboard. `dashboard.html` sends a therapist
account on to the practice dashboard, and the practice dashboard turns a member
account away with a link to the therapist sign-up. `requireAuth({ audience:
'therapist' })` on therapist pages, and the idle sign-out, send people to the
sign-in page for their side. `DOORS`, `homeFor()` and `loginFor()` in
`site/assets/app.js` are the one place these addresses live.

The administrator account (see "Admin" below) uses the member door and can open
both dashboards: the header shows **Practice** and **Admin** links, and the admin
screen links to both. The practice dashboard lets `role = 'admin'` through
everywhere a therapist would go; the one database change this needed is
`20260912000000_admin_sees_member_requests.sql`, which lets an admin read
`member_discovery` (the Home tab's member requests), and `stripe-checkout` lets an admin
test a therapist checkout the way it already lets them test with payments off.

## Membership: free for members, everything included

**Since December 19, 2026 every member account is free and has everything.**
There are no Basic or Premium plans to buy, nothing on the member side goes
through Stripe, and a member never sees a price. Registration is still
required: the member door is `signup.html`, no card.

Access is still decided by the database, not the browser, so it can't be
bypassed by editing the page. `level_for()` (and `user_level()`, which RLS
policies read) gives:

| Level | Who | What it opens |
|---|---|---|
| 0 | Visitor, no account | Browses therapists, quotes, tips, fun facts, affirmations, reads every article, and uses all 360 free discovery tools. |
| 3 | Any member or administrator | Everything: the progress dashboard, personalized daily content, the journal, checklists, challenges of any length, 312 quizzes, 186 worksheets, 150 trivia quizzes, Pip the desktop pet, goals and the trail map (docs/quest-map.md), mandalas, playlists, the resource map, and Theraglee Match Mode. |
| 1 | A therapist account | The practice side (its own paid membership). A therapist who opens a member page meets the "needs a member account" notice, as before. |

Content rows keep their `min_level` (0 open to anyone, 1 to 3 needs an
account); it now only says whether a piece needs an account at all, and it
drives the explore page's **No account needed** / **Free account** filter.
Nothing in the browser reads `profiles.tier` any more. The migration is
`supabase/migrations/20261219180000_members_free.sql`; the `stripe-checkout`
Edge Function refuses the member plans (`forSale()` in
`supabase/functions/_shared/billing.ts`). `TIERS`, `tierName()`,
`MEMBERSHIP_NAME` and `LOCK_LABEL` in `site/assets/app.js` and the one card
in `site/assets/plans.js` are where the words live.

Members who bought Basic or Premium before that date keep the subscription
until it is canceled (the webhook still reads it); their account page says
that everything is now included and offers **Manage billing** to cancel.
Cancel those subscriptions in the Stripe Dashboard too, so nobody keeps paying
for what is free.

A member can edit only their own profile details from the browser — name, zip,
topics, the morning-email settings, onboarding, and the therapist reach-out
switch. `tier`, `role`, the Stripe columns and the unsubscribe token are
writable only by the service role (the Stripe webhook and the daily digest)
and from the Supabase dashboard, so a member cannot promote themselves
(`supabase/migrations/20260907090000_profiles_member_column_guard.sql`).

On every table in `public`, the browser roles (`anon` and `authenticated`) hold
only the four row privileges — select, insert, update, delete — that row-level
security governs. TRUNCATE, which RLS does not cover, along with REFERENCES,
TRIGGER and MAINTAIN, is revoked from them on existing tables and by default on
new ones (`supabase/migrations/20260908130000_member_table_privileges.sql`).

Therapist membership is separate and not tiered — one flat level, gated on
license verification *and* an active subscription. A new therapist goes through
it in order: create the account, start the membership (the dashboard shows only
that step until it is active), fill in the profile, and the listing goes live
on its own the moment the license is verified. Nobody presses Publish:
`therapist_profiles.published` is derived by the database from those two
facts (license verified, membership active) and kept in step by triggers on
`therapist_profiles` and `profiles.subscription_status`
(`supabase/migrations/20261004120000_listing_live_on_verification.sql`, then
`20261007120000_drop_identity_check.sql`). The
practice dashboard opens on a **Home** tab, which is the member requests: the
Match Mode members waiting to hear from a therapist, each a short pseudonymous
profile with a button to reach out, and the conversations with the ones who
replied. (Until 2026-10-05 these were a separate **Member requests** tab and Home
held a listing card, thirty-day referral tiles and Messages and Member requests
cards, which are now on the Membership, Stats and Messages tabs. An old
`#members` link opens Home.) Whichever tab the page opens on, the
**Messages** tab carries a green pill with the number of conversations from the
profile's contact form with something unread in them (`therapist_messages.read_at`
empty, or a member's write-back in `therapist_message_replies` with `read_at`
empty) and **Home** one with the number of unread Match Mode replies
(`outreach_replies.read_at` empty), the same pill the member dashboard puts on
its Messages tab. On both tabs a conversation is a collapsed thread (a
`<details class="thread">`, styled in `site/assets/styles.css`): closed, it
is one line with who it is with, the date and first words of the last turn,
and a **New** pill while a turn in it is unread. Opening one closes any
other, so one is open at a time, and **Mark as read** (or answering it)
takes the count down. It includes:

- a verified, searchable listing
- a Theraglee tracking phone number, so the therapist's own line stays private
  (a Twilio number bought by the `twilio-numbers` Edge Function when the
  listing goes live and forwarded by `twilio-voice`; see
  [`phone-numbers.md`](phone-numbers.md))
- a contact form whose messages land in the therapist's Theraglee inbox, answered
  from there into the member's Theraglee inbox, so no email address is exposed in
  either direction (see **Messages from a profile** below)
- referral reporting: calls, messages, website clicks, shares and profile views,
  and the Match Mode members who appeared on the dashboard. The Referrals tab
  sets that last figure apart in green. Each member is counted once, on the
  first day they showed up for that therapist, however long the reply takes:
  `match_sightings` keeps one row per therapist and member (their ids and the
  moment, nothing else), `note_match_sightings()` adds the missing rows from
  `member_discovery` whenever the dashboard opens or its Home tab is
  drawn, and `therapist_stats()` counts them by `first_seen_at`
  (`supabase/migrations/20261005120000_match_sightings.sql`). The calls
  figure counts taps on the tracking number (`call` rows in
  `therapist_events`); connected calls, once call forwarding is switched on,
  land in `therapist_calls` (one row per call, with its length and whether it
  was answered, the caller kept masked; written only by the Edge Function
  that receives the telephony provider's status callback, keyed on the
  provider's call id so a repeated callback never counts twice) and show as
  `verified_calls`, counting the answered ones
  (`supabase/migrations/20261008170000_therapist_calls.sql` and
  `20261008180000_therapist_calls_answered.sql`)
- the names and topics of members who opted in to being contacted (any registered member can)
- a clinician library of 12425 resources (worksheets, CBT, ACT, DBT, couples, kids, games), with five more of every kind and five on each of eighteen topics added every day, all adjuncts to the therapist's own judgment rather than protocols — see [`therapist-resources.md`](therapist-resources.md)

If either the license or the membership lapses, the listing comes down on its own
and the library and member list close, while the therapist keeps their own inbox
and their referral history.

### License verification

There is no national API for behavioral-health licenses: each state runs its
own board, and most publish only a human web lookup (California's sits behind a
Cloudflare bot check, for instance). So verification runs like this:

1. **A profile is created, or its license number, state or type changes.** A
   trigger on `therapist_profiles` queues a check by calling the
   `verify-license` Edge Function through pg_net. A therapist can also press
   *Check my license now* on their dashboard. Editing the license details on a
   verified profile puts it back to *pending* and unpublishes it until the new
   details are checked.
2. **The function checks the license**, in this order:
   - a primary-source-verification vendor, if `LICENSE_VERIFY_URL` and
     `LICENSE_VERIFY_API_KEY` are set (covers every state);
   - the board's open dataset, where the state publishes one. Washington
     (data.wa.gov) and Colorado (data.colorado.gov) do; their `state_boards`
     rows carry the dataset URL and `automatable = true`;
   - otherwise the check is filed as *needs review* with the board's own
     lookup link.
   Only a record that is exactly current, has no action on it, and is under
   the therapist's name is verified automatically. An expired or revoked
   license, or one the board has no record of, is rejected automatically.
   Anything qualified (on probation, with conditions, a pending action, a name
   that does not match, two records sharing a number) goes to a person.
3. **The result is recorded** with `record_license_check`, which writes the
   audit row to `license_verifications`, moves the profile's `verification`
   (*verified* activates the account; *rejected* and *expired* deny it), sets
   the expiry and the re-check date, and sets `published`: live at once when
   verified and the membership is active, down otherwise.
4. **Everyone is emailed.** A trigger on `license_verifications` calls the
   function again, which emails the therapist the outcome: verified (the
   listing is live now, or goes live the moment the membership is active), on hold with
   the reason and what to do next (check the board record, renew, correct the
   profile to match, or reply), or "we are checking". When a person has to
   look, the administrator (`app_config.admin_email`) gets the board lookup
   link and a pointer to the admin queue. Recording the result there sends the
   therapist's email the same way.
5. **Verified licenses are re-checked** a month before they expire, or after a
   year, by a daily pg_cron job (`license-recheck`, 14:00 UTC).

The decisions (which board row, how a dataset row is read, the verdict, the
email text) are in `supabase/functions/_shared/license.ts` and tested by
`node tests/license-logic/check.mjs`. The database calls carry the shared key
`license_hook_key` from `app_secrets`; `RESEND_API_KEY` must be set on the
project for any of the emails to go out.

`state_boards` holds the lookup URL per state: one `behavioral_health` row for
each of the 50 states, each pointing at the board's own public lookup (the
migration `state_boards_all_states` seeds them, and its `notes` column names the
separate social-work or MFT board where a state has one). Fifteen states license
psychologists through a different board with its own lookup; those have a
`psychology` row too (`state_boards_psychology`), which the admin screen and the
function use when the license type is PsyD, PhD or EdD. A state with no row
falls back to a search link in the admin screen.

### Short bio

The **Short bio** box on My profile takes up to 1,400 characters. The box
stops accepting text at that length and shows a live count under it, the
save refuses a longer one, and `therapist_profiles.bio` has a matching check
constraint (migration `therapist_bio_limit`), so the limit holds however the
value arrives.

### Profile photos

The **My profile** tab takes a JPG or PNG from the therapist's computer or
phone; it no longer asks for a URL. The page shrinks the picture to 800px on
its long side and re-encodes it as a JPEG in the browser (which also drops the
EXIF location and device data), then uploads it to the `therapist-photos`
Storage bucket at `<auth user id>/photo.jpg`. Choosing a new picture overwrites
that one file, and **Remove photo** deletes it.

`therapist_profiles.photo_url` still holds the address (now the bucket's public
URL, with a `?v=` cache-buster), so `therapists.html` and `therapist.html`
display it exactly as they displayed a linked photo. The bucket is public, so
visitors need no account to see it; the storage policies let a signed-in user
read, write and remove only inside the folder named after their own id. It is
created by the migration `therapist_photos_bucket`, which is idempotent and was
applied to the live project on 2026-09-16.

Below the profile photo, **Office photos** takes up to six optional pictures of
the office or waiting room. They are shrunk to 1400px the same way and uploaded
to `<auth user id>/office/<timestamp>-<n>.jpg` in the same bucket, so the same
policies cover them; the public URLs go into `therapist_profiles.practice_photos`
(`text[]`, already in the `therapist_directory` view), and `therapist.html` shows
them as a gallery headed "The office" between About and Practice details.
Removing one on the dashboard deletes its file on the next save.

### Specialties

The **Specialties** picker on My profile offers 102 specialties — the 98 from the
owner's reference list plus Panic Attacks, Phobias, Social Anxiety and Workplace
Issues kept from the earlier list — alphabetized (`SPECIALTIES` in `site/assets/lists.js`,
which also fills the directory's Specialty filter). It is one chip group doing
two jobs: tapping a chip selects the specialty, and tapping the star that
appears on a selected chip marks it as one of the therapist's top three (the
former separate "Star your top three" list is gone). Three write-in boxes
follow the chips for specialties not on the list; they are saved with the rest
but cannot be starred and are not offered as a filter. Storage is unchanged:
`therapist_profiles.specialties` and `top_specialties`. `therapist.html` shows
the top three as ★ badges under the name and, in a **Specialties** section
after About, every specialty as a chip with the top three first and starred;
the directory card shows the top three (else the first three) and Quick look
lists them all.

### Treatment modalities

The **Treatment Modalities** picker on My profile (formerly "Approaches")
offers 68 modalities, alphabetized — the 67 from the owner's reference list
plus The Cortina Method (TCM) — as `MODALITIES` in `site/assets/lists.js`,
with three write-in boxes after the chips. The choices, write-ins included,
are stored in `therapist_profiles.treatment_modalities` as before and shown
as the Treatment Modalities row of Practice details on `therapist.html` and in
Quick look; the collapsed directory card does not show them.

### Education

The **Education** section of My profile has three fields: school most recently
graduated (100 characters), degree or diploma, and year graduated (four digits,
1900 to the current year). They are stored in `therapist_profiles.education_school`,
`education_degree` and `education_year` (migration `therapist_education_fields`,
which also appends them to the `therapist_directory` view). On every save the
page also writes the old one-line `education` column as
"<degree>, <school>, <year>". `therapist.html` shows the three as School,
Degree/Diploma and Year graduated rows of Practice details (falling back to the
one-line Education row for a profile that has only the old column); the
directory's Quick look keeps the one-line form, and the collapsed card shows
none of it.

### Ages seen

The **Ages seen** chips on My profile are Children, Teens, Young adults, Adults
and Senior adults (`AGE_RANGES` in `site/assets/lists.js`, stored in
`therapist_profiles.age_ranges` as before; migration `therapist_age_ranges`
renamed the earlier bracketed values, "Adults (26–64)" and the like, to these).
Under the chips are two optional boxes, Age range 1 and Age range 2 (40
characters each), for the specific ages the therapist sees, like "6–12" or
"18 and up"; they are stored in `age_range_1` and `age_range_2` and appended
to the `therapist_directory` view. The collapsed directory card shows the
chosen terms on an "Ages:" line; `therapist.html` and Quick look show them as
the Ages seen row of Practice details, with an Age ranges row after it when
either box is filled in.

### Languages

The **Languages** picker on My profile offers 37 languages, alphabetized —
`LANGUAGES` in `site/assets/lists.js`: the 34 from the owner's reference list
plus English, Haitian Creole and Tagalog kept from the earlier list — with
three write-in boxes after the chips. The choices, write-ins included, are
stored in `therapist_profiles.languages` as before. `therapist.html` and Quick
look show every one as the Languages row of Practice details; the collapsed
directory card shows a "Languages:" line only when the therapist has a
language other than English, listing just those. The directory's **Language**
filter is filled from the shared list (not the write-ins) and passed to
`search_therapists` as `p_language`, which matches on the exact stored name.

### Directory cards and Quick look

A card in `therapists.html` shows the name, location and session type, a
150-character bio snippet, up to three specialties, and the Ages, Languages
(only languages other than English), Insurance and Accepts lines. Clicking anywhere on it, its name, or **View profile** opens
`therapist.html`. **Quick look** expands the full profile inside the card —
the whole bio, the office photos and the same Practice details as the profile
page — and links through to the page for getting in touch (the contact box,
messaging and session payment live only there). The office photos never appear
on the collapsed card. The panel is built from the row `search_therapists`
already returned, so opening it makes no further request.

### Searching by zip code

The directory's **Zip code** box changes what the **Sessions** chips mean. With
no zip code they are a plain filter (Either, the default, shows everyone; In
person and Telehealth (video) match the therapist's `delivery`, with a
therapist offering both appearing under each), and the **State** filter works
on its own. Typing a zip code turns the chips into a prompt, **How would you
like to meet?**, with nothing chosen, and the page searches only once the
visitor answers:

| Choice | What the results are |
| --- | --- |
| In person | Therapists who offer in-person sessions (`delivery` in_person or both) with a practice location in the zip code area: every zip code that starts with the same three digits (902xx for 90210). An office in the very same zip code sorts first. |
| Telehealth (video), or Either | Therapists licensed in the zip code's state who offer telehealth (`delivery` telehealth or both), anywhere in that state. |

The page says all of this twice: under the chips (the explanation of both
choices, naming the area and the state) and in a note above the results
("Showing therapists licensed in California who offer telehealth (video),
anywhere in the state, because you chose Either for 90210"), so a visitor can
tell how their choice shaped the list. The State select is set to the zip
code's state and disabled while a zip code is in; clearing the zip code hands
it back. A zip code that is not five digits, or whose prefix is military,
a territory or unassigned, is called out under the box and never searched.

`site/assets/zip-state.js` turns a zip code into its state by the USPS
three-digit prefix (`ZIP_STATE_RANGES`, `zipState`, `zipArea`). The database
carries the same table as `public.zip_state(text)`, and `search_therapists`
applies the rule above itself from `p_zip` and `p_delivery`, so a caller that
passes only those two gets the same results (the page passes `p_state` as well
so the disabled State select agrees with the search). Both live in the
migration `therapist_search_by_zip_and_delivery`, which is also the first
copy of `search_therapists` in this repository; it used to live only in the
Supabase Dashboard. `node tests/zip-state/check.mjs` checks the two prefix
tables agree and that well-known zip codes land in the right state. The
generated county landing pages (`docs/seo.md`) call the function with
`p_state` only, so they are untouched.

### Insurance accepted

The **Insurance accepted** picker on My profile lists 103 plans — `INSURANCES`
in `site/assets/lists.js`, taken from the owner's reference list (1199SEIU was
dropped on request) — plus "Self-pay only" and "Sliding scale available" at
the end, then three write-in boxes for plans not on the list. The choices,
write-ins included, are stored in `therapist_profiles.insurances` (`text[]`,
in the `therapist_directory` view since the start). `therapist.html` shows
them as the Insurance row of Practice details; each directory card in
`therapists.html` shows the first six listed plans after "Insurance:" and
"+N more", with the plan the visitor filtered by moved to the front, and then
the write-in plans, which always show rather than counting toward the six or
hiding behind "+N more". The directory's
**Insurance** filter is filled from the shared list (not the write-ins) and
passed to `search_therapists` as `p_insurance`, which matches on the exact
stored name, so the names in the list must stay exactly as visitors look for
them.

### Payment methods

The **Payment** section of My profile is where a therapist picks the payment
methods they use in their practice and want advertised on their Theraglee
listing: ACH bank transfer, American Express, Apple Cash, Cash, Check, Discover,
Health Savings Account, Mastercard, PayPal, Venmo, Visa, Wire and Zelle
(`PAYMENT_METHODS` in `site/assets/lists.js`). The choices are stored in
`therapist_profiles.payment_methods` (`text[]`, added by the migration
`therapist_payment_methods`, which also appends the column to the
`therapist_directory` view) and shown on `therapist.html` as the Payment row of
Practice details and on each directory card in `therapists.html` as an
"Accepts …" line under the specialties (`search_therapists` returns rows of the
view, so it needed no change). It is only what the listing advertises; it has
nothing to do with paying through Theraglee or Stripe.

## Changing the site

The readable source is `site/`, and **a push to the default branch deploys it**.
Vercel is linked to this GitHub repository with `site/` as the root directory,
so editing a file and pushing is the whole process.

This replaced the old two-step flow, where the files were copied into the
`site_files` table in Supabase and Vercel was redeployed by hand. `site_files`
is no longer what gets served.

### Everything in `site/` is public

`site/` is deployed verbatim, so every file in it is readable by anyone — not
just the HTML. This file used to be `site/README.md` and was served at
`/README.md` with a `200`, which published the address that is auto-granted
administrator and the SQL that lifts the AssignRemind gate.

**No `.md` file is ever published.** Documentation lives in `docs/`, which is
outside the deployed directory and therefore cannot be served at all. That is
the real guarantee; `site/.vercelignore` also excludes `*.md` as a backstop for
anything dropped in later.

`vercel.json` is the one non-asset file that ships, because Vercel reads the
redirects and headers from it. It holds nothing sensitive.

### Write in US English

Theraglee is a US site — members are matched to therapists by state board, and
the directory lists TRICARE and Medicare. Copy, UI labels, code comments and
class names all use US spelling: *color*, *behavior*, *license*, *favorite*,
*counseling*, *personalized*, *judgment*, *center*, *canceled*, *gray*,
*labeled*, *program*, *practice*.

Two deliberate exceptions, both stored values rather than words on a page:

- `ar_assignments.state` is `'cancelled'`, with a `cancelled_at` column, and
  Stripe returns `?checkout=cancelled`. Those strings are a data contract and
  keep the old spelling; only the labels a member reads were changed.
- `.badge.grey` is still defined in both stylesheets as an alias of
  `.badge.gray`, so markup published before the switch still renders. New
  markup uses `.gray`.

## What the free membership promised first, and where each piece lives

The membership card used to promise these seven things to a registered member
before everything else was folded in. They are the pieces at `min_level = 1`:

| Promise | Where it lives | How access is decided |
|---|---|---|
| Dashboard to track your progress | `dashboard.html` — counts, challenges in progress, picked-up items | `requireAuth()`: any signed-in member |
| Keep favorites in your dashboard | `favorites` table via `assets/library.js`; "Your favorites" on the dashboard | RLS `own rows` |
| Tons of journal prompts | 374 `daily_content` rows of kind `journal_prompt`, the Journal tab on the dashboard (`dashboard.html#journal`, drawn by `site/assets/journal-ui.js`; `journal.html` forwards there) | `min_level = 1` |
| Articles sent to your inbox | the `daily-digest` Edge Function, below | `profiles.daily_email` |
| An evening reminder to check in on your mood (opt-in tick box on the check-in and the account page) | the `mood-reminder` Edge Function; see [`mood.md`](mood.md) | `profiles.mood_reminder`, off until ticked |
| Themed challenges, 7 days at a time | 172 `challenge_templates` at `min_level = 1`, two more added every day; one to-do a day from `challenge_days`, runs in `user_challenges`, ticks in `user_challenge_progress`; `guard_challenge_length()` keeps a Free member's run to 7 days — see [`challenges.md`](challenges.md) | `min_level`, RLS `own rows` |
| Checklists with progress tracked | 172 `checklists` at `min_level = 1`, two more added every day, `checklist_progress` + `item_progress` | `min_level`, RLS `own rows` |
| Theraglee Match Mode (dashboard switch: let therapists reach out) | `profiles.visible_to_therapists`, toggled on `dashboard.html` and `account.html`; the details therapists see are asked for in `assets/match.js`; blocks in `member_blocks` | `member_opted_in()`, `member_blocked()` |

## The feature showcase beside the page

Every page a member or visitor sees carries a column of cards, one per
feature, from Theraglee Match Mode (the big green card, always first) through
the daily picks, the journal, the library and on to the Premium tools. The
Match Mode card comes round again after every four other features, so it is
on screen wherever someone has scrolled to.

The column stands in the right third of the page and runs top to bottom, with
the page's own content in the left two thirds; it stays in view as the page
scrolls. `chrome()` in `site/assets/app.js` mounts it from
`site/assets/showcase.js` on every page except the therapist ones
(`therapist-dashboard.html`, `therapist-login.html` and
`therapist-signup.html`) and places it one of two ways (`placeShowcase()`):

- A page with a `.showcase-slot` gets the column inside it. The dashboard has
  one in every tab but Mental Health Goals, beside the tab's panels, and
  `showTab()` moves the column into whichever tab is open (the Goals tab has
  no slot, so its trail and map take the full width and the column stays
  hidden with the tab that last held it). `articles.html`
  and `therapists.html` have one under their search box. The slot and the
  content beside it share a `.beside-showcase` grid.
- Any other page gets it beside everything in `<main>`: `chrome()` gathers the
  page's content into a `.beside` box and puts that box and the column in a
  `.beside-showcase` grid. Nothing in the page's own markup changes, so a page
  that redraws `#root` keeps its column.

Below 900px the two stack, and the column turns back into a sideways strip
above the content. The script reads which way the track runs from its CSS, so
the same cards, arrows and self-advance work either way.

Six pages pass `chrome({ showcase: false })` and go without the column. The
landing page mounts the column itself (`aside` and `embedded`), inside "What
would you like to explore today?" under the hero, which takes the right third
of the row; "Today on Theraglee", the dashboard's four daily cards for everyone,
takes the left two thirds (see [`daily-content.md`](daily-content.md)). The
column is never sticky there and fills the panel to the zone's height. A
therapist's profile (`therapist.html`) has no showcase at all, so the profile
takes the full width of the page and is drawn a size up: a larger photo and
name, roomier text and a wider contact column. The admin page (`admin.html`)
has none either: it is a working screen, and its tables keep the full width.
The three For Therapists pages (`for-therapists.html`, `for-therapists/match-mode`
and `for-therapists/compare`) have none: they pitch the practice membership to
clinicians, not the member features, so the pitch takes the full width.

Each card is the feature's name in large bold type over a one-line
description. It carries no label saying who can open it: every feature is
free with a member account, so there is nothing to tell apart. Each card is a
link:

| Viewer | Feature they can open | Feature above their tier |
|---|---|---|
| Visitor | Straight to the feature | `signup.html?next=…`, so they land on the feature once the account exists |
| Signed-in member | Straight to the feature (every member can open every feature) | — |
| Therapist account | Straight to the feature | `pricing.html`, which explains the two kinds of account |

The strip scrolls (swipe, trackpad, the arrow buttons, or the arrow
keys once it has focus) and glides along slowly and steadily by itself when
nobody is using it, a few pixels a frame rather than a hop from card to card
(`SPEED` in `showcase.js`, in pixels a second). The run has no end: a card
that has gone wholly past is moved to the back of the run (off screen, with
the scroll position corrected by the same distance), so the strip keeps going
the way it was headed and the cards come round again instead of it spinning
back to the first. The arrows and arrow keys still move it one card at a
time, and they go round the same ring. Hovering, touching, scrolling, or tabbing into
it pauses that, and it resumes after a few seconds of quiet. It also stays put
while the tab is hidden, while it is scrolled off screen, and for anyone whose
device asks for reduced motion.

The list of features, with where each opens and the tier it needs, is
`FEATURES` at the top of `showcase.js`. The daily picks and Theraglee Match Mode
open the right tab of the dashboard by address (`dashboard.html#daily-quote`,
`dashboard.html#match-mode`): a hash naming something inside a tab opens that
tab and scrolls to it. The Match Mode switch sits outside the tabs, so it shows
whichever tab is open.

## Theraglee Match Mode is pseudonymous until the member replies

A member who switches Match Mode on is asked, right then, for the things a
therapist gets to see: an age range, a gender (with "Prefer not to answer"), the broad topics they want to work on (the
same `profiles.issues` that shape daily content), whether they prefer in-person
or video sessions, and their zip code, of which therapists see only the first
three digits. Therapists read one line per member, such as "35–44 · seeks help
with anxiety · seeking video sessions · in the 902xx area". No name,
no exact age and no exact location on that screen. The wording members agree to
is in `docs/match-mode-consent.md`.

| Piece | Where |
|---|---|
| The details | `profiles.match_age_range`, `match_delivery`, plus `issues` and `zip` `match_gender` (asked for again since `20260929190000_match_mode_gender.sql`; `match_age` is kept but no longer shown or asked for) |
| The window that asks for them, and the one-line summary | `site/assets/match.js` (`matchDetailsModal`, `matchSummary`) |
| What a therapist can read | the `member_discovery` view: `age_range`, `delivery`, `issues`, `area`, `already_contacted`, `has_replied`, `pseudonym`, `insurance`, `gender`, `session_for`. No name, exact age or zip column, members who blocked the viewing therapist are left out, and since `20261008150000_match_mode_matching.sql` only members who fit the therapist's listing (`match_fits()`: age, gender, topics, who the sessions are for, insurance, location; `docs/match-mode-consent.md` has the table) are in it. |
| Blocking a therapist | `member_blocks`, written from the member's inbox (the Messages tab on the dashboard, the Inbox tab on the account page) with a **Block this therapist** button on every thread, Match Mode or started from a profile, and an **Unblock** button once blocked. `member_blocked()` keeps a blocked therapist out of the view, out of `therapist_outreach` even after a reply, and (since `20261006190000_block_from_profile_conversations.sql`) out of `therapist_message_replies`, so they cannot write back on a conversation the member started either. |
| A therapist's message | `therapist_outreach` (unchanged) |
| Unread messages | `therapist_outreach.read_at` is empty until the member opens that therapist's thread in the inbox, which stamps it. Until then the dashboard's Messages tab and the account page's Inbox tab show a count (`unreadCount()` in `site/assets/inbox.js`, which adds a therapist's unread answers from `therapist_message_replies`), and the inbox shows a **New message** pill on the collapsed thread and labels each such turn **New** inside it. Every conversation in the inbox is a collapsed `<details class="thread">`, one open at a time; opening one marks it read and fires `theraglee:inbox-read` with `detail.remaining` so the tab's count comes down. The members' RLS policy "member updates own inbox" lets them set it. |
| A member's reply | `outreach_replies`. `member_name` is required by a check constraint: the real name travels only here, and only to that therapist. |
| A follow-up from the therapist | Another `therapist_outreach` row. `member_replied_to()` lets the insert through even if the member has since switched Match Mode off. |
| The email to the therapist | Trigger `outreach_reply_alert` posts to the `match-reply-alert` Edge Function through pg_net with `app_secrets.match_hook_key`; the function emails the therapist's contact address (else their sign-in email) through Resend and records `notified_at` / `notify_error` on the reply. Needs the same `RESEND_API_KEY` secret as the digest. |
| Migrations | `supabase/migrations/20260913200000_match_mode_anonymous.sql`, `supabase/migrations/20260914210000_match_reply_alert.sql`, `supabase/migrations/20260918150000_match_mode_pseudonymous.sql` |

`profiles.full_name` is now just what the dashboard greets the member by; the
sign-up form asks for "what should we call you" and requires an answer (a first
name or nickname is fine), as does the account page when the member edits it.
An administrator's invite from the admin screen is the one way an account can
still arrive without a name.

### Messages from a profile

**Send a message** on a therapist's public profile (`therapist.html`) is the
other way a member and a therapist talk, and it stays inside Theraglee from end
to end: the member writes from the profile, the therapist reads and answers on
the **Messages** tab of the practice dashboard, and the answer appears in the
member's inbox (the dashboard's Messages tab and the account page's Inbox tab,
both drawn from `site/assets/inbox.js`), where the member can write back. No
email address is shown to either side, and nothing is emailed between them.

| Piece | Where |
|---|---|
| Who can write | A signed-in member. The profile's button shows a visitor without an account the way to sign in or create a free one, with `?next=` bringing them back to the profile. A reply needs an inbox to land in. |
| The opening message | `therapist_messages`, written only by the `contact-therapist` Edge Function (`supabase/functions/contact-therapist`), which checks the member's token itself, keeps the honeypot and the rate limits, and records `sender_user_id`. The member's account email is kept on the row for the record, never shown to the therapist. |
| The heads-up | The same function emails the therapist (contact address, else sign-in email) that a message is waiting, with a link to the dashboard. The message itself is not in the email, and the email has no reply-to. Needs `RESEND_API_KEY`; `delivery` / `delivery_error` on the row say whether it went. |
| Every later turn | `therapist_message_replies`: `sender` is `'therapist'` or `'member'`, `read_at` is stamped by the reader (the member's inbox stamps therapist turns when the member opens that conversation's thread; the therapist's **Mark as read** or reply stamps member turns). RLS lets the therapist answer only a message to their own listing from a signed-in member, and the member write back only on a conversation they started. |
| Migration | `supabase/migrations/20261005150000_therapist_message_replies.sql` |

Messages sent before accounts were required have no `sender_user_id`; the
dashboard still offers **Reply by email** on those alone.

## The morning email

Every registered member can get a short email each morning: an article they
have not been sent lately, plus whichever of the daily picks (affirmation,
quote, tip, fun fact, journal prompt) they chose. It is **on by default for new
accounts**, with an unsubscribe link in every email and a switch on the
dashboard and on the account page. Members pick what goes in it under
Account → Profile → Daily email.

| Piece | Where |
|---|---|
| Sender | Edge Function `daily-digest` (source in `supabase/functions/daily-digest/`) |
| Schedule | pg_cron job `daily-digest`, every day at 13:00 UTC (9 am Eastern) |
| Rules | `supabase/migrations/20260906120000_daily_digest.sql` — `digest_recipients()`, `digest_article()`, `digest_sends` |
| Scheduler key | `app_secrets.digest_key`, sent as the `x-digest-key` header. Readable only by the database and the service role. |

How an article is chosen: one the member's level allows, never sent to them
before if there is one, otherwise the one they were sent longest ago — and
nothing from the last 30 days. When every article is too recent the email goes
out without one, so a small library does not repeat itself daily. Every article
added to `articles` becomes another morning email, and five are added every day
(see [`articles.md`](articles.md)).

Nobody gets two emails in a day (`digest_sends` has a unique index on user and
date), and a failed send is retried at most once more that day.

The function needs these secrets on the Supabase project (Settings → Edge
Functions → Secrets). Until `RESEND_API_KEY` is set, the scheduled run returns
`email_not_configured` and sends nothing:

| Secret | What it is |
|---|---|
| `RESEND_API_KEY` | Resend API key. The same one `contact-therapist` uses. |
| `MAIL_FROM` | Optional. Defaults to `Theraglee <notifications@theraglee.com>`; the domain must be verified in Resend. |
| `SITE_URL` | Optional. Defaults to `https://theraglee.com`; used for the links in the email. |

To preview what a member would receive without sending, call the function with
the key and `dry_run`:

```bash
KEY=$(psql "$DATABASE_URL" -Atc "select value from app_secrets where key='digest_key'")
curl -s -X POST https://oekqzuguruyqkafsqhos.supabase.co/functions/v1/daily-digest \
  -H "x-digest-key: $KEY" -H "Content-Type: application/json" \
  -d '{"dry_run": true, "user_id": "<profile id>"}'
```

Drop `dry_run` to actually send to that one member (this ignores the
once-a-day rule so you can test against your own inbox); drop `user_id` too and
it does exactly what the scheduled run does.

## The 360 free discovery tools

`site/discover.html` hosts three hundred and sixty short, interactive self-discovery tools, twenty per topic,
that every visitor can use, signed in or not. They are the free, open front
door to the library: reflections, sorters, dials, card picks, guided writing,
breathing timers, seven-day logs, feelings wheels, plan builders, perspective
cards, two-by-two grids, rankings, point budgets and week maps, across eighteen
topics (anxiety, worry, racing thoughts, low mood, stress and burnout, sleep,
relationships, boundaries, self-esteem, emotions, anger, grief and change,
loneliness, focus, habits, values and meaning, work and school, calm and
grounding).

They deliberately live in the site rather than in the database:

| File | What it holds |
|---|---|
| `site/assets/discover-tools.js` | The 360 tools as data. Each has a stable v5 UUID derived from its slug. |
| `site/assets/discover.js` | The engine: renders each of the 16 interaction kinds, keeps state, writes the closing reflection. No imports, so it can be tested without Supabase. |
| `site/assets/discover.css` | Layout for the interaction kinds. |
| `site/discover.html` | The index (search and topic filter) and the tool page (`?slug=`). |

Because they ship with the site, there is no `min_level` to check and nothing
to unlock. `explore.html` merges them into the library under the **Free
discovery tools** chip with `kind = 'discover'` and `min_level = 0`.

What a visitor gets versus a member:

| | Visitor | Registered member |
|---|---|---|
| Use all 360 tools | yes | yes |
| Answers remembered | in this browser only (`localStorage`, key `tg.discover.<slug>`) | in this browser, plus Started / Completed in `item_progress` with `item_type = 'discover'` |
| Favorite, save for later, save to my dashboard | the buttons are shown, and each one opens the free sign-up page (`signup.html?why=save&next=…`), which returns to the tool afterwards | yes: favorites via `favorites`, "save to my dashboard" records the tool as started in `item_progress` |
| Shows on the dashboard | no dashboard | yes: favorites, saved for later, picked up but not finished |

None of the tools diagnoses, screens for, or treats anything. Every result is
framed as "what you noticed", the closing note points to a licensed
professional, and `tests/discover-fixture/check.mjs` fails the build if the copy
uses diagnostic language. See `tests/discover-fixture/README.md` for the checks.

To add a tool, append an entry to `discover-tools.js`, give it an id with
`uuid5(NAMESPACE_URL, 'https://theraglee.com/discover/<slug>')`, and run the
check. Never change an id once it has shipped; members' favorites point at it.

## Content

Most of it was imported from the Word documents in the parent folder:

- 312 self-assessment quizzes (1,503 questions, 1,247 result bands; 62 imported, 250 written for the site — see below)
- 374 journal prompts
- 186 interactive worksheets (16 imported, 170 written for the site — see below)
- 172 checklists, with two more added every day — see [`checklists.md`](checklists.md)
- 172 themed challenges (365 daily to-dos each), with two more themes added every day — see [`challenges.md`](challenges.md)
- 487 articles, free to everyone, with five more published every day — see [`articles.md`](articles.md)
- 282 mandalas to print or color online (drawn in the browser from a seed): 200 round, 82 shaped like animals, plants and symbols
- 150 mental health trivia quizzes (1,500 questions), written for the site rather than imported
- 140 daily items — affirmations, tips, fun facts, quotes

The daily items are **placeholders written for launch**, because the
"Daily Affirmations", "Daily Inspirational Quotes", "Daily Mental Health Tips"
and "Daily Mental Health Fun Facts" folders were empty. Replace them with your
own writing when you have it.

## Interactive worksheets (free with an account)

`site/worksheet.html` renders each worksheet from the `worksheets` table: a
title, a short description, an intro paragraph, and a list of fields grouped
under section headings. A field is a text box or a small table, and a signed-in
member's answers save to `worksheet_responses` as they type. The page also
prints cleanly.

The library holds **186 worksheets** at `min_level = 2`. Sixteen were imported
from the original Word documents; the other 170 were written for the site, ten
in each of seventeen themes: anxiety and worry; stress and burnout; sleep and
rest; self-esteem and shame; relationships and loneliness; boundaries and
assertiveness; grief and loss; anger; grounding and feeling safe; habits and
motivation; mindfulness; values and decisions; emotion regulation; CBT and
thinking traps; work, money and life transitions; body, food and movement; and
parenting, family and caregiving.

The rows live in the database, and the repo copy is `data/worksheets.json`.
The two are kept in step by hand: edit the JSON, run
`node tests/worksheets-fixture/check.mjs`, regenerate `documents/`, then apply
the SQL from `python3 tools/worksheets_sql.py <slug>` (an upsert on `slug`, so
an edited worksheet keeps its id and every member's saved answers). The 170
written for the site arrived in
`supabase/migrations/20260908150000_worksheets_library.sql`, which was made the
same way.

Tags are a fixed vocabulary, listed in the check, so the library's filters stay
tidy. Worksheets on grief, loss, trauma and panic end their intro with the
988 line, and the check refuses one that does not.

## Self-assessment quizzes (free with an account)

`site/quiz.html` renders each quiz from the `quizzes` table and its questions
from `quiz_questions`; `submit_quiz` scores the answers server-side, picks the
matching row in `quiz_bands`, and records the attempt in `quiz_attempts`, so a
member's history follows them across devices.

The library holds **312 quizzes** at `min_level = 2`. Sixty-two were imported
from the original Word documents; the other 250 were written for the site,
twenty-five in each of ten themes: anxiety and worry; mood, energy and
motivation; stress, burnout and work; sleep, rest and the body; relationships
and communication; boundaries, assertiveness and people-pleasing; self-esteem,
self-compassion and the inner critic; habits, focus and digital life; emotion
regulation, anger and coping; and meaning, values, life transitions, grief and
change.

Each of the 250 is five questions of four options scored 4, 3, 2, 1, where 4
is always the more settled or resourced answer, and four result bands that
together cover every score from 0 to 20. A band names what the score suggests
in plain words, normalizes it, and offers one small next step; it never grades
the member or diagnoses anything (the page carries the "not a diagnosis"
notice, so the copy does not repeat it). Quizzes on grief, loss, trauma, panic
and low mood point to the 988 line in their lowest band.

The rows live in the database, and the repo copy is `data/quizzes.txt` (the
pipe-delimited format described in the README). The two are kept in step by
hand: edit the text file, run `node tests/quizzes-fixture/check.mjs`,
regenerate `documents/`, then apply the SQL from
`python3 tools/quizzes_sql.py <slug>` (an upsert on `slug`, so an edited quiz
keeps its id and every member's favorites, progress and past attempts; its
questions and bands are replaced). The 250 written for the site arrived in
`supabase/migrations/20260909010000_more_quizzes.sql`, which was made the same
way.

Tags are a fixed vocabulary, listed in the check, so the library's filters stay
tidy. The sixty-two imported quizzes keep their original free-form tags and
looser shape; the check lists them as legacy.

## Mental health trivia (free with an account)

`site/trivia.html` is where members play **150 mental health trivia
quizzes** — ten multiple-choice questions each, 1,500 questions in all, across
fifteen topics (anxiety and worry; mood and depression; stress and burnout;
sleep and rest; mindfulness and meditation; the brain and emotions;
relationships and communication; self-esteem and self-compassion; grief, loss
and change; trauma and resilience; habits, motivation and change; therapy and
how it works; history and science of psychology; myths, stigma and mental
health literacy; everyday wellbeing). Each topic has four easy, three medium
and three hard quizzes.

A quiz is played one question at a time. Every answer is marked straight away
with a one- or two-sentence explanation, so a wrong guess still teaches
something, and the score at the end comes with the full answer key. Options are
shuffled on every play, so a replay is still a fair test. The keyboard works
too: 1–4 to answer, Enter for the next question.

The trivia asks about mental health as a *subject* — its science, history,
terms and techniques — and never about the player. No score is framed as
saying anything about the person, and `tests/trivia-fixture/check.mjs` fails
the build if the copy addresses the player's own health, uses retired phrasings
such as "committed suicide", or slips into UK spelling.

Like the discovery tools, the quizzes live in the site rather than the database
(in code a quiz is still a "set": `SETS`, `set_id`, `trivia-sets.js`):

| File | What it holds |
|---|---|
| `site/assets/trivia-sets.js` | The 150 quizzes as data. Each has a stable v5 UUID derived from its slug. |
| `site/assets/trivia.js` | The pure parts: shuffling, scoring, the score bands. No imports, so it can be tested without Supabase. |
| `site/trivia.html` | The index (search, topic, difficulty and played/perfect filters, best scores) and the play page (`?slug=`). |
| `supabase/migrations/20260908120000_trivia_scores.sql` | The `trivia_scores` table and `record_trivia_score()`, so best scores follow a member across devices. |
| `supabase/migrations/20260909020000_trivia_basic.sql` | Moved trivia from level 3 to level 2 (the write policies on `trivia_scores`); every member is level 3 now. |

How access is decided: the page checks `my_access()` and shows a "needs a
member account" notice below level 2 (a visitor or a therapist account), and
`explore.html` lists every quiz at `min_level = 2` so it
locks like any catalog row. Because `site/` is public, the question file itself
is readable by anyone who fetches it, as with Pip's downloads — the gate is on
the experience and the score-keeping, not on the text of the questions. The
`trivia_scores` policies are the real lock on the database side: only a member
at level 2 or above can write a score.

Scores: the page always keeps best scores in the browser
(`localStorage`, key `tg.trivia.<slug>`) and, once the migration has been
applied, also in `trivia_scores`, merging the two. Until the migration is
applied the table read fails quietly and the browser copy is all there is.
Started / Completed goes to `item_progress` with `item_type = 'trivia'`, and
favorites and "save for later" work like every other activity, so trivia quizzes
show on the dashboard and under the library's member views.

To add a quiz, append an entry to `trivia-sets.js`, give it an id with
`uuid5(NAMESPACE_URL, 'https://theraglee.com/trivia/<slug>')`, and run the
check. Never change an id once it has shipped.

## Mandalas: print or color online

`site/mandalas.html` is the coloring page (free with a member account). The gallery shows the 282
mandalas from the `mandalas` table (12 from launch, 188 added in
`20260909000000_more_mandalas.sql`, and 42 shaped ones added in
`20260924180000_shaped_mandalas.sql`, 12 more animals in
`20260924190000_more_animal_mandalas.sql`, 12 more plants in
`20260925020000_more_plant_mandalas.sql`, 12 more symbols in
`20260925040000_more_symbol_mandalas.sql`, and two more a day since, starting
with `20260925181000_mandalas_2026_09_25.sql`), with filters for All, Round, Animals,
Plants and Symbols; each card has **Color online** (opens
`?slug=`) and **Print**, which prints that one figure blank on a single page.
**Print all (blank)** prints the whole set, one per page.

The coloring page is one-touch: pick a color, tap a shape, and it fills. There
is an eraser, **Whole ring** (one tap colors every matching shape in that
ring), undo, start over, **Print** (prints the colored figure) and **Save
picture** (a PNG made in the browser). Nothing is a number to look up; the
shapes are the guide.

| File | What it holds |
|---|---|
| `site/assets/mandala.js` | Draws a figure from its `seed`. Every closed shape, including the band between two rings, is a region with a stable `data-i` index and a ring group in `data-g`. `colorable()` gives hand-drawn SVG in the `svg` column the same treatment. |
| `site/assets/mandala-shapes.js` | The outlines a shaped mandala is drawn inside (a butterfly, an owl, a fox, a tulip, a rose, a heart, a snowflake; 43 in all). Each is a list of parts: `back` and `front` parts are plain colorable shapes (legs, a stem, eyes), and the `pattern` parts are filled with the mandala's rings, centered on the shape's `heart`. A row's `shape` column names one; null is a round mandala. |
| `supabase/migrations/20260924180000_shaped_mandalas.sql` | The `shape` column, the 42 shaped rows, and `shared_mandala_coloring()` returning the shape. |
| `site/assets/coloring.js` | The coloring itself: the palette, the tap handler, whole-ring fills, undo, PNG export. Works on any SVG whose shapes carry `.rg` and `data-i`. |
| `supabase/migrations/20260908170000_mandala_colorings.sql` | The `mandala_colorings` table, so a half-finished coloring follows a member across devices. |
| `supabase/migrations/20260908230000_mandala_sharing.sql` | `share_token` on `mandala_colorings` and the three sharing functions. |

A coloring is a JSON object `{ "<region index>": "#rrggbb" }`. The page always
keeps it in the browser (`localStorage`, key `tg.mandala.<slug>`) and, once the
migration has been applied, also in `mandala_colorings`; whichever copy is
newer is the one shown. Until the migration is applied the table read fails
quietly and the browser copy is all there is. Started / Completed (all shapes
colored) goes to `item_progress` with `item_type = 'mandala'`, and the favorite
button works like every other activity.

Sharing: **Share** on the coloring page mints a link,
`mandalas.html?share=<token>`, that shows the colored figure to anyone, signed
in or not, with nothing about who colored it. The token sits on the member's
`mandala_colorings` row (`share_mandala_coloring()` mints or returns it,
`unshare_mandala_coloring()` clears it, and every copy of the link stops
working). `shared_mandala_coloring(token)` is the one public read: it runs as
the definer, because the `mandalas` table is Premium-only, and returns only the
title, the seed or SVG, and the fills. On phones the dialog also offers the
browser's own share sheet with the picture attached.

New shaped mandalas arrive two a day; `docs/mandalas.md` has the routine, how
to draw an outline, and `tools/mandala_check.mjs`, which checks new figures in
a browser.

Because the figure is drawn from its seed, changing `mandala.js` changes what
every member sees and can move the region indexes a saved coloring points at.
Treat the drawing order in `mandala()` as a data contract, and the outlines in
`mandala-shapes.js` too: add a new outline rather than reshaping one a row
uses. `node tests/mandala-fixture/check.mjs` fails if any shipped figure draws
differently. In a shaped mandala, only pattern shapes that clearly show inside
the outline (and not under an eye or an ear) become regions, so every region
can be tapped and a coloring can reach Completed.

## The desktop pet

`site/pet.html` is where members download **Pip**, a small desktop
companion. Signed-out visitors (and therapist accounts) get a "comes with a
free account" notice on the same page instead; the dashboard tile that leads
there is flagged `ownGate` so it opens the page rather than the membership page.

The apps themselves are built from source in [`pet/`](../pet/README.md) — Swift
for the Mac, C# for Windows — and the two downloads are checked into
`site/downloads/`, which Vercel publishes with the rest of the site.

Because `site/` is public, those two URLs are reachable by anyone who has them.
The membership gate is a courtesy, not a lock. Making it a real one would mean
serving the files from Supabase Storage behind a signed URL issued only to
members at level 2 or above.

## Admin

Sign in with **scanchol@hotmail.com** (on the member sign-in page) and you are
made an administrator automatically. The header then carries **Practice** and
**Admin** links, so the account can open the member dashboard, the practice
dashboard and `/admin.html`, which offers:

- memberships: everyone with an account, and a live count of the members who
  have Theraglee Match Mode switched on (`profiles.visible_to_therapists` with
  `role = 'member'`, the same test as `member_opted_in()`). The count is taken
  again whenever Supabase Realtime reports a change to a profile
  (`20261015170000_profiles_realtime.sql` adds `profiles` to the
  `supabase_realtime` publication; row-level security decides what the
  listener hears), every 30 seconds as a fallback, and when the tab comes
  back into view. The status filter can also show just those members.
- the therapist license verification queue
- Stripe price IDs, the platform fee, and the on/off switches for payments,
  sales tax and session payments
- content: **What members are using**, one card per feature (journal, mood
  tracker, self-discovery tools, quizzes, worksheets, checklists, challenges,
  articles, mandalas, trivia, desktop pet, Mental Health Goals, playlists, the
  local resource map, the Today tab, favorites, the therapist directory, Match
  Mode, tracking numbers and the Sunday tool email) with uses and members in
  a chosen window (7 days to a year), the all-time figures and the last use.
  `admin_feature_usage()` (`20261021190000_admin_feature_usage.sql`, trimmed
  of session payments and AssignRemind, neither in use, by
  `20261021220000_admin_feature_usage_trim.sql`, and leaving out every row by
  an admin account by `20261021230000_admin_feature_usage_no_admins.sql`)
  counts them as the table owner,
  since every activity table is locked to its own member's rows, and says
  what counts as a use of each; `site/assets/admin-usage.js` draws the cards.
  Features with no table of their own (the pet page and its download buttons,
  a playlist opened, a resource-map search, each dashboard tab opened) write a
  row to `activity_log` through `logActivity()`, so their numbers start from
  the day that shipped. `tests/admin-usage/check.mjs` holds the list to the
  showcase strip, so a new feature card has to be counted here too.
- content counts
- **Google Analytics** tab: the GA4 measurement id, property id and the
  switch that loads Google's tag on every page, then the property's reports
  (people now, the headline numbers against the window before, people per
  day, pages, channels, devices) read by the `google-analytics` Edge Function
  with a service account. The switch starts off, and stays off until the
  privacy policy says the site uses Google Analytics.
  [`google-analytics.md`](google-analytics.md) is the guide.

## Privacy Policy and Terms of Service

`site/privacy.html` and `site/terms.html`, served at `/privacy` and `/terms`.
How they are kept current, what they assert about the site, and what still
needs filling in is written up in [`legal-pages.md`](legal-pages.md).

## Your data: the download on the Privacy tab

**Download my data** on `account.html#privacy` saves `theraglee-my-data.html`,
a readable page that opens in any browser and prints cleanly: the profile in
words (membership, billing, Match Mode and what therapists see), every journal
entry, the mood log as a table with the factor names from
`assets/mood-patterns.js`, quiz results, each worksheet's answers next to its
question, challenges with the days ticked off, and the Goals & tracking rows
(quests, milestones, steps done, What helped notes and the older goals) with
step keys turned back into sentences by `assets/quest-paths.js`. The link under
the button saves the same rows as `theraglee-my-data.json` for anyone who wants
a copy a program can read. Both are built in `site/assets/my-data.js`, in the
browser, from the member's own rows only.

## Safety

The crisis banner (988) is on every page, and every page carries the
"not medical advice, not a diagnosis" disclaimer. Quiz results are always
framed as self-reflection, never as findings.


## Assign Remind is moving out

Assign Remind is the only part of Theraglee that handles a clinician's patient
information, so it is moving to its own HIPAA-covered project at
assignremind.com rather than putting the whole site behind ~$1,000/month of
compliance infrastructure.

It is **no longer reachable from Theraglee**: the practice dashboard tab, its
Home benefit card and the `assign()` view have been removed, so the professional
side has no entry point here. `site/assets/assignremind.js` and the client-facing
`site/my-assignments.html` stay in the repo so nothing has to be rebuilt later,
but `site/.vercelignore` keeps both out of the deployment, so
`/assets/assignremind.js` and `/my-assignments.html` answer 404 on the live site
(a client's old personal link no longer opens anything). To publish them again,
delete those two lines. The database gate behind it is unchanged — the database
refuses to accept a client record, and the reminder scheduler is switched off.
That is deliberate — a warning someone can click past is not adequate protection
against a real patient record landing on infrastructure with no BAA behind it.

The standalone build is in the `AssignRemind` folder next to this one, with a
runbook. To lift the gate on Theraglee (only appropriate for non-PHI use):

```sql
update app_config set value = 'live' where key = 'assignremind_status';
```
