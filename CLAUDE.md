# Theraglee — repo conventions

## Write in US English

Theraglee is a US site. Everything written here — page copy, UI labels, code
comments, CSS class names, docs — uses US spelling:

| Use | Not |
| --- | --- |
| color, coloring | colour, colouring |
| behavior, behavioral | behaviour, behavioural |
| license (noun and verb) | licence |
| favorite, favorites | favourite, favourites |
| counseling | counselling |
| personalized | personalised |
| judgment | judgement |
| center, centered | centre, centred |
| canceled, canceling | cancelled, cancelling |
| gray | grey |
| labeled | labelled |
| program | programme |
| practice (noun and verb) | practise |

Two deliberate exceptions, both stored values rather than words on a page:

- `ar_assignments.state` is `'cancelled'`, with a `cancelled_at` column, and
  Stripe returns `?checkout=cancelled`. These are a data contract — do not
  rename them. Only the labels a member reads use `Canceled`.
- `.badge.grey` remains in `site/assets/styles.css` and `brand/theraglee.css`
  as an alias of `.badge.gray`, so markup published before the switch still
  renders. Write `.gray` in new markup.

## Member accounts are free, and everything is included

Since December 19, 2026 there are no Basic or Premium plans: a registered
member account (`signup.html`, no card) opens every member feature, and nothing
on the member side goes through Stripe. `level_for()` gives every non-therapist
account level 3 (`supabase/migrations/20261219180000_members_free.sql`);
`stripe-checkout` refuses the member plans (`forSale()` in
`supabase/functions/_shared/billing.ts`). Never add a price, a paid tier or a
checkout to a member page, and never make member content depend on
`profiles.tier`. Content rows keep `min_level`, which only says whether a piece
needs an account. Therapist membership is unchanged: separate account, one
flat price, billed through Stripe from the practice dashboard. `docs/site.md`
("Membership") is the guide.

## Every member page uses the Today look

The dashboard's Today tab sets the style: a soft green `.zone` panel with a
large heading and one muted line (`.zone-head`), white `.card`s inside, small
`.kicker` labels and `.badge` pills, all in `site/assets/styles.css`. Every
dashboard tab and every new member page or tab follows it. `docs/design.md`
is the guide.

## `documents/` is generated

Never hand-edit `documents/`. It is built from `data/` by the generator:

```bash
python3 tools/build_documents.py
```

Change `tools/build_documents.py` (or the source rows in `data/`), then re-run
it and commit the regenerated output.

## The search landing pages are generated

`site/tools/`, `site/articles/` (including the topic hubs under
`site/articles/topics/`), `site/challenges/`, `site/checklists/`,
`site/discover/`, `site/sitemap.xml` and `site/llms.txt` are built from
`data/seo-pages.json`, `data/articles.json`, `data/challenges.json`,
`data/checklists.json`, `data/journal-prompts.txt` and
`site/assets/discover-tools.js`, and the FAQ structured data on
`site/index.html` and `site/for-therapists.html` is rebuilt from the questions
visible on those pages. Never hand-edit that output:

```bash
python3 tools/build_seo_pages.py
```

`node tests/seo-pages/check.mjs` guards it. Every public page carries a
canonical, a description under 160 characters and the share image
`site/assets/social-card.png` (drawn by `python3 tools/social_card.py`);
pages that only forward or hold member tools say `noindex`. `docs/seo.md` is
the guide to the build and `docs/seo-plan.md` to the strategy.

The free tool list the Sunday email draws from is generated too, from the
browser's own copy in `site/assets/discover-tools.js`:

```bash
node tools/discover_tools_sql.mjs
```

`docs/weekly-tool-email.md` is the guide.

Therapist profiles are indexed at `therapist.html?slug=<slug>`, the address
every link uses: the page writes that canonical itself, and the
`sitemap-therapists` Edge Function serves the list of profiles as
`/sitemap-therapists.xml` (a rewrite in `site/vercel.json`, named in
`site/robots.txt`). `node tests/sitemap-therapists/check.mjs` guards it; the
"Therapist profiles" section of `docs/seo.md` is the guide.

## The desktop pet download is built on a Mac, by `build.sh`

`site/downloads/Pip-mac.zip` is what members download from `/pet`. It is
always the output of `pet/mac/build.sh` (which targets macOS 12, builds a
universal binary, and zips with `ditto` so the execute bit survives), never a
hand-compiled `pet.swift` zipped some other way. `node tests/pet-mac-zip/check.mjs`
guards this; `pet/README.md` is the guide.

## `site/` is deployed verbatim

A push to the default branch deploys `site/` via Vercel, and every file in it is
publicly readable. Documentation belongs in `docs/`, never in `site/`.

## `supabase/` is the source of truth for the backend

