# Stripe at Theraglee

This is the guide to everything money-related on the site: what Stripe does for
Theraglee, where the code lives, and the step-by-step to switch it on.

If you only read one thing, read **Switching it on**, in order. Nothing charges
anyone until the last step.

## What Stripe does for Theraglee

| Stripe product | What it does here | Where |
|---|---|---|
| **Billing + Payments** | The Basic, Premium and Therapist memberships. Stripe's hosted Checkout page takes the card, Stripe bills it every month or year, and the member manages or cancels from Stripe's hosted billing portal. Deleting the account ends the membership too. | `stripe-checkout`, `stripe-portal`, `stripe-webhook`, `delete-account` |
| **Tax** | Works out and collects US sales tax on memberships, state by state, once you tell Stripe where you are registered. | `stripe-checkout` (`stripe_tax_enabled` switch) |
| **Radar** | Stripe's fraud screening on every card. Runs on its own; rules live in the Dashboard. Early warnings and disputes are written to `billing_alerts`. | `stripe-webhook` |
| **Connect** | A client pays a verified therapist for a session from the therapist's profile. Theraglee keeps a percentage and Stripe pays the rest into the therapist's own bank account. | `stripe-connect`, `stripe-session-checkout`, `stripe-webhook` |

The plan behind these choices came from Stripe's own integration planner, run
with Theraglee's description. In its words: web, not mobile; hosted Checkout
rather than a custom form; flat-rate prices; freemium (a free tier with no card,
paid tiers above it); the Customer Portal for self-service; Smart Retries plus
Stripe's failed-payment emails for recovery; Stripe Tax with collection. That is
exactly the shape of what is built.

## Where the code lives

```
supabase/
  config.toml                       per-function settings for the Supabase CLI
  migrations/
    20260906230000_stripe_tax_identity_connect.sql
    20260925200000_admin_memberships_discount_codes.sql
    20261006120000_account_deletion.sql
    20261007120000_drop_identity_check.sql
  functions/
    _shared/
      billing.ts                    the pure decisions (which plan, which tier,
                                    fee maths) — tested by tests/billing-logic
      supabase.ts, stripe.ts, http.ts
    stripe-checkout/                member or therapist buys a membership
    stripe-portal/                  manage / cancel a membership
    stripe-webhook/                 Stripe tells us what happened; we update Postgres
    stripe-connect/                 therapist payout account
    stripe-session-checkout/        client pays a therapist
    admin-membership/               admin adds, changes and ends memberships;
                                    makes and applies discount codes
    stripe-redeem/                  a paying member enters a discount code
    delete-account/                 a member deletes their account; ends the
                                    membership, keeps the paid time
    founding-billing/               hourly: starts a founding therapist's
                                    billing when their first match arrives
site/
  assets/app.js                     startCheckout, openPortal, connectAction,
                                    startSessionPayment
  pricing.html, account.html        member side
  therapist-dashboard.html          therapist side (Membership tab)
  therapist.html                    "Pay for a session" button
  admin.html                        price IDs and the on/off switches;
                                    Memberships and Discount codes tabs
```

Until this change the three original functions existed only inside Supabase.
They are now in the repository, so a change is reviewed here first and deployed
from here.

Run the logic tests with:

```bash
node tests/billing-logic/check.mjs
node tests/founding-billing/check.mjs
node tests/founding-signup/check.mjs
```

The second runs the whole `founding-billing` function against fakes of
Stripe, Supabase and the email service; the third does the same for the
founding sign-up in `stripe-checkout` and `stripe-webhook`.

## How a membership flows

1. A signed-in member clicks a plan on `pricing.html`. The browser calls
   `stripe-checkout` with the plan and interval.
2. The function checks the account type matches the plan, finds (or creates)
   the member's Stripe customer, and creates a Checkout Session. If the member
   already has a live subscription it opens the billing portal's "change plan"
   flow instead, so nobody pays for two memberships.
3. Stripe hosts the payment page and sends the member back to `account.html`
   (or the therapist dashboard).
4. Stripe posts `checkout.session.completed` and the subscription events to
   `stripe-webhook`. The webhook checks the signature, re-reads the subscription
   from Stripe (so events arriving out of order cannot roll a member backwards),
   and updates `profiles`: tier, status, renewal date. For a therapist, a lapsed
   subscription also unpublishes the listing.
