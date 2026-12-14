// Pure billing logic shared by the Stripe Edge Functions.
//
// Deliberately has no imports, so `tests/billing-logic/check.mjs` can load it
// under plain Node and exercise every branch without Deno, Supabase or Stripe.

/**
 * `comped` is not a Stripe status: it marks a complimentary membership an
 * admin granted from /admin.html, with no subscription behind it.
 */
export const COMPED = "comped";
export const ACTIVE_STATUSES = ["active", "trialing", COMPED] as const;

/** Mirrors `public.sub_active()` in Postgres — keep the two in step. */
export const isActive = (status: string | null | undefined): boolean =>
  !!status && (ACTIVE_STATUSES as readonly string[]).includes(status);

/** Whether a profile is paying through a live Stripe subscription (as
 *  opposed to a complimentary membership, or none). */
export const hasLiveStripeSub = (
  p: { stripe_subscription_id?: string | null; subscription_status?: string | null },
): boolean => !!p.stripe_subscription_id && p.subscription_status !== COMPED && isActive(p.subscription_status);

export type PlanKey = "basic" | "premium" | "therapist";
/** `founding` is the therapist founding-member rate: free until the first
 *  member who matches the practice appears on the dashboard, then monthly
 *  billing at a locked-in price, sold only while the offer is open (see
 *  `foundingOffer` and the "Founding offer" section below). */
export type Interval = "monthly" | "yearly" | "founding";

/**
 * The three paid plans. `taxCode` is the Stripe Tax product tax code each
 * product should carry in the Dashboard:
 *   txcd_10103000  Software as a service (SaaS) — personal use
 *   txcd_10103001  Software as a service (SaaS) — business use
 * (Not the "electronic download" variants txcd_10103100/101: nothing is downloaded.)
 */
export const PLANS: Record<PlanKey, {
  monthly: string; yearly: string; founding?: string; audience: "member" | "therapist"; taxCode: string;
}> = {
  basic:     { monthly: "price_basic_monthly",     yearly: "price_basic_yearly",     audience: "member",    taxCode: "txcd_10103000" },
  premium:   { monthly: "price_premium_monthly",   yearly: "price_premium_yearly",   audience: "member",    taxCode: "txcd_10103000" },
  therapist: { monthly: "price_therapist_monthly", yearly: "price_therapist_yearly",
               founding: "price_therapist_founding", audience: "therapist", taxCode: "txcd_10103001" },
};

export const isPlanKey = (k: unknown): k is PlanKey =>
  typeof k === "string" && Object.prototype.hasOwnProperty.call(PLANS, k);

export const isInterval = (k: unknown): k is Interval =>
  k === "monthly" || k === "yearly" || k === "founding";

/**
 * app_config key holding the Stripe price id for a plan + interval. Returns
 * null for a combination that does not exist (only therapists have a
 * founding rate).
 */
export const priceKeyFor = (plan: PlanKey, interval: Interval): string | null =>
  interval === "yearly" ? PLANS[plan].yearly
  : interval === "founding" ? (PLANS[plan].founding ?? null)
  : PLANS[plan].monthly;

/** Reverse lookup: which plan does this price id belong to? */
export function planForPrice(config: Record<string, string>, priceId: string | null | undefined): PlanKey | null {
  if (!priceId) return null;
  for (const plan of Object.keys(PLANS) as PlanKey[]) {
    const p = PLANS[plan];
    const keys = [p.monthly, p.yearly, ...(p.founding ? [p.founding] : [])];
    if (keys.some((k) => config[k] === priceId)) return plan;
  }
  return null;
}

/* ------------------------------------------------------ Founding offer */

/**
 * The therapist founding-member offer, as the admin screen stores it:
 *   founding_enabled            'true' | 'false'  — the switch
 *   price_therapist_founding    the Stripe price id (monthly, the locked-in rate)
 *   display_therapist_founding  the dollar amount shown on the site
 *   founding_spots              how many therapists may take it ('' = no cap)
 *   founding_deadline           last day to join, YYYY-MM-DD ('' = no deadline)
 *
 * `open` is what the site and the checkout act on. `closedBecause` says why
 * it is not open: `off` (switch), `no_price` (nothing pasted yet) or
 * `expired` (deadline passed). The cap on spots is enforced separately by
 * the checkout, which counts live subscriptions on the founding price.
 */
