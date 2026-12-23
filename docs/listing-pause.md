# "I'm full": pausing new clients

A therapist whose caseload is full flips **I'm full** in the top-right corner
of the practice dashboard, on every tab (`fullSwitch()` in
`site/therapist-dashboard.html`; it sat on the Membership tab until 2026-12-20
and at the top of the Home tab until 2026-12-23). Under the switch, a circled
"i" with "Caseload full? Flip this on." opens the explanation on hover or
click, the way "How Theraglee Match Mode works" does on the member dashboard;
while the switch is on it reads "Full since <date>." instead.
The `listing-pause` Edge Function is the only thing that writes
`therapist_profiles.paused_at` (the `therapist_guard` trigger freezes the
column for the browser); `listingPausePlan` in
`supabase/functions/_shared/billing.ts` is the decision, and
`node tests/billing-logic/check.mjs` covers it.

## What changes while it is on

- **Theraglee Match Mode pauses.** `member_discovery` shows the therapist only
  the members they have already written to, so `note_match_sightings()` sights
  nobody new, and the "therapist sends outreach" policy refuses new outreach
  but lets them write back to a member who has replied. Replies arrive as
  before. (`20261215120000_listing_pause_match_mode_only.sql`.)
- **The directory says so.** `therapist_directory.not_accepting` is true, and
  the directory card (`site/therapists.html`) and the public profile
  (`site/therapist.html`) show the gray "Full · not accepting new clients"
  pill. The listing stays in the directory and in search, its contact form
  and session checkout still work, and its Theraglee number keeps forwarding.
- **No first match for a founding therapist.** `founding_first_matches()`
  skips a paused listing, so a founding therapist's first match, and with it
  their first charge, cannot arrive while they are full.

## What does not change

- `published`: the live rule is verified plus an active membership
  (`listing_can_go_live(user_id, verification)`), as in
  `20261007120000_drop_identity_check.sql`. `paused_at` plays no part.
- **Billing.** The membership keeps charging as before; the clinician library
  and the rest of the dashboard are what it pays for. A founding rate is
  untouched. The function never calls Stripe.

Flipping the switch off clears `paused_at`; the pill comes off and Match Mode
resumes the same moment.

## History

`20261214120000_listing_pause.sql` first made a paused listing leave the
directory and paused Stripe collection. The owner changed that the next day;
`20261215120000_listing_pause_match_mode_only.sql` is the rule now.