The Stripe Edge Functions live in `supabase/functions/` and their schema changes
in `supabase/migrations/`. Change them here, run
`node tests/billing-logic/check.mjs`, `node tests/founding-billing/check.mjs` and
`node tests/founding-signup/check.mjs`, and deploy with the Supabase CLI — never
edit a function in the Supabase Dashboard, or the next deploy will overwrite it.
`docs/stripe.md` is the guide.

## The sign-in emails are Supabase templates, kept in `supabase/templates/`

The confirmation and password-reset emails are sent by Supabase Auth from the
templates in its dashboard, not by code in this repo. The repo's copy of the
reset template is `supabase/templates/recovery.html`, named in
`supabase/config.toml`; change it there, then paste it into the dashboard by
hand (never `supabase config push`, which would overwrite the live auth
settings). The link in it must stay `{{ .ConfirmationURL }}`, and it lands on
`site/reset-password.html`. `docs/auth-emails.md` is the guide.

## Psychiatrists list through the therapist door, and every listing says which it is

A listing is a therapist or a psychiatrist (`therapist_profiles.provider_type`),
and a member switching on Match Mode says which they want to hear from
(`profiles.match_provider`: `therapist`, `psychiatrist` or `both`);
`match_fits()` honors it first. The keys live in `PROVIDER_TYPES`
(`site/assets/lists.js`) and `PROVIDERS` (`site/assets/match.js`) and must
match the checks in `supabase/migrations/20261208180000_psychiatrists.sql`.
A psychiatrist's license type is built from `PSYCHIATRIST_LICENSES` in
`lists.js` ("MD · Physician License · Texas") and verified against the state's
`medical` row in `state_boards`; keep a row for every state. Every profile and
directory card carries the `.badge.provider` pill. `node tests/match-mode/check.mjs`
guards this; `docs/psychiatrists.md` is the guide.

## Tracking numbers forward through Twilio

A verified therapist's profile shows a Theraglee number
(`therapist_profiles.proxy_phone`). The `twilio-numbers` Edge Function buys it
from Twilio the moment the listing goes live (a trigger asks, with the shared
key in `app_secrets.twilio_hook_key`) and releases it on an administrator's
click; the `twilio-voice` Edge Function forwards its calls to the therapist's
real number and keeps each one in `therapist_calls`, the caller masked to four
digits. The decisions live in `supabase/functions/_shared/twilio.ts`;
`node tests/twilio-voice/check.mjs` guards them. `docs/phone-numbers.md` is
the guide.

## "I'm full" pauses Match Mode, not the listing or the bill

A therapist flips **I'm full** in the top-right corner of the practice dashboard.
Only the `listing-pause` Edge Function writes `therapist_profiles.paused_at`
(the guard trigger freezes it for the browser). While it is set, Theraglee
Match Mode shows them nobody new (`member_discovery`, the outreach policy,
`founding_first_matches()`), and the directory shows "Full · not accepting new
clients" (`therapist_directory.not_accepting`). The listing stays published,
conversations already under way stay open, the phone number keeps forwarding,
and the membership keeps billing: never make the switch hide the listing or
touch Stripe, and never let the browser or a migration set `paused_at` on its
own. `node tests/billing-logic/check.mjs` guards the decision;
`docs/listing-pause.md` is the guide.

## Checklists: the daily run is paused

**Paused on 2026-12-13 at the owner's request. Do not add new checklists until
they ask to resume.** The scheduled routine ("Theraglee daily checklists") is
switched off, and the library stands at the checklists it already has. The rules
below still govern any checklist that is written once the owner resumes.

Every checklist carries a description — one or two sentences on what that
checklist is designed to accomplish — and two new ones on new themes were added
every day, never repeating a list the library already has. The repo copy is
`data/checklists.json`; check it with `node tests/checklists-fixture/check.mjs`,
generate the SQL with `python3 tools/checklists_sql.py`, and follow
`docs/checklists.md` for the daily routine and the writing rules.

## Challenges are themed, and two new themes arrive every day

A challenge is a theme ("Fostering Gratitude") with 365 daily to-dos, one for
every day of a year; the member picks how many days it runs (7 to 365). Never
name one for a number of days, and never mention streaks. The repo copy
is `data/challenges.json`; check it with `node tests/challenges-fixture/check.mjs`,
generate the SQL with `python3 tools/challenges_sql.py`, load it in re-runnable
pieces and check the database against the repo with
`python3 tools/challenges_sync.py`, and follow
`docs/challenges.md` for the daily routine and the writing rules.

## Articles are free, and five arrive every day