export interface FoundingOffer {
  open: boolean;
  closedBecause: "off" | "no_price" | "expired" | null;
  priceId: string;
  rate: string;
  spots: number | null;
  deadline: string;
}

/**
 * Free until the first match, in Stripe terms.
 *
 * A founding membership starts as a trialing subscription on the founding
 * price, with the card on file, so nothing is charged. The trial is as long
 * as Stripe allows (FOUNDING_TRIAL_DAYS, two years); while the therapist still
 * has no match, the webhook pushes it out again each time Stripe warns that
 * it is about to end (`customer.subscription.trial_will_end`). When the first
 * match arrives, the `founding-billing` function emails the therapist the
 * date billing begins, FOUNDING_NOTICE_DAYS from now, and only then moves
 * the trial's end to that date, so the first charge is always announced
 * before it is scheduled. Stripe then bills the founding rate every month
 * from that day, on the price the subscription started with, which is what
 * keeps the rate locked in.
 *
 * What a match is: a regular (non-therapist) member whose pseudonymous Match
 * Mode profile fits the therapist's listing and so appears on the
 * therapist's dashboard. It is not a guarantee that the member will schedule
 * a session. `founding_first_matches()` in SQL is the rule; MATCH_MEANS is
 * the sentence a therapist reads.
 */
export const FOUNDING_TRIAL_DAYS = 730;
export const FOUNDING_NOTICE_DAYS = 7;
/** The least warning a first charge may come with, in days (see `foundingPromisedStart`). */
export const FOUNDING_NOTICE_MIN_DAYS = 2;

/** What a match is, as a therapist reads it in the email before their first charge. */
export const MATCH_MEANS =
  "A match is a Theraglee member (not a therapist) whose pseudonymous profile fits your practice and so " +
  "appears on your dashboard. It does not guarantee that the member will schedule a session.";

const DAY = 24 * 60 * 60;

/** Whether this subscription sits on the founding price. */
export const isFoundingPrice = (config: Record<string, string>, priceId: string | null | undefined): boolean =>
  !!priceId && !!(config.price_therapist_founding ?? "").trim() && config.price_therapist_founding.trim() === priceId;

/** Unix seconds when billing begins for a therapist whose first match arrived `now`. */
export const foundingBillingStart = (now: Date = new Date()): number =>
  Math.floor(now.getTime() / 1000) + FOUNDING_NOTICE_DAYS * DAY;

/** Unix seconds for a fresh stretch of free time starting `now`. */
export const foundingTrialEnd = (now: Date = new Date()): number =>
  Math.floor(now.getTime() / 1000) + FOUNDING_TRIAL_DAYS * DAY;

/**
 * The date an earlier first-match email promised, if that promise still
 * stands.
 *
 * `founding-billing` sends the email, records when
 * (`profiles.first_match_notice_at`), and only then moves the trial's end in
 * Stripe. If that last step fails, the next hourly run must start billing on
 * the date the therapist was already given, not send a second email with a
 * second date.
 *
 * Returns the unix seconds billing begins when a notice went out at
 * `noticeAt` and its date is still at least FOUNDING_NOTICE_MIN_DAYS away.
 * Returns null when no notice has gone out, or the promised date is too
 * close (or past) to be fair warning any more: a fresh email goes first.
 */
export function foundingPromisedStart(noticeAt: string | null | undefined, now: Date = new Date()): number | null {
  if (!noticeAt) return null;
  const sent = new Date(noticeAt);
  if (Number.isNaN(sent.getTime())) return null;
  const starts = foundingBillingStart(sent);
  return starts - Math.floor(now.getTime() / 1000) >= FOUNDING_NOTICE_MIN_DAYS * DAY ? starts : null;
}