5. Access is decided by the database from those columns
   (`level_for()`), never by the browser.

Every event lands in `stripe_events`. A row is marked `processed_at` only after
its handler succeeds, so a delivery that failed is retried by Stripe rather than
being mistaken for a duplicate.

## What changed from the first version

The original integration was sound: hosted Checkout, the portal, a signed
webhook with an idempotency table. Reviewing it against Stripe's plan turned up
these gaps, all fixed in this change:

- **A failed webhook was lost.** The event was recorded *before* it was handled,
  so if the handler crashed, Stripe's retry was answered "duplicate" and the
  member never got their upgrade. Now the record is marked processed only on
  success.
- **A second checkout sold a second subscription.** A member with a live plan
  who clicked another plan would have ended up with two. They now go to the
  portal to switch.
- **Out-of-order events could downgrade someone.** The old subscription's
  `deleted` event arriving after the new one's `created` would have dropped the
  member to free. The webhook now re-reads the current subscription and ignores
  events for a subscription the member has moved on from.
- **The license checker's automatic path did nothing.** The Edge Functions write
  with Supabase's service role, and the publish guard treated that as "not an
  admin" and silently discarded the change. The guard now lets the service role
  through. (Service-role keys never leave the server.)
- **Return URLs were trusted.** Any origin the browser sent was used as the
  success URL. Only origins Theraglee owns are accepted now.
- **No tax, no idempotency keys, no customer address.** Added: Stripe Tax with
  address collection behind a switch, idempotency keys on every create call,
  `client_reference_id` and metadata on every object.
- **Payments could be started with the switch off.** The "Accept payments"
  switch was only checked in the browser. The function checks it too (admins
  are let through so you can test before opening the doors).

## Switching it on

Do these in order. Each step is a few minutes. Steps 1–6 get memberships
working; 7–9 add Tax, Radar and Connect.

### 0. Pick the right Stripe account

Theraglee bills from its own live Stripe account, **Theraglee**
(`acct_1UCo4FCq38pvaVwy`); everything in this guide was applied there on
2026-10-12. The **Theraglee sandbox** (`acct_1UCo4OCu7zPnDbem`) holds the
earlier test products, two test subscriptions and a test webhook, none of
which involve real money; the site no longer points at it. The AssignRemind
account and its sandbox are a separate business and have nothing of
Theraglee's in them. An object's ID shows which account made it: the ten
characters after the `1XXXXX` prefix (`Cq38pvaVwy` is live Theraglee,
`Cu7zPnDbem` its sandbox). The business name, statement descriptor and
support email on the live account are what members see on their card
statements.

Whichever account you use, do everything below in a **sandbox** first
(Dashboard → the account switcher → *Sandboxes*). A sandbox has its own keys
and its own webhook secrets; nothing in it is real money.

### 1. Apply the database migration

> **Done on 2026-09-06.** The migration is applied to the live project; only
> repeat this if you restore the database from an older backup.

Open the Supabase Dashboard → **SQL Editor**, paste the whole of
`supabase/migrations/20260906230000_stripe_tax_identity_connect.sql`, and run
it. It only adds columns, tables and switches — nothing is removed. (Or ask the
assistant to apply it for you.)

### 2. Deploy the six functions

> **Done on 2026-09-06.** The functions are deployed. Repeat this whenever the
> code in `supabase/functions/` changes. (`stripe-identity` was removed on
> 2026-10-07: delete it from the Supabase Dashboard → Edge Functions if it is
> still listed there, and apply `20261007120000_drop_identity_check.sql`.)

With the Supabase CLI installed and signed in:

```bash
supabase link --project-ref oekqzuguruyqkafsqhos
supabase functions deploy stripe-checkout stripe-portal stripe-webhook \
  stripe-connect stripe-session-checkout \
  admin-membership stripe-redeem delete-account founding-billing listing-pause
```

`supabase/config.toml` already carries the per-function settings (JWT checks
are done inside the functions, as before).

### 3. Set the secrets

Supabase Dashboard → **Edge Functions → Secrets**:

| Secret | Where it comes from |
|---|---|
| `STRIPE_SECRET_KEY` | Stripe Dashboard → Developers → API keys → *Secret key* (`sk_test_…` in a sandbox, `sk_live_…` live) |
| `STRIPE_WEBHOOK_SECRET` | Step 5, the first endpoint |
| `STRIPE_CONNECT_WEBHOOK_SECRET` | Step 5, the second endpoint (only needed for Connect) |
| `SITE_URL` | `https://theraglee.com` |
| `ALLOWED_ORIGINS` | Optional. Extra origins allowed to start a checkout, comma separated, for preview deployments. |