Every article is `min_level = 0` (the database enforces it). The repo copy is
`data/articles.json`; check it with `node tests/articles-fixture/check.mjs`,
generate the SQL with `python3 tools/articles_sql.py`, and follow
`docs/articles.md` for the daily routine and the writing rules. Every article
carries a free public domain photo (`photo` in the JSON, a 1200x630 JPEG under
`site/assets/articles/`), found with `python3 tools/article_photos.py`, CC0 or
Public Domain Mark only, never used twice, and credited under the picture.

The one exception is the house photos in `data/fallback-photos.json`, which may
appear on more than one article. A day's articles are never held back for want
of a picture: when a search finds nothing free and unused, or Openverse is
unreachable or its allowance is spent, run
`python3 tools/article_photos.py --fallback <slug>` and publish. Prefer a fresh
photo every time and treat a house photo as the fallback it is, but publishing
five articles with a repeated picture beats publishing none.
`node tests/articles-fixture/check.mjs` allows a repeat only for those sources
and still refuses every other duplicate.

## Mandalas grow by two a day, and a shipped figure never changes

A mandala is drawn in the browser from its `seed` and, for a shaped one, the
outline named by `shape` in `site/assets/mandala-shapes.js`. A saved coloring
points at region indexes, so never change `site/assets/mandala.js`'s drawing,
an outline a row uses, or a row's seed or shape; add a new outline instead.
`node tests/mandala-fixture/check.mjs` guards this, and
`node tools/mandala_check.mjs` checks new figures in a browser. Two new ones
in animal or plant shapes arrive every day; follow `docs/mandalas.md` for the
routine and for how to draw an outline. Merge before applying the migration,
never the other way round.

## Playlists are a mood, then a genre, then forty songs

The Playlists tab on the dashboard (`site/assets/playlists-ui.js`) draws its
lists from `site/assets/playlists.js`: ten genres by ten moods, forty songs
each, every one on Apple Music and Spotify, none repeated within a genre.
Each list is a public playlist in Theraglee's Spotify account, made by
`node tools/spotify_playlists.mjs` and played on the page; the playlist's
id sits in the list's `spotify` field. `node tests/playlists-fixture/check.mjs`
guards this. `docs/playlists.md` is the guide.

## Mood factors are a data contract

The Mood tab on the dashboard stores its nine 1 to 10 factors, the weather, and
a 1 to 10 rating of how the weather affected the member in `mood_logs`. The weather keys in `site/assets/mood-patterns.js` must match the
check in the migration; `node tests/mood-patterns/check.mjs` guards this.
`docs/mood.md` is the guide.

## Mental Health Goals is general wellness, and its keys are a data contract

The Mental Health Goals tab on the dashboard (`dashboard.html#goals`,
drawn by `site/assets/goals-ui.js`; `site/goals.html` forwards there) is three
levels: a goal in the member's words, the
milestone they are working on, and today's stepping stones, with the trail map
from `site/assets/quest-scene.js` beside them. The stepping stones come from
`site/assets/quest-paths.js`; `site/assets/quest-goals.js` matches a typed goal
to a theme, milestones and stones **in the browser, by word lists, never AI or
the network**. Value, category, minute and scene keys must match the checks in
`supabase/migrations/20260927190000_quest_maps.sql`, milestones live in
`20261003120000_quest_milestones.sql`, and a shipped action key never changes.
Nothing on it screens, scores, diagnoses or mentions streaks; a milestone is
reached when the member says so; and the wellness note stays on every screen.
`node tests/quest-paths/check.mjs` guards this. `docs/quest-map.md` is the guide.

## The goal library grows by twenty a week

`site/assets/quest-goal-library.js` is the list of common goals the Goals &
tracking page recognizes and offers under **Browse common goals**: a hundred
to start, and twenty new ones every week, each with the words that make it
match and, for a kind of goal with enough of them, a milestone set. Never add a
theme there (that is a database change) and never change a shipped key.
`node tests/quest-paths/check.mjs` checks every goal matches its theme and set
and that each week added at least twenty. `docs/goal-library.md` is the guide.

## Google Analytics stays within what the privacy policy says

The admin screen's Google Analytics tab (`site/assets/admin-analytics.js`)
keeps the GA4 ids in `app_config` and reads the property's reports through
the `google-analytics` Edge Function, whose decisions live in
`supabase/functions/_shared/analytics.ts`. The tag itself
(`site/assets/analytics-tag.js`) loads on a page only when the tab's switch
is on, never for an administrator, and never for a browser that sends Global
Privacy Control or Do Not Track, and runs with every advertising feature
off. `site/privacy.html` (the short version and sections 2, 5, 6 and 10)
describes exactly that, effective December 12, 2026; the tag never does more
than the policy says, and the switch stays off until the policy's effective
date. Never turn the switch on from code or a migration, and never turn on
Google signals or data sharing in Google Analytics.
`node tests/google-analytics/check.mjs` guards this; `docs/google-analytics.md`
is the guide.