/**
 * Whether a subscription that just left the founding price is still carrying
 * the founding free period: the therapist (or an admin) switched a trialing
 * founding membership to the regular monthly or yearly plan. The free time
 * belongs to the founding offer, so the webhook ends the trial and billing
 * begins on the new price straight away.
 */
export const leavesFreePeriod = (
  p: { founding_member?: boolean | null },
  sub: { status: string },
  founding: boolean,
): boolean => !founding && !!p.founding_member && sub.status === "trialing";

/**
 * What to do when Stripe says a trial is about to end:
 *   extend — a founding membership still waiting for its first match keeps
 *            its free time; push the trial end out again;
 *   none   — anything else (a founding member whose first match has arrived,
 *            a membership not on the founding price, a trial already over).
 */
export function foundingTrialAction(
  p: { founding_member?: boolean | null; first_match_at?: string | null },
  sub: { status: string },
  founding: boolean,
): "extend" | "none" {
  if (!founding || !p.founding_member) return "none";
  if (p.first_match_at) return "none";
  return sub.status === "trialing" ? "extend" : "none";
}

/* ---------------------------------------------------- Founding sign-up */

/*
 * The founding checkout saves a card and shows nothing else.
 *
 * Stripe Checkout describes a trialing subscription in its own words: "730
 * days free", then "$20.00 per month starting" a date two years out. That
 * date is only how the open-ended free period is stored; billing really
 * begins a week after the first match, whenever that is. Stripe does not let
 * a seller change those lines, and does not allow added text that
 * contradicts them. So the founding checkout does not show the subscription
 * at all: it is a `setup` Checkout Session that saves a card, with the terms
 * in the text above the button (`foundingCheckoutNote`). When Stripe reports
 * the card saved, the webhook starts the membership with it: the same
 * trialing subscription on the founding price as before.
 */

/** The founding rate as a therapist reads it, whether or not the admin screen has the amount. */
const foundingRateWords = (rate: string | null | undefined): string => {
  const r = (rate ?? "").trim();
  return r ? `$${r} a month` : "your founding rate each month";
};

/**
 * The terms a therapist reads above the Save button on the founding
 * checkout. Markdown (Stripe renders the bold). Stripe allows 1200
 * characters, and nothing here may name a number of free days or a date.
 */
export const foundingCheckoutNote = (rate: string | null | undefined): string =>
  `**Founding offer: free until your first member match.** Saving your card charges nothing today. ` +
  `You pay nothing until a Theraglee member whose pseudonymous profile fits your practice appears on ` +
  `your dashboard. We email you a week before your first charge; billing then begins at ` +
  `${foundingRateWords(rate)}, locked in while your membership stays continuously active. ` +
  `A match does not guarantee a scheduled session. If no match ever comes, you never pay.`;

/** What Stripe's own pages (the billing portal, invoices) call a founding membership. */
export const foundingSubscriptionDescription = (rate: string | null | undefined): string =>
  `Founding membership: free until your first member match, then ${foundingRateWords(rate)}`;

/** Whether a finished Checkout Session is a founding sign-up: a saved card, no subscription yet. */
export const isFoundingSetup = (
  s: { mode?: string | null; metadata?: Record<string, string> | null },
): boolean => s.mode === "setup" && s.metadata?.plan === "therapist" && s.metadata?.interval === "founding";

/**
 * Whether a subscription is still a membership of some kind (trialing,
 * active, past due, paused, waiting on a first payment), as opposed to one
 * that is over. The webhook uses it so a founding sign-up delivered twice
 * starts one membership, not two.
 */
export const subscriptionExists = (status: string | null | undefined): boolean =>
  !!status && status !== "canceled" && status !== "incomplete_expired";