### 4. Create the products and paste the price IDs

Stripe Dashboard → **Product catalog → Add product**, six prices in three
products:

| Product | Prices | Tax code (Step 7) |
|---|---|---|
| Theraglee Basic | monthly, yearly | *Software as a service (SaaS) – personal use* (`txcd_10103000`) |
| Theraglee Premium | monthly, yearly | same |
| Theraglee Therapist membership | monthly, yearly | *Software as a service (SaaS) – business use* (`txcd_10103001`) |

Pick the plain *SaaS* codes, not the *SaaS – electronic download* ones
(`txcd_10103100` / `txcd_10103101`): those assume the buyer downloads an app,
and Theraglee runs in the browser.

Each price has an ID starting `price_`. Paste the six IDs into
`/admin.html` → **Stripe setup**, and check the shown prices in the same screen
match. Save.

#### The live IDs

Created on the live account on 2026-10-12. The same IDs are in `app_config`
(`/admin.html` → **Stripe setup**); if they ever differ, the admin screen wins.

| Plan | Product | Monthly | Yearly |
|---|---|---|---|
| Basic, $9 / $90 | `prod_VQOrDDQiXi99j0` | `price_1UPY4RCq38pvaVwyNoOTQfoc` | `price_1UPY4TCq38pvaVwyLwynUTCJ` |
| Premium, $19 / $190 | `prod_VQOsBs4DYJ1UvY` | `price_1UPY4VCq38pvaVwyzbuehXPR` | `price_1UPY4XCq38pvaVwyurLs5hHu` |
| Therapist, $29 / $290 | `prod_VQOsiNk5pHIru6` | `price_1UPY4aCq38pvaVwyEBjPoHmI` | `price_1UPY4cCq38pvaVwyD0sfDpp3` |

The founding rate, $20 a month, is `price_1UPY4dCq38pvaVwyu0i9KSuO` on
the Therapist product. Every price is tax-exclusive, so Stripe Tax adds tax on
top rather than carving it out of the amount.

#### The founding offer (optional)

**Free until the first member match, then $20/month locked in.** The standard
membership is $29/month. A founding therapist pays nothing until the first
member who matches their practice appears on their dashboard; only then does
billing begin, at the founding rate, for as long as the membership stays
continuously active. The rate is for the first 150 therapists whose
memberships go live, or anyone who joins before December 31, 2026, whichever
comes first. Founding members also get a Founding Member badge on their
profile and a direct line to the team.

**What a match is.** A match is a regular (non-therapist) member whose
pseudonymous Match Mode profile fits a therapist's listing and so appears on
that therapist's dashboard. It is not a guarantee that the member will
schedule a session. The site says so in the fine print and the first question
on `founding-members.html`, the email before the first charge says so
(`MATCH_MEANS` in `_shared/billing.ts`), and `founding_first_matches()` is
the rule itself: the member's account has the role `member` (never a
therapist's or an administrator's own account) and has the pseudonymous
profile the Match Mode window asks for, a pseudonym and every answer
(`match_profile_complete()`). A row with Match Mode on and nothing filled in
still shows on a dashboard, because `match_fits()` only rules members out,
but it has not matched anybody and never starts a therapist's billing.
Complimentary members are regular members and count.

How it works in Stripe:

- **Checkout** (`stripe-checkout`, interval `founding`) only saves a card: a
  Checkout Session in `setup` mode, card only, with the terms in the text
  above the Save button (`foundingCheckoutNote` in `_shared/billing.ts`).
  It shows no price, no number of free days and no date. A subscription
  checkout with a trial would say "730 days free, then $20.00 per month
  starting" a date two years out; Stripe writes those lines itself, they
  cannot be changed, and added text may not contradict them, so the
  founding checkout does not show the subscription at all. Nothing is
  charged. The parameter that keeps it to cards is `payment_method_types`,
  which is right for the API version the functions pin (`API_VERSION` in
  `_shared/stripe.ts`); from Stripe's 2026-09-30 version on it is
  `allowed_payment_method_types`, so change the two together.
