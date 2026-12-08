# Psychiatrists on Theraglee

A psychiatrist is a medical doctor (MD or DO) who can prescribe medication. Since
`20261208180000_psychiatrists.sql` they list on Theraglee exactly as therapists
do, through the same door (`therapist-signup.html`, `therapist-login.html`,
`therapist-dashboard.html`), with the same membership, and every listing says
which it is. This page is the guide to what differs.

## The two keys

| Where | Column | Values | Meaning |
| --- | --- | --- | --- |
| A listing | `therapist_profiles.provider_type` | `therapist` (default), `psychiatrist` | What the listing is. `PROVIDER_TYPES` in `site/assets/lists.js` holds the keys, labels and one-line explanations. |
| A member | `profiles.match_provider` | `therapist`, `psychiatrist`, `both`, or null | Who the member wants to hear from, asked in the Match Mode window (`PROVIDERS` in `site/assets/match.js`). Null, for a member who answered before the question existed, means `therapist`. |

`match_fits()` checks the pair first: a member fits a listing only when their
answer is `both` or names the listing's `provider_type`. `member_discovery`
exposes the answer as `provider`, `therapist_directory` exposes
`provider_type`, and `search_therapists` takes `p_provider` to show only one
kind. `my_access()` returns `match_provider` with the other `match_*` columns;
keep it there when the function is next rewritten (see
`match-mode-consent.md`).

## Signing up

The sign-up form (`authPage()` in `site/assets/auth.js`) opens with an
"I am a" choice, Therapist or Psychiatrist. The answer is kept in
`localStorage` under `theraglee_provider` and sent as `provider_type` in the
account's sign-up metadata, and the profile form on the practice dashboard
preselects it. Nothing is stored on the listing until the profile is saved.

## The license

On the profile form's License section, "I am a" switches between two sets of
boxes:

- **Therapist**: the License type drop-down (`CREDENTIALS` in `lists.js`,
  which no longer offers the psychiatrist entries). Saved as both
  `license_type` and `credentials`.
- **Psychiatrist**: a Degree chip (MD or DO, saved as `credentials`, so the
  listing reads "Maria Delgado, MD") and a License type drop-down with one
  option per state ticked under Licensed in, built by
  `psychiatristLicenseType(degree, state)` from `PSYCHIATRIST_LICENSES` in
  `lists.js`: `"MD · Physician's and Surgeon's License · California"`. That
  string is saved as `license_type`. The help line names the board that issues
  it (`psychiatristBoard()`), the state medical board or, in the fourteen
  states that keep one, the separate osteopathic board for a DO.

`PSYCHIATRIST_LICENSES` has a row for every state and DC: what the board calls
the license an MD and a DO hold, the board, and the osteopathic board where
there is one. Keep the names as the boards print them.

## Verification

`state_boards` has a `medical` row for every state: the state medical board's
public lookup, with the separate osteopathic board named in `notes` where
there is one. `boardFor()` in `supabase/functions/_shared/license.ts` sends a
license that `isMedicalLicense()` recognizes (`"MD · …"`, `"DO · …"`, or the
old `"MD (Psychiatrist)"` / `"DO (Psychiatrist)"`) to that row, falling back
to `behavioral_health` if a state ever lacks one; the admin queue
(`site/admin.html`) makes the same choice with `isPsychiatristLicense()` from
`lists.js`. None of the medical rows is automatable: an administrator confirms
by hand, as for the counselor boards. `tests/license-logic/check.mjs` covers
the choice.

The queue's feed is `admin_pending_therapists()`
(`supabase/migrations/20261208200000_admin_pending_therapists.sql`): the whole
`therapist_profiles` row, pending first, so `provider_type` is in it and a
psychiatrist's card carries the `.badge.provider` pill next to the license.

Every medical `verify_url` was requested on 2026-12-08. Some boards refuse
automated requests (Arizona, Massachusetts, Nevada, New Mexico, Oklahoma's
osteopathic board); for those the URL is the board's own site and the note
says which link to use.

## Where it shows

- The public profile (`site/therapist.html`) and every directory card
  (`site/therapists.html`, the county pages from `tools/build_seo_pages.py`)
  carry a `.badge.provider` pill, "Therapist" or "Psychiatrist": the brand's
  deep green with the serif italic the headings use (`site/assets/styles.css`).
  The profile's verified line says "state medical board" for a psychiatrist.
- The directory has a "Looking for" filter: Either, Therapists, Psychiatrists.
- The practice dashboard's member cards show "Wants: A psychiatrist", the
  Match Mode line reads "looking for a psychiatrist", and the header badge
  says Psychiatrist membership.
- The inbox (`site/assets/inbox.js`) names each thread's professional by kind.
- Every page that explained Match Mode or the directory to members or
  therapists now says therapists and psychiatrists: the landing page, pricing,
  account, dashboard, `match-mode.html`, the three For Therapists pages, the
  footer, the feature showcase, the sign-in and sign-up pages, and the privacy
  and terms pages (which say that "therapist" there includes psychiatrists).

## What never changed

A psychiatrist listing is still a `therapist_profiles` row with `role =
'therapist'` on the account, the same membership and billing, the same
tracking number and resource library, and the same Match Mode rules on age,
gender, topics, who the sessions are for, insurance and location. The old
`"MD (Psychiatrist)"` and `"DO (Psychiatrist)"` license types were folded into
`provider_type = 'psychiatrist'` with MD or DO as the credential by the
migration.

`node tests/match-mode/check.mjs` guards the keys and the medical board rows.