/** Parses YYYY-MM-DD as the end of that day in UTC; null when unset or malformed. */
export function deadlineEnd(deadline: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((deadline ?? "").trim());
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 23, 59, 59, 999));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function foundingOffer(config: Record<string, string>, now: Date = new Date()): FoundingOffer {
  const priceId = (config.price_therapist_founding ?? "").trim();
  const spotsRaw = parseInt(config.founding_spots ?? "", 10);
  const spots = Number.isFinite(spotsRaw) && spotsRaw > 0 ? spotsRaw : null;
  const deadline = (config.founding_deadline ?? "").trim();
  const end = deadlineEnd(deadline);

  let closedBecause: FoundingOffer["closedBecause"] = null;
  if (config.founding_enabled !== "true") closedBecause = "off";
  else if (!priceId) closedBecause = "no_price";
  else if (end && now.getTime() > end.getTime()) closedBecause = "expired";

  return {
    open: closedBecause === null,
    closedBecause,
    priceId,
    rate: (config.display_therapist_founding ?? "").trim(),
    spots,
    deadline,
  };
}

/** The subset of a Stripe Subscription the sync logic needs. */
export interface SubscriptionLike {
  id: string;
  status: string;
  cancel_at_period_end?: boolean | null;
  current_period_end?: number | null;
  items?: { data?: Array<{ current_period_end?: number | null; price?: { id?: string } }> } | null;
}

export interface SubscriptionSync {
  patch: Record<string, unknown>;
  unpublishTherapist: boolean;
}

/**
 * Turns a subscription into the `profiles` row update.
 *
 * - An active therapist subscription confirms the therapist role; a lapsed one
 *   also pulls the public listing down.
 * - An active member subscription sets the tier; a lapsed one drops to free.
 * - A subscription whose plan cannot be identified is treated as lapsed only
 *   when it is no longer active, so an unknown-but-live subscription never
 *   downgrades anyone by accident.
 * - `founding` says the subscription sits on the founding price. A live one
 *   marks the profile a founding member (the badge, and the free-until-first-
 *   match billing); one that ends or moves to another price takes the mark
 *   away, because the founding rate is forfeited with it.
 */
export function subscriptionPatch(
  sub: SubscriptionLike, customerId: string, plan: PlanKey | null, founding = false,
): SubscriptionSync {
  const live = isActive(sub.status);
  // current_period_end moved onto the subscription item in newer API versions.
  const periodEnd = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end ?? null;

  const patch: Record<string, unknown> = {
    stripe_customer_id: customerId,
    stripe_subscription_id: sub.id,
    subscription_status: sub.status,
    cancel_at_period_end: !!sub.cancel_at_period_end,
    current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
  };

  let unpublishTherapist = false;
  if (plan === "therapist") {
    patch.role = "therapist";
    patch.founding_member = live && founding;
    unpublishTherapist = !live;
  } else if (plan) {
    patch.tier = live ? plan : "free";
  } else if (!live) {
    patch.tier = "free";
  }
  return { patch, unpublishTherapist };
}

/* ------------------------------------------------- pausing a listing */

/** "I'm full": the two things the listing-pause function does. */
export type PauseAction = "pause" | "resume";

export const isPauseAction = (v: unknown): v is PauseAction => v === "pause" || v === "resume";

export interface PausePlan {
  /** The listing is already in the asked-for state: change nothing. */
  unchanged: boolean;
  /** What `therapist_profiles.paused_at` becomes. */
  pausedAt: string | null;
  /** The Stripe subscription update, or null when nothing is billed through Stripe. */
  stripe: Record<string, unknown> | null;
  /** The update that puts Stripe back if the database write fails afterwards. */
  undo: Record<string, unknown> | null;
}

/** Stripe keeps the subscription (and its price, so a founding rate survives)
 *  but voids every invoice while collection is paused. */
export const STRIPE_PAUSE = { pause_collection: { behavior: "void" } } as const;
export const STRIPE_RESUME = { pause_collection: "" } as const;