- **The webhook starts the membership.** On `checkout.session.completed` for
  that session (`isFoundingSetup`), `startFoundingMembership` reads the saved
  card from the session's SetupIntent, makes it the customer's default, and
  creates the subscription on the founding price **trialing**, for as long
  as Stripe allows (`FOUNDING_TRIAL_DAYS`, two years), with a description
  Stripe's own pages show (`foundingSubscriptionDescription`). It is safe to
  run twice: a membership the customer already has on the founding price is
  synced, never doubled, and a failed step leaves the event unprocessed so
  Stripe delivers it again. The practice dashboard, back from checkout with
  `offer=founding`, waits up to twenty seconds for it.
  `node tests/founding-signup/check.mjs` runs both functions against fakes
  and guards the card-only checkout and the single start. Deploy
  `stripe-webhook` before `stripe-checkout`: the webhook must know what to do
  with a saved card before the checkout starts producing them.
- **The webhook** also marks the profile `founding_member` while a live
  subscription sits on the founding price (`subscriptionPatch`), and on
  `customer.subscription.trial_will_end` pushes the trial out again if the
  therapist still has no match, so the free period never runs out on its
  own. Add that event to the account endpoint (step 5 below).
- **`founding-billing`**, called by pg_cron every hour (at ten past), reads
  `founding_first_matches()`: founding therapists still in their free period
  whose live listing now has a matching member (a `match_sightings` row, or
  a Match Mode member who fits by the `member_discovery` rules; either way a
  regular member with a pseudonymous profile, as above). For each, in this
  order, it emails the therapist the date of their first charge,
  `FOUNDING_NOTICE_DAYS` (a week) from now, and records
  `profiles.first_match_notice_at`; only then moves the trial's end to that
  date; then records `profiles.first_match_at`. Stripe then bills the
  founding rate monthly from that day; the subscription stays on the price it
  started with, which is what locks the rate in. An administrator can run
  the check now by calling the function with their session.
- **No notice, no charge.** If the email cannot be sent (no address, the
  email service refuses it), nothing changes in Stripe and the next hourly
  run tries again. If the email went out but Stripe or the database failed
  afterwards, the next run finishes with the date the email gave
  (`foundingPromisedStart`) and sends no second email, unless that date is
  by then less than `FOUNDING_NOTICE_MIN_DAYS` (two days) away, in which case
  a fresh email and a fresh week come first. The first failure for an
  account writes a `billing_alerts` row of kind `founding_notice` and emails
  `app_config.admin_email`; the hourly retries then stay quiet, and the row
  is closed (`resolved_at`) when the job goes through.
  `node tests/founding-billing/check.mjs` runs the function against fakes
  and guards this order.
- **The Membership tab** shows "Free until your first match", then "Billing
  starts <date>" once the first match arrives, then "Active · founding
  rate"; the Home tab says so the day the match appears. The public profile
  and the directory card show the badge while `founding_member` is true.

Setting it up:

1. In the Dashboard, open **Theraglee Therapist membership** and add a third
   price: recurring, monthly, the discounted amount (for example $20).
2. Copy its price ID into `/admin.html` → **Stripe setup** → **The founding
   offer**. Fill in the amount shown on the site, the number of spots (blank
   for no limit) and the last day to join as `YYYY-MM-DD` (blank for no
   deadline). Tick **Offer the founding rate** and Save.
3. Deploy `founding-billing` (it is in the deploy line in step 4) and apply
   `20261023180000_founding_free_until_first_match.sql`, which adds the
   columns, the finder, the shared key and the hourly job, then
   `20261125090000_founding_match_definition_and_notice.sql`, which adds
   `first_match_notice_at` and `match_profile_complete()` and rewrites the
   finder to the definition of a match above. Apply that one before
   deploying the function, which reads the new column.
4. Optional: in Stripe → **Settings → Subscriptions and emails**, turn on
   the email about an ending trial, so Stripe sends its own reminder too.

While the offer is open, `for-therapists.html` shows the founding panel and the
practice dashboard's Membership tab shows a **Founding offer · free until your
first match** button next to the regular monthly and yearly ones. The offer
closes on its own when the deadline passes or the spots run out (the checkout
counts live subscriptions, trialing included, on the founding price in Stripe),
and immediately when the switch is turned off. An admin can test the founding
checkout while the switch is off.