/**
 * Decides what pausing or resuming a listing means for this therapist.
 *
 * - Pausing stamps `paused_at` now; resuming clears it. The database derives
 *   `published` from it, so the listing leaves or rejoins the directory and
 *   Theraglee Match Mode on its own.
 * - A membership paid through a live Stripe subscription has its collection
 *   paused or resumed too: nothing is charged while the listing is down. A
 *   complimentary membership, or none, has no bill to pause.
 * - A founding therapist still in their free period is trialing, which is a
 *   live Stripe subscription: pausing collection then is harmless (nothing is
 *   due) and means a first match that arrives after the trial ends is not
 *   charged until they are back.
 * - Asking for the state the listing is already in changes nothing, so a
 *   double click or a retry is safe.
 */
export function listingPausePlan(
  action: PauseAction,
  profile: { stripe_subscription_id?: string | null; subscription_status?: string | null },
  listing: { paused_at?: string | null },
  now: Date = new Date(),
): PausePlan {
  const paused = !!listing.paused_at;
  if ((action === "pause") === paused) {
    return { unchanged: true, pausedAt: listing.paused_at ?? null, stripe: null, undo: null };
  }
  const billed = hasLiveStripeSub(profile);
  if (action === "pause") {
    return { unchanged: false, pausedAt: now.toISOString(),
             stripe: billed ? { ...STRIPE_PAUSE } : null, undo: billed ? { ...STRIPE_RESUME } : null };
  }
  return { unchanged: false, pausedAt: null,
           stripe: billed ? { ...STRIPE_RESUME } : null, undo: billed ? { ...STRIPE_PAUSE } : null };
}

/**
 * Whether an incoming subscription event should be ignored because the member
 * already moved on to a different subscription (for example the old one's
 * `deleted` event arriving after the new one's `created`).
 */
export const isStaleSubscription = (
  currentSubscriptionId: string | null | undefined, sub: SubscriptionLike,
): boolean => !!currentSubscriptionId && currentSubscriptionId !== sub.id && !isActive(sub.status);

/**
 * Whether a subscription event must leave a complimentary membership alone:
 * a late event for an old, ended subscription should not take away access an
 * admin granted since. A live subscription still wins — the member paid.
 */
export const keepsComp = (
  currentStatus: string | null | undefined, sub: SubscriptionLike,
): boolean => currentStatus === COMPED && !isActive(sub.status);

/* ----------------------------------------------------- Account deletion */

/** When the member wants the account gone: once the paid time runs out
 *  (`period_end`, the default), or straight away (`now`). */
export type DeleteWhen = "period_end" | "now";

export const isDeleteWhen = (v: unknown): v is DeleteWhen => v === "period_end" || v === "now";

export type DeletionPlan =
  /** Nothing left to pay for: delete the account now. `cancelStripe` says
   *  whether a subscription in Stripe still needs ending first. */
  | { action: "delete_now"; cancelStripe: boolean }
  /** A live subscription: stop renewal, keep the account until it ends. */
  | { action: "schedule"; setCancel: boolean; endsAt: string | null };

/** What Delete my account does for this subscription (null when there is none).
 *  The subscription is the one read from Stripe just now, not the stored copy. */
export function deletionPlan(sub: SubscriptionLike | null | undefined, when: DeleteWhen = "period_end"): DeletionPlan {
  if (!sub || !isActive(sub.status)) {
    // past_due, unpaid, incomplete… still exist in Stripe and must be ended so
    // no retry charges the card; canceled or expired ones are already over.
    const over = !sub || sub.status === "canceled" || sub.status === "incomplete_expired";
    return { action: "delete_now", cancelStripe: !over };
  }
  if (when === "now") return { action: "delete_now", cancelStripe: true };
  const periodEnd = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end ?? null;
  return {
    action: "schedule",
    setCancel: !sub.cancel_at_period_end,
    endsAt: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
  };
}

/**
 * After the webhook has synced a subscription, what a pending deletion request
 * (`deletion_requested_at`) means now:
 *   delete — the subscription has ended, so the account goes;
 *   clear  — the member turned renewal back on (in the billing portal), which
 *            withdraws the request;
 *   keep   — still waiting for the paid time to run out, or no request.
 */
export function deletionAfterSync(
  requestedAt: string | null | undefined, sub: SubscriptionLike,
): "delete" | "clear" | "keep" {
  if (!requestedAt) return "keep";
  if (!isActive(sub.status)) return "delete";
  return sub.cancel_at_period_end ? "keep" : "clear";
}

/* ------------------------------------------------------- Admin changes */

export type MemberPlan = "free" | "basic" | "premium";

/**
 * Which plan an admin may put an account on. Members move between Basic and
 * Premium; therapists have the one therapist plan. Admin accounts are never
 * changed from the screen. Returns an error message, or null when allowed.
 */
export function planChangeError(role: string, plan: unknown, interval: unknown): string | null {
  if (role === "admin") return "Admin accounts are not managed from this screen.";
  if (interval !== "monthly" && interval !== "yearly") return "Pick monthly or yearly.";
  if (role === "therapist") return plan === "therapist" ? null : "Therapist accounts can only be on the therapist plan.";
  if (plan === "basic" || plan === "premium") return null;
  return plan === "therapist" ? "Member accounts cannot be put on the therapist plan." : "Pick Basic or Premium.";
}

/* ------------------------------------------------------ Discount codes */

export type CodeAudience = "all" | "member" | "therapist";
export type CodeDuration = "once" | "repeating" | "forever";

export interface DiscountInput {
  code: string;
  percentOff: number | null;
  amountOffCents: number | null;
  duration: CodeDuration;
  durationInMonths: number | null;
  audience: CodeAudience;
  maxRedemptions: number | null;
  /** Unix seconds (end of the chosen day, UTC), or null for no expiry. */
  expiresAt: number | null;
}

const intIn = (v: unknown, lo: number, hi: number): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isInteger(n) && n >= lo && n <= hi ? n : null;
};

/** Stripe promotion codes are letters and digits; we store them upper case. */
export const normalizeCode = (v: unknown): string =>
  typeof v === "string" ? v.trim().toUpperCase() : "";

export const isValidCode = (code: string): boolean => /^[A-Z0-9]{3,30}$/.test(code);

/**
 * Validates the admin's "new discount code" form. `kind` is percent or
 * amount; `value` is the percent (1–100) or the dollars off (whole or cents).
 */
export function parseDiscountInput(
  body: Record<string, unknown>, now: Date = new Date(),
): { ok: true; value: DiscountInput } | { ok: false; message: string } {
  const code = normalizeCode(body.code);
  if (!isValidCode(code)) return { ok: false, message: "Codes are 3 to 30 letters and numbers, no spaces." };

  let percentOff: number | null = null, amountOffCents: number | null = null;
  if (body.kind === "percent") {
    percentOff = intIn(body.value, 1, 100);
    if (percentOff === null) return { ok: false, message: "A percent off is a whole number from 1 to 100." };
  } else if (body.kind === "amount") {
    const dollars = typeof body.value === "number" ? body.value : Number(String(body.value ?? "").trim() || NaN);
    const cents = Math.round(dollars * 100);
    if (!Number.isFinite(dollars) || cents < 1 || cents > 100_000) {
      return { ok: false, message: "A dollar amount off is from $0.01 to $1,000." };
    }
    amountOffCents = cents;
  } else return { ok: false, message: "Pick a percent or a dollar amount off." };

  const duration = body.duration;
  if (duration !== "once" && duration !== "repeating" && duration !== "forever") {
    return { ok: false, message: "Pick how long the discount lasts." };
  }
  const durationInMonths = duration === "repeating" ? intIn(body.months, 1, 36) : null;
  if (duration === "repeating" && durationInMonths === null) {
    return { ok: false, message: "A discount for a number of months lasts 1 to 36 months." };
  }

  const audience = body.audience ?? "all";
  if (audience !== "all" && audience !== "member" && audience !== "therapist") {
    return { ok: false, message: "Pick who the code is for." };
  }

  const blank = (v: unknown) => v === undefined || v === null || String(v).trim() === "";
  const maxRedemptions = blank(body.max_redemptions) ? null : intIn(body.max_redemptions, 1, 1_000_000);
  if (!blank(body.max_redemptions) && maxRedemptions === null) {
    return { ok: false, message: "The number of uses is a whole number, 1 or more." };
  }

  let expiresAt: number | null = null;
  if (!blank(body.expires_on)) {
    const end = deadlineEnd(String(body.expires_on));
    if (!end) return { ok: false, message: "The last day to use it is a date (YYYY-MM-DD)." };
    if (end.getTime() <= now.getTime()) return { ok: false, message: "The last day to use it has already passed." };
    expiresAt = Math.floor(end.getTime() / 1000);
  }

  return { ok: true, value: {
    code, percentOff, amountOffCents, duration, durationInMonths,
    audience: audience as CodeAudience, maxRedemptions, expiresAt,
  } };
}