Two things to know: if a founding member switches to the regular monthly or
yearly plan in the billing portal, they move to that price and give up the
locked-in rate (and the badge); done during the free period, the free period
ends too and billing begins on the new price at once (`leavesFreePeriod` in
the webhook). The dashboard says so next to the button. And a founding
therapist who cancels before their first match is never charged at all: the
trial ends with the subscription.

### 5. Point Stripe at the webhook

Stripe Dashboard → **Developers → Webhooks → Add endpoint**.

**Endpoint 1 — your account.** URL:
`https://oekqzuguruyqkafsqhos.supabase.co/functions/v1/stripe-webhook`.
Select these events:

```
checkout.session.completed
checkout.session.async_payment_succeeded
customer.subscription.created
customer.subscription.updated
customer.subscription.deleted
customer.subscription.paused
customer.subscription.resumed
customer.subscription.trial_will_end
invoice.paid
invoice.payment_failed
invoice.payment_action_required
charge.refunded
charge.dispute.created
radar.early_fraud_warning.created
```

Copy its *Signing secret* into `STRIPE_WEBHOOK_SECRET`.

The live account endpoint is `we_1UPYEZCq38pvaVwyN4CYRSDy` (created
2026-10-12, API version `2025-02-24.acacia`, the version in
`supabase/functions/_shared/stripe.ts`). Its signing secret is under
**Developers → Webhooks → the endpoint → Reveal** if it ever needs re-entering.

**Endpoint 2 — connected accounts** (Connect only). Same URL, but choose
*Listen to events on Connected accounts*, and select `account.updated`. Copy its
signing secret into `STRIPE_CONNECT_WEBHOOK_SECRET`.

### 6. Turn on the billing portal, then test a membership

Stripe Dashboard → **Settings → Billing → Customer portal**: allow customers to
update payment methods, cancel (at the end of the period), and switch between
the three membership products. Save.

The live portal configuration is `bpc_1UPXvpCq38pvaVwy205zxAKL` ("Theraglee
members", the default): name, email and address edits; invoice history; card
changes; cancel at the end of the period with a reason; and switches between
the monthly and yearly prices of the three products above. The founding price
is deliberately not a switch target, so a founding member who changes plan
moves to a regular price.

Now, signed in as the admin, go to `/pricing.html` and buy a plan with a test
card (`4242 4242 4242 4242`, any future date, any CVC). Admins can check out
even while "Accept payments" is off. You should land back on your account page
as a paid member within a few seconds; the Membership tab shows the renewal
date and a **Manage billing** button.

When that works: `/admin.html` → **Stripe setup** → tick **Accept payments** →
Save. Memberships are live.

### 6b. Branding

Stripe Dashboard → **Settings → Business → Branding** is what makes checkout,
receipts and the portal read as Theraglee rather than Stripe. The values are
lifted from `site/assets/styles.css`:

| Setting | Value | Why |
| --- | --- | --- |
| Icon | `brand/assets/stripe-icon.png` | the sunburst mark, 512×512 |
| Logo | `brand/assets/stripe-logo.png` | the wordmark, 1600 px wide |
| Prefer logo over icon | on | the wordmark says "Theraglee"; the mark alone does not |
| Brand color | `#187C1A` | `--green`; email headers and the portal |
| Accent color | `#0E5A10` | `--green-deep`; buttons and links on receipts and the portal |
| Checkout background | `#FBF9F2` | `--cream`, the site's page color |
| Checkout button | `#187C1A` | `--green`, the site's `.btn` |
| Checkout border style | Round | the site's pill buttons |
| Checkout font | Montserrat | the closest Stripe offers to Outfit |

Stripe rejects an image over 512 KB; the two PNGs above (and their
`-transparent` twins) are already under it. The colors can be set through
the Stripe connection, but images only upload through the Dashboard.

### 6c. The checkout domain

Checkout and the customer portal can live at **pay.theraglee.com** instead of
`checkout.stripe.com` and `billing.stripe.com`. Stripe charges a monthly fee
for it, has no API for it, and needs two DNS records on theraglee.com, whose
DNS is hosted at Vercel.

| Record | Name | Value |
|---|---|---|
| CNAME | `pay` | `hosted-checkout.stripecdn.com` (added 2026-10-12) |
| TXT | `_acme-challenge.pay` | the verification string the Dashboard shows (added 2026-10-12) |

Stripe Dashboard → **Settings → Payments → Checkout and Payment Links →
Custom domains → Add domain**, enter `pay.theraglee.com`, then copy the TXT
record it shows into Vercel DNS. Stripe emails when the domain is ready;
switch it on from the same page. Nothing in the code changes: checkout
redirects to the `url` Stripe returns, and Stripe fills in the custom domain
once it is live. The root already carries a `CAA` record allowing
`letsencrypt.org`, which Stripe uses for the certificate.

### 7. Stripe Tax

1. Dashboard → **Tax → Get started**: confirm the origin address and pick the
   default product tax category (*SaaS – personal use*).
2. **Registrations**: add each state where Theraglee is registered to collect
   sales tax. Stripe's threshold monitoring tells you when a new state comes due.
3. Put the tax codes from Step 4 on the three products.
4. `/admin.html` → tick **Collect sales tax with Stripe Tax** → Save.

Checkout then asks for a billing address and adds the right tax. Leave the
switch off until the Dashboard side is done, or checkout will refuse to open.

### 8. Radar

Radar is on for every card already. Two rules worth adding under
**Radar → Rules** (the free tier allows them):

- *Block if* `:cvc_check: = 'fail'`
- *Request 3D Secure if* `:risk_level: = 'elevated'`

Disputes and early-fraud warnings appear in the `billing_alerts` table; a
refund issued within a day of an early-fraud warning usually prevents the
dispute.

### 9. Stripe Connect (session payments)

1. Dashboard → **Connect → Get started**: complete the platform profile and the
   branding for the onboarding form (name, color, icon).
2. Create the second webhook endpoint from Step 5.
3. `/admin.html`: set **Theraglee keeps (%)** and the minimum, tick **Let
   therapists take session payments**, Save.

A verified therapist then sees **Set up payouts** on their Membership tab.
Stripe collects their bank details and identity (required by law for anyone
receiving payouts; Theraglee itself runs no identity check). Once Stripe reports the
account as ready, the therapist sets a session price and ticks *Show "Pay for a
session" on my profile*; the button appears on their public page.

Money flow: the client pays on a Stripe page; Stripe moves the amount minus
Theraglee's fee to the therapist's balance and pays it out on Stripe's normal
schedule. Every payment is a row in `session_payments`, visible to the
therapist, the payer, and admins.

Two things to know before turning this on. Theraglee, as the platform, is
liable for refunds and disputes on these payments, and pays Stripe's processing
fee (which is why there is a minimum platform fee). And sales tax is not
calculated on sessions: counseling services are generally exempt, and the
therapist is the merchant of record.

## Admin membership tools

The **Memberships** tab of `/admin.html` has a **Manage** button on every
member and therapist, a **Discontinue** button on every active membership,
and an **Add a member or therapist** button. The
**Discount codes** tab makes and ends codes. All of it goes through the
`admin-membership` function, which refuses anyone who is not an admin.

- **Change plan.** Someone paying through Stripe has their subscription moved
  to the new price, and Stripe prorates the difference on the next bill.
  Anyone else gets the plan **complimentary**: `subscription_status = 'comped'`,
  no Stripe subscription, no charge. `sub_active()` counts `comped` as active,
  so access works exactly as if they paid. If they later buy a plan at
  checkout, the paid subscription replaces the comp.
- **Discontinue membership.** From the row's **Discontinue** button or the
  same section of **Manage**. A Stripe subscription is canceled in Stripe, either now
  (no refund) or at the end of the paid period, which can be undone until
  then. A complimentary one ends at once. A therapist's listing comes down.
- **Add.** Sends a Supabase invitation email to a new member or therapist,
  optionally with a complimentary plan. It uses the project's auth email
  settings, so the built-in mailer's hourly limit applies until custom SMTP is
  set up.
- **Discount codes.** Each code is a Stripe coupon plus a promotion code with
  the same name: a percent or dollar amount off, for the first payment, a
  number of months, or every payment; for members, therapists or both (limited
  to those products in Stripe); with an optional use limit and last day. The
  list shows Stripe's live count of uses. Ending a code stops new uses;
  discounts already given stay.
- **Using a code.** New subscribers type it on the Stripe Checkout page
  (`allow_promotion_codes`). People who already pay enter it under
  **Have a discount code?** on their account page (`stripe-redeem`), or an
  admin applies it from **Manage**. A subscription carries one code at a time.

After merging, apply the migration, then deploy the two new functions and the
two that changed:

```bash
supabase functions deploy admin-membership stripe-redeem stripe-checkout stripe-webhook
```

## "I'm full": pausing a listing pauses the bill

A therapist whose caseload is full flips **I'm full** on the Membership tab of
the practice dashboard (`fullSwitch()` in `site/therapist-dashboard.html`). The
`listing-pause` function, the only thing that writes
`therapist_profiles.paused_at` (the `therapist_guard` trigger freezes the column
for the browser), does two things in this order, decided by `listingPausePlan`
in `_shared/billing.ts`:

1. **The bill.** A membership paid through a live Stripe subscription
   (`active` or `trialing`) has its collection paused:
   `pause_collection: { behavior: 'void' }`. The subscription and its price stay
   as they are, so a founding rate survives, and every invoice Stripe raises
   while paused is voided: nothing is owed for the time the listing was down.
   A complimentary membership has no bill to pause. Resuming clears
   `pause_collection`; Stripe collects again from the next invoice, so the rest
   of the cycle the therapist comes back in is not charged either.
2. **The listing.** `paused_at` is stamped (or cleared). `published` is derived
   from it by `listing_can_go_live()` (`20261214120000_listing_pause.sql`), so
   the listing leaves (or rejoins) the directory, Theraglee Match Mode, the
   contact form and the session checkout the same moment. If this write fails
   after Stripe changed, the function puts Stripe back.

While paused: the practice dashboard shows no new Match Mode members and
records no sightings; the "therapist sends outreach" policy refuses new
outreach but lets the therapist write back to a member who has already
replied; replies arrive as before; the Theraglee phone number keeps forwarding
(nothing releases it); and a founding therapist still in the free period
cannot get a first match (`founding_first_matches()` reads `published`), so
their billing does not start until they are back. The status badge reads
"Paused · not taking new clients".

The webhook sees Stripe's `customer.subscription.updated` for the change and
syncs it as usual; `pause_collection` leaves the status `active`, so nothing
else moves. Stripe's own `customer.subscription.paused` event is a different
thing (a trial that ended with no card) and is unrelated.

`node tests/billing-logic/check.mjs` covers the decisions.

## The switches

All in `app_config`, all editable from `/admin.html`:

| Key | Off means | On means |
|---|---|---|
| `stripe_enabled` | Nobody but an admin can start a checkout. | Memberships and session payments can be bought. |
| `stripe_tax_enabled` | No tax collected. | Checkout collects a billing address and adds tax. |
| `connect_enabled` | No payouts setup, no "Pay for a session". | Therapists can onboard and take payments. |
| `platform_fee_percent`, `platform_fee_min_cents` | | Theraglee's share of a session payment. |
| `founding_enabled` | The founding-member rate is neither shown nor sold. | The offer shows on the therapist pages and checkout sells it, until `founding_deadline` passes or `founding_spots` are taken. |
| `price_therapist_founding`, `display_therapist_founding`, `founding_spots`, `founding_deadline` | | The founding price ID, the amount shown, the cap (blank = none) and the last day to join as `YYYY-MM-DD` (blank = none). |

## What is stored where

| Table / column | Written by | Meaning |
|---|---|---|
| `profiles.tier`, `subscription_status`, `current_period_end`, `cancel_at_period_end`, `stripe_customer_id`, `stripe_subscription_id` | webhook | The membership, as Stripe last reported it |
| `profiles.founding_member` | webhook | True while the live subscription is on the founding price: the badge, the locked-in rate, the free-until-first-match rule |
| `profiles.first_match_notice_at` | `founding-billing` | When the email announcing the first charge went out; billing begins a week after it |
| `profiles.first_match_at` | `founding-billing` | When the first match started the therapist's billing, set after the email and the Stripe change |
| `therapist_profiles.stripe_account_id`, `stripe_account_status`, `charges_enabled`, `payouts_enabled` | webhook, `stripe-connect` | Payout account: `none`, `onboarding`, `enabled`, `restricted` |
| `therapist_profiles.accepts_payments`, `session_fee_cents` | the therapist | Their choice to take payments, and the price ($5–$1,000) |
| `therapist_profiles.paused_at` | `listing-pause` | Set while the therapist has flipped "I'm full": the listing is down (`published` is false) and Stripe collection is paused |
| `session_payments` | `stripe-session-checkout`, webhook | One row per session payment: `pending`, `paid`, `refunded`, `partially_refunded`, `disputed` |
| `billing_alerts` | webhook, `founding-billing` | Disputes and Radar early-fraud warnings, and (kind `founding_notice`) a founding therapist's first-charge notice that could not be sent or finished, for admins |
| `profiles.subscription_status = 'comped'` | `admin-membership` | A complimentary membership an admin granted; the webhook leaves it alone unless a live subscription arrives |
| `discount_codes` | `admin-membership` | The codes made on the admin screen, with their Stripe coupon and promotion code IDs |
| `stripe_events` | webhook | Every event received; `processed_at` set once handled, `error` if not |

The Stripe-managed columns are frozen for everyone except the functions and
admins by the `therapist_guard` trigger, so a therapist cannot mark themselves
verified or paid-out from the browser.

## If something goes wrong

- **A founding therapist has a match but is still "free until your first
  match"** — the `founding-billing` cron job has not run yet (every hour, at
  ten past), the function is not deployed, or the listing is not live
  (`founding_first_matches()` only counts a published, verified listing).
  It may also be that the member on the dashboard is not a match as billing
  counts one: their Match Mode profile is missing its pseudonym or an answer
  (`match_profile_complete()`), or the account is not a regular member's.
  Or the email announcing the first charge could not be sent, in which case
  billing waits for it: look for an open `founding_notice` row in
  `billing_alerts` (its `summary` says what stopped it) and the email sent
  to `admin_email`. Call the function with an admin session to run the check
  now; the response lists what it did for each account.