/** Whether a code made for `audience` may be used on an account with `role`. */
export const codeFitsRole = (audience: string, role: string): boolean =>
  audience === "all" || (audience === "therapist" ? role === "therapist" : role !== "therapist");

/** The app_config price keys a code for `audience` should be limited to. */
export function priceKeysForAudience(audience: CodeAudience): string[] {
  const plans = (Object.keys(PLANS) as PlanKey[])
    .filter((k) => audience === "all" || PLANS[k].audience === audience);
  return plans.flatMap((k) => [PLANS[k].monthly, PLANS[k].yearly, ...(PLANS[k].founding ? [PLANS[k].founding!] : [])]);
}

/* ----------------------------------------------------------- Connect */

export type ConnectStatus = "none" | "onboarding" | "enabled" | "restricted";

export interface AccountLike {
  charges_enabled?: boolean;
  payouts_enabled?: boolean;
  details_submitted?: boolean;
  requirements?: { disabled_reason?: string | null; currently_due?: string[] | null } | null;
}

/** Collapses a connected account into the one word the dashboard shows. */
export function connectStatus(acct: AccountLike): ConnectStatus {
  if (acct.charges_enabled && acct.payouts_enabled) return "enabled";
  if (acct.requirements?.disabled_reason) return "restricted";
  if (acct.details_submitted && !acct.charges_enabled) return "restricted";
  return "onboarding";
}

/**
 * Theraglee's cut of a session payment, in cents. A percentage with a floor,
 * never more than the payment itself.
 */
export function platformFee(amountCents: number, percent: number, minCents: number): number {
  if (!Number.isFinite(amountCents) || amountCents <= 0) return 0;
  const pct = Number.isFinite(percent) ? Math.max(0, percent) : 0;
  const floor = Number.isFinite(minCents) ? Math.max(0, minCents) : 0;
  return Math.min(amountCents, Math.max(floor, Math.round(amountCents * pct / 100)));
}

export const SESSION_FEE_MIN_CENTS = 500;      // $5
export const SESSION_FEE_MAX_CENTS = 100_000;  // $1,000

export const isValidSessionFee = (cents: unknown): cents is number =>
  Number.isInteger(cents) && (cents as number) >= SESSION_FEE_MIN_CENTS && (cents as number) <= SESSION_FEE_MAX_CENTS;

/* ---------------------------------------------------------- Redirects */

/**
 * Only ever send someone back to an origin we own. Returns the origin (no
 * trailing slash) when `candidate` is on the allow-list, otherwise null.
 */
export function safeReturnOrigin(candidate: unknown, allowed: string[]): string | null {
  if (typeof candidate !== "string" || !candidate) return null;
  let origin: string;
  try { origin = new URL(candidate).origin; } catch { return null; }
  if (origin === "null") return null;
  return allowed.some((a) => a.replace(/\/+$/, "") === origin) ? origin : null;
}

/** Idempotency-key bucket: the same key for the same minute, so a double click
 *  replays the first response instead of creating a second object. */
export const minuteBucket = (now = Date.now()): number => Math.floor(now / 60_000);