- **"The founding offer is not open right now"** or **"has ended"** —
  the `founding_enabled` switch is off, no founding price is pasted, or the
  deadline has passed. **"All founding-member spots are taken"** — Stripe
  already has `founding_spots` live or trialing subscriptions on the founding price; raise
  the number or clear it to keep selling.
- **"Payments are not switched on yet"** — the `stripe_enabled` switch is off
  (or, for sessions, `connect_enabled`). Admins bypass the first.
- **"No Stripe price is set for …"** — a price ID is missing in the admin screen.
- **"Paste the … price IDs on the Stripe setup tab first"** — a code for members
  only or therapists only needs those price IDs to know which products to cover.
- **"That code can no longer be used"** — Stripe refused it: used up, past its
  last day, or ended.
- **Paid but still on the free tier** — open Stripe → Developers → Webhooks and
  look at the endpoint's recent deliveries. A red one shows the error; the same
  text is in `stripe_events.error`. Fix, then click *Resend* in Stripe.
- **Checkout will not open with Tax on** — the Dashboard side of Step 7 is
  incomplete (usually the origin address). Untick the switch until it is.
- **Signature verification failed** — the webhook secret in Supabase does not
  match the endpoint (sandbox and live have different secrets).

## Deleting an account

**Delete my account/Cancel subscription** sits on the account page's Membership
tab and under Privacy (members) or Sign-in & data (therapists). The dialog
says what happens and asks the member to type DELETE. The button calls the
`delete-account` function, which reads the subscription from Stripe and
decides with `deletionPlan()` in `_shared/billing.ts`:

| The member | What happens |
|---|---|
| Pays through Stripe (active or trialing) | Renewal is turned off (`cancel_at_period_end`) and `profiles.deletion_requested_at` is set. The card is not charged again, the member keeps full access until `current_period_end`, and when Stripe sends `customer.subscription.deleted` the webhook deletes the account (`deletionAfterSync()`). A notice at the top of the account page shows the date, with **Keep my account**, which turns renewal back on and clears the request. Turning renewal back on in the billing portal does the same. The dialog also offers **Delete everything now instead**, which cancels the subscription at once. |
| Free, complimentary, or lapsed | Deleted on the spot. A subscription still open in Stripe (`past_due`, `unpaid`) is canceled first so no retry charges the card. |
| A therapist who has taken session payments | Cannot be deleted automatically: `session_payments.therapist_id` keeps those rows for the money records (`on delete restrict`). The member is told to email hello@theraglee.com, `deletion_requested_at` is set, and the webhook writes a `deletion_blocked` row to `billing_alerts` if it hits the same wall. An administrator closes the account by hand. |

Deleting the account deletes the auth user; `profiles`, `therapist_profiles`
and every table that references them cascade, and the therapist's photos in
the `therapist-photos` bucket are removed first. The Stripe customer and its
invoices stay in Stripe: they are tax records.

