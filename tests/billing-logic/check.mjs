// Exercises supabase/functions/_shared/billing.ts under plain Node — the
// module has no imports, so Node's built-in TypeScript stripping is enough.
//
//   node tests/billing-logic/check.mjs
//
// Exits non-zero on the first failed assertion.
import assert from "node:assert/strict";
import {
  codeFitsRole, connectStatus, deletionAfterSync, deletionPlan, hasLiveStripeSub, isDeleteWhen, keepsComp,
  parseDiscountInput, planChangeError,
  priceKeysForAudience, deadlineEnd, foundingOffer, isActive, isInterval,
  FOUNDING_NOTICE_DAYS, FOUNDING_NOTICE_MIN_DAYS, FOUNDING_TRIAL_DAYS, foundingBillingStart,
  foundingCheckoutNote, foundingPromisedStart, foundingSubscriptionDescription, foundingTrialAction,
  foundingTrialEnd, isFoundingSetup, MATCH_MEANS, subscriptionExists,
  isFoundingPrice, leavesFreePeriod,
  isStaleSubscription, isValidSessionFee, planForPrice, platformFee, priceKeyFor,
  safeReturnOrigin, subscriptionPatch,
  isPauseAction, listingPausePlan, STRIPE_PAUSE, STRIPE_RESUME,
} from "../../supabase/functions/_shared/billing.ts";

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("ok -", name); };

test("isActive mirrors sub_active()", () => {
  assert.equal(isActive("active"), true);
  assert.equal(isActive("trialing"), true);
  assert.equal(isActive("past_due"), false);
  assert.equal(isActive("canceled"), false);
  assert.equal(isActive(null), false);
  // An admin-granted complimentary membership counts as active.
  assert.equal(isActive("comped"), true);
});

test("only a live Stripe subscription counts as paying through Stripe", () => {
  assert.equal(hasLiveStripeSub({ stripe_subscription_id: "sub_1", subscription_status: "active" }), true);
  assert.equal(hasLiveStripeSub({ stripe_subscription_id: "sub_1", subscription_status: "canceled" }), false);
  // A comp keeps the id of an old, ended subscription; that is not paying.
  assert.equal(hasLiveStripeSub({ stripe_subscription_id: "sub_1", subscription_status: "comped" }), false);
  assert.equal(hasLiveStripeSub({ stripe_subscription_id: null, subscription_status: "active" }), false);
});

test("late events for an ended subscription leave a comp alone", () => {
  assert.equal(keepsComp("comped", { id: "sub_old", status: "canceled" }), true);
  assert.equal(keepsComp("comped", { id: "sub_new", status: "active" }), false);
  assert.equal(keepsComp("active", { id: "sub_1", status: "canceled" }), false);
});

test("admins move members between Basic and Premium, therapists stay therapists", () => {
  assert.equal(planChangeError("member", "premium", "monthly"), null);
  assert.equal(planChangeError("member", "basic", "yearly"), null);
  assert.equal(planChangeError("therapist", "therapist", "yearly"), null);
  assert.ok(planChangeError("member", "therapist", "monthly"));
  assert.ok(planChangeError("therapist", "premium", "monthly"));
  assert.ok(planChangeError("member", "free", "monthly"));
  assert.ok(planChangeError("member", "basic", "founding"));
  assert.ok(planChangeError("admin", "premium", "monthly"));
});

test("discount codes: valid forms parse, bad ones say why", () => {
  const now = new Date("2026-09-25T12:00:00Z");
  const ok = parseDiscountInput({ code: " spring25 ", kind: "percent", value: "25", duration: "repeating",
    months: "3", audience: "member", max_redemptions: "50", expires_on: "2026-12-31" }, now);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.value, { code: "SPRING25", percentOff: 25, amountOffCents: null, duration: "repeating",
    durationInMonths: 3, audience: "member", maxRedemptions: 50,
    expiresAt: Date.UTC(2026, 11, 31, 23, 59, 59, 999) / 1000 | 0 });

  const amt = parseDiscountInput({ code: "TEN", kind: "amount", value: "9.99", duration: "forever" }, now);
  assert.equal(amt.ok, true);
  assert.equal(amt.value.amountOffCents, 999);
  assert.equal(amt.value.audience, "all");
  assert.equal(amt.value.maxRedemptions, null);
  assert.equal(amt.value.expiresAt, null);
  assert.equal(amt.value.durationInMonths, null);

  const bad = (b) => assert.equal(parseDiscountInput({ code: "OK123", kind: "percent", value: 10,
    duration: "once", ...b }, now).ok, false);
  bad({ code: "no spaces" });
  bad({ code: "AB" });
  bad({ value: 0 });
  bad({ value: 101 });
  bad({ value: 12.5 });
  bad({ kind: "amount", value: "0" });
  bad({ kind: "amount", value: "1000.01" });
  bad({ kind: "free" });
  bad({ duration: "weekly" });
  bad({ duration: "repeating", months: 0 });
  bad({ audience: "everyone" });
  bad({ max_redemptions: "0" });
  bad({ expires_on: "2026-09-24" });
  bad({ expires_on: "tomorrow" });
});

test("a code's audience decides who may use it and which prices it covers", () => {
  assert.equal(codeFitsRole("all", "therapist"), true);
  assert.equal(codeFitsRole("member", "member"), true);
  assert.equal(codeFitsRole("member", "therapist"), false);
  assert.equal(codeFitsRole("therapist", "member"), false);
  assert.deepEqual(priceKeysForAudience("therapist"),
    ["price_therapist_monthly", "price_therapist_yearly", "price_therapist_founding"]);
  assert.deepEqual(priceKeysForAudience("member"),
    ["price_basic_monthly", "price_basic_yearly", "price_premium_monthly", "price_premium_yearly"]);
  assert.equal(priceKeysForAudience("all").length, 7);
});

test("price keys follow the admin screen's names", () => {
  assert.equal(priceKeyFor("basic", "monthly"), "price_basic_monthly");
  assert.equal(priceKeyFor("therapist", "yearly"), "price_therapist_yearly");
  assert.equal(priceKeyFor("therapist", "founding"), "price_therapist_founding");
  // Only therapists have a founding rate.
  assert.equal(priceKeyFor("basic", "founding"), null);
  assert.equal(priceKeyFor("premium", "founding"), null);
});

test("isInterval accepts the three billing choices and nothing else", () => {
  assert.equal(isInterval("monthly"), true);
  assert.equal(isInterval("yearly"), true);
  assert.equal(isInterval("founding"), true);
  assert.equal(isInterval("weekly"), false);
  assert.equal(isInterval(undefined), false);
});

const cfg = {
  price_basic_monthly: "price_b_m", price_basic_yearly: "price_b_y",
  price_premium_monthly: "price_p_m", price_premium_yearly: "",
  price_therapist_monthly: "price_t_m", price_therapist_yearly: "price_t_y",
  price_therapist_founding: "price_t_f",
};

test("planForPrice finds the plan for a price id and ignores blanks", () => {
  assert.equal(planForPrice(cfg, "price_b_y"), "basic");
  assert.equal(planForPrice(cfg, "price_p_m"), "premium");
  assert.equal(planForPrice(cfg, "price_t_y"), "therapist");
  assert.equal(planForPrice(cfg, "price_t_f"), "therapist");
  assert.equal(planForPrice(cfg, ""), null);
  assert.equal(planForPrice(cfg, "price_unknown"), null);
  // A blank founding price never matches an empty id.
  assert.equal(planForPrice({ ...cfg, price_therapist_founding: "" }, ""), null);
});

test("deadlineEnd is the end of the day, UTC, and rejects junk", () => {
  assert.equal(deadlineEnd("2026-12-31").toISOString(), "2026-12-31T23:59:59.999Z");
  assert.equal(deadlineEnd(" 2026-12-31 ").toISOString(), "2026-12-31T23:59:59.999Z");
  assert.equal(deadlineEnd(""), null);
  assert.equal(deadlineEnd(null), null);
  assert.equal(deadlineEnd("12/31/2026"), null);
  assert.equal(deadlineEnd("soon"), null);
});

const founding = (over = {}) => ({
  founding_enabled: "true", price_therapist_founding: "price_t_f",
  display_therapist_founding: "20", founding_spots: "150", founding_deadline: "2026-12-31",
  ...over,
});
const before = new Date("2026-09-18T12:00:00Z");
const after = new Date("2027-01-01T00:00:00Z");

test("the founding offer is open only with the switch on, a price, and time left", () => {
  const open = foundingOffer(founding(), before);
  assert.equal(open.open, true);
  assert.equal(open.closedBecause, null);
  assert.equal(open.priceId, "price_t_f");
  assert.equal(open.rate, "20");
  assert.equal(open.spots, 150);
  assert.equal(open.deadline, "2026-12-31");

  const off = foundingOffer(founding({ founding_enabled: "false" }), before);
  assert.equal(off.open, false);
  assert.equal(off.closedBecause, "off");
  assert.equal(foundingOffer(founding({ founding_enabled: "" }), before).closedBecause, "off");
  assert.equal(foundingOffer({}, before).closedBecause, "off");

  const noPrice = foundingOffer(founding({ price_therapist_founding: "  " }), before);
  assert.equal(noPrice.open, false);
  assert.equal(noPrice.closedBecause, "no_price");

  const expired = foundingOffer(founding(), after);
  assert.equal(expired.open, false);
  assert.equal(expired.closedBecause, "expired");
  // Still open on the last day itself.
  assert.equal(foundingOffer(founding(), new Date("2026-12-31T23:00:00Z")).open, true);
});

test("a blank deadline never expires and a blank or bad cap means no cap", () => {
  assert.equal(foundingOffer(founding({ founding_deadline: "" }), after).open, true);
  assert.equal(foundingOffer(founding({ founding_deadline: "whenever" }), after).open, true);
  assert.equal(foundingOffer(founding({ founding_spots: "" }), before).spots, null);
  assert.equal(foundingOffer(founding({ founding_spots: "0" }), before).spots, null);
  assert.equal(foundingOffer(founding({ founding_spots: "lots" }), before).spots, null);
  assert.equal(foundingOffer(founding({ founding_spots: " 25 " }), before).spots, 25);
});

test("free until the first match: the trial is as long as Stripe allows, the notice a week", () => {
  const now = new Date("2026-10-23T12:00:00Z");
  assert.equal(FOUNDING_TRIAL_DAYS, 730);
  assert.equal(FOUNDING_NOTICE_DAYS, 7);
  assert.equal(foundingBillingStart(now), Math.floor(now.getTime() / 1000) + 7 * 86400);
  assert.equal(foundingTrialEnd(now), Math.floor(now.getTime() / 1000) + 730 * 86400);
  // Stripe wants a trial end at least 48 hours out; a week's notice clears it.
  assert.ok(foundingBillingStart(now) - Math.floor(now.getTime() / 1000) >= 2 * 86400);
});

test("isFoundingPrice matches only the configured founding price", () => {
  assert.equal(isFoundingPrice(founding(), "price_t_f"), true);
  assert.equal(isFoundingPrice(founding(), "price_t_m"), false);
  assert.equal(isFoundingPrice(founding(), ""), false);
  assert.equal(isFoundingPrice(founding(), null), false);
  assert.equal(isFoundingPrice(founding({ price_therapist_founding: "" }), ""), false);
  assert.equal(isFoundingPrice({}, "price_t_f"), false);
});

test("a founding trial is extended only while the first match has not arrived", () => {
  const waiting = { founding_member: true, first_match_at: null };
  assert.equal(foundingTrialAction(waiting, { status: "trialing" }, true), "extend");
  // The first match arrived: the founding-billing function set the end; leave it.
  assert.equal(foundingTrialAction({ founding_member: true, first_match_at: "2026-10-23T12:00:00Z" },
    { status: "trialing" }, true), "none");
  // Not on the founding price, or not marked a founding member: an ordinary trial.
  assert.equal(foundingTrialAction(waiting, { status: "trialing" }, false), "none");
  assert.equal(foundingTrialAction({ founding_member: false, first_match_at: null }, { status: "trialing" }, true), "none");
  assert.equal(foundingTrialAction({}, { status: "trialing" }, true), "none");
  // A trial that already ended is not revived.
  assert.equal(foundingTrialAction(waiting, { status: "active" }, true), "none");
  assert.equal(foundingTrialAction(waiting, { status: "canceled" }, true), "none");
});

test("a first-match email already sent keeps its date; none, or a stale one, means a fresh email first", () => {
  const sec = (iso) => Math.floor(new Date(iso).getTime() / 1000);
  const sentAt = "2026-11-25T09:10:00Z";
  const promised = sec(sentAt) + FOUNDING_NOTICE_DAYS * 86400;
  // No notice has gone out: the email comes before anything else.
  assert.equal(foundingPromisedStart(null, new Date(sentAt)), null);
  assert.equal(foundingPromisedStart(undefined, new Date(sentAt)), null);
  assert.equal(foundingPromisedStart("not a date", new Date(sentAt)), null);
  // The run an hour later, and one four days later, start billing on the date the email gave.
  assert.equal(foundingPromisedStart(sentAt, new Date("2026-11-25T10:10:00Z")), promised);
  assert.equal(foundingPromisedStart(sentAt, new Date("2026-11-29T09:10:00Z")), promised);
  // Exactly the least warning left still stands; anything less, or a date gone by, does not.
  const edge = new Date((promised - FOUNDING_NOTICE_MIN_DAYS * 86400) * 1000);
  assert.equal(foundingPromisedStart(sentAt, edge), promised);
  assert.equal(foundingPromisedStart(sentAt, new Date(edge.getTime() + 1000)), null);
  assert.equal(foundingPromisedStart(sentAt, new Date("2026-12-05T00:00:00Z")), null);
  // The least warning is shorter than the notice itself, or no promise could ever stand.
  assert.ok(FOUNDING_NOTICE_MIN_DAYS < FOUNDING_NOTICE_DAYS);
});

test("a match is a member with a pseudonymous profile on the dashboard, and never a promised session", () => {
  assert.match(MATCH_MEANS, /not a therapist/);
  assert.match(MATCH_MEANS, /pseudonymous profile/);
  assert.match(MATCH_MEANS, /appears on your dashboard/);
  assert.match(MATCH_MEANS, /does not guarantee/);
  assert.match(MATCH_MEANS, /schedule a session/);
});

test("the founding checkout note promises no number of free days and no date", () => {
  const note = foundingCheckoutNote("20");
  assert.match(note, /free until your first member match/);
  assert.match(note, /Saving your card charges nothing today/);
  assert.match(note, /pseudonymous profile fits your practice appears on your dashboard/);
  assert.match(note, /email you a week before your first charge/);
  assert.match(note, /\$20 a month/);
  assert.match(note, /does not guarantee a scheduled session/);
  assert.match(note, /If no match ever comes, you never pay/);
  // Stripe's own lines said "730 days free" and named a date two years out; ours must not.
  assert.doesNotMatch(note, /730|days free|two years|20\d\d|January|February|March|April|May |June|July|August|September|October|November|December/);
  // Stripe's limit for custom text.
  assert.ok(note.length <= 1200, `note is ${note.length} characters`);
  // No amount in the admin screen yet: still a sentence, never "$ a month".
  for (const blank of ["", "  ", null, undefined]) {
    const plain = foundingCheckoutNote(blank);
    assert.doesNotMatch(plain, /\$ a month|\$undefined|\$null/);
    assert.match(plain, /your founding rate each month/);
  }
});

test("what Stripe's own pages call a founding membership says when billing begins", () => {
  const d = foundingSubscriptionDescription("20");
  assert.equal(d, "Founding membership: free until your first member match, then $20 a month");
  assert.ok(d.length <= 500);
  assert.match(foundingSubscriptionDescription(""), /then your founding rate each month$/);
});

test("only a finished card-saving checkout for the founding offer starts a founding membership", () => {
  const meta = { plan: "therapist", interval: "founding", supabase_user_id: "u1" };
  assert.equal(isFoundingSetup({ mode: "setup", metadata: meta }), true);
  // A regular membership checkout, a session payment, or a card saved for something else.
  assert.equal(isFoundingSetup({ mode: "subscription", metadata: meta }), false);
  assert.equal(isFoundingSetup({ mode: "payment", metadata: { kind: "session" } }), false);
  assert.equal(isFoundingSetup({ mode: "setup", metadata: { plan: "therapist", interval: "monthly" } }), false);
  assert.equal(isFoundingSetup({ mode: "setup", metadata: { plan: "premium", interval: "founding" } }), false);
  assert.equal(isFoundingSetup({ mode: "setup", metadata: null }), false);
  assert.equal(isFoundingSetup({ mode: "setup" }), false);
});

test("a membership that is not over counts as existing, so a sign-up is never started twice", () => {
  for (const st of ["trialing", "active", "past_due", "unpaid", "paused", "incomplete"]) {
    assert.equal(subscriptionExists(st), true, st);
  }
  for (const st of ["canceled", "incomplete_expired", "", null, undefined]) {
    assert.equal(subscriptionExists(st), false, String(st));
  }
});

test("a founding membership switched to a regular plan while still free starts paying now", () => {
  const wasFounding = { founding_member: true };
  assert.equal(leavesFreePeriod(wasFounding, { status: "trialing" }, false), true);
  // Still on the founding price: the free period stands.
  assert.equal(leavesFreePeriod(wasFounding, { status: "trialing" }, true), false);
  // Already paying, or never founding: nothing to end.
  assert.equal(leavesFreePeriod(wasFounding, { status: "active" }, false), false);
  assert.equal(leavesFreePeriod({ founding_member: false }, { status: "trialing" }, false), false);
  assert.equal(leavesFreePeriod({}, { status: "trialing" }, false), false);
});

const sub = (over = {}) => ({
  id: "sub_1", status: "active", cancel_at_period_end: false,
  items: { data: [{ current_period_end: 1_800_000_000, price: { id: "price_b_m" } }] },
  ...over,
});

test("an active member subscription sets the tier", () => {
  const { patch, unpublishTherapist } = subscriptionPatch(sub(), "cus_1", "basic");
  assert.equal(patch.tier, "basic");
  assert.equal(patch.subscription_status, "active");
  assert.equal(patch.current_period_end, new Date(1_800_000_000 * 1000).toISOString());
  assert.equal(unpublishTherapist, false);
});

test("a lapsed member subscription drops to free", () => {
  const { patch } = subscriptionPatch(sub({ status: "canceled" }), "cus_1", "premium");
  assert.equal(patch.tier, "free");
});

test("period end is read from the subscription when present", () => {
  const { patch } = subscriptionPatch(sub({ current_period_end: 1_700_000_000 }), "cus_1", "basic");
  assert.equal(patch.current_period_end, new Date(1_700_000_000 * 1000).toISOString());
});

test("therapist subscriptions confirm the role and unpublish when lapsed", () => {
  const live = subscriptionPatch(sub(), "cus_1", "therapist");
  assert.equal(live.patch.role, "therapist");
  assert.equal("tier" in live.patch, false);
  assert.equal(live.unpublishTherapist, false);
  const gone = subscriptionPatch(sub({ status: "unpaid" }), "cus_1", "therapist");
  assert.equal(gone.unpublishTherapist, true);
});

test("a live subscription on the founding price makes a founding member; leaving it takes the mark away", () => {
  const trial = subscriptionPatch(sub({ status: "trialing" }), "cus_1", "therapist", true);
  assert.equal(trial.patch.founding_member, true);
  assert.equal(trial.unpublishTherapist, false);
  assert.equal(subscriptionPatch(sub(), "cus_1", "therapist", true).patch.founding_member, true);
  // The regular price, a switch to yearly, or an ended membership: no badge, no locked-in rate.
  assert.equal(subscriptionPatch(sub(), "cus_1", "therapist").patch.founding_member, false);
  assert.equal(subscriptionPatch(sub({ status: "canceled" }), "cus_1", "therapist", true).patch.founding_member, false);
  // Member plans never carry the mark.
  assert.equal("founding_member" in subscriptionPatch(sub(), "cus_1", "basic", true).patch, false);
});

test("an unknown plan never downgrades a live subscription", () => {
  assert.equal("tier" in subscriptionPatch(sub(), "cus_1", null).patch, false);
  assert.equal(subscriptionPatch(sub({ status: "canceled" }), "cus_1", null).patch.tier, "free");
});

test("stale events for a superseded subscription are ignored", () => {
  assert.equal(isStaleSubscription("sub_2", sub({ status: "canceled" })), true);
  assert.equal(isStaleSubscription("sub_2", sub({ status: "active" })), false);
  assert.equal(isStaleSubscription("sub_1", sub({ status: "canceled" })), false);
  assert.equal(isStaleSubscription(null, sub({ status: "canceled" })), false);
});

test("connect status collapses the account into one word", () => {
  assert.equal(connectStatus({ charges_enabled: true, payouts_enabled: true }), "enabled");
  assert.equal(connectStatus({ charges_enabled: false, details_submitted: false }), "onboarding");
  assert.equal(connectStatus({ charges_enabled: false, details_submitted: true }), "restricted");
  assert.equal(connectStatus({ charges_enabled: true, payouts_enabled: false,
    requirements: { disabled_reason: "requirements.past_due" } }), "restricted");
});

test("platform fee is a percentage with a floor, capped at the amount", () => {
  assert.equal(platformFee(10_000, 10, 100), 1_000);
  assert.equal(platformFee(500, 10, 100), 100);
  assert.equal(platformFee(50, 10, 100), 50);
  assert.equal(platformFee(10_000, 0, 0), 0);
  assert.equal(platformFee(0, 10, 100), 0);
  assert.equal(platformFee(10_000, NaN, NaN), 0);
});

test("session fee bounds", () => {
  assert.equal(isValidSessionFee(500), true);
  assert.equal(isValidSessionFee(100_000), true);
  assert.equal(isValidSessionFee(499), false);
  assert.equal(isValidSessionFee(12.5), false);
  assert.equal(isValidSessionFee(null), false);
});

test("only origins we own are used as return targets", () => {
  const allowed = ["https://theraglee.com", "https://theraglee-site.vercel.app/"];
  assert.equal(safeReturnOrigin("https://theraglee.com", allowed), "https://theraglee.com");
  assert.equal(safeReturnOrigin("https://theraglee-site.vercel.app/x", allowed), "https://theraglee-site.vercel.app");
  assert.equal(safeReturnOrigin("https://evil.example", allowed), null);
  assert.equal(safeReturnOrigin("https://theraglee.com.evil.example", allowed), null);
  assert.equal(safeReturnOrigin("not a url", allowed), null);
  assert.equal(safeReturnOrigin(null, allowed), null);
});

test("Delete my account: a paying member keeps the time they paid for", () => {
  const end = Date.UTC(2026, 10, 1) / 1000;
  const live = { id: "sub_1", status: "active", cancel_at_period_end: false, current_period_end: end };
  assert.deepEqual(deletionPlan(live), { action: "schedule", setCancel: true, endsAt: "2026-11-01T00:00:00.000Z" });
  // Already set to end (canceled in the billing portal): nothing more to tell Stripe.
  assert.deepEqual(deletionPlan({ ...live, cancel_at_period_end: true }),
    { action: "schedule", setCancel: false, endsAt: "2026-11-01T00:00:00.000Z" });
  // The period end moved onto the item in newer API versions.
  assert.equal(deletionPlan({ id: "sub_1", status: "trialing", items: { data: [{ current_period_end: end }] } }).endsAt,
    "2026-11-01T00:00:00.000Z");
  // The member may give up the rest of the period instead.
  assert.deepEqual(deletionPlan(live, "now"), { action: "delete_now", cancelStripe: true });
});

test("Delete my account: with nothing left to pay for, the account goes now", () => {
  assert.deepEqual(deletionPlan(null), { action: "delete_now", cancelStripe: false });
  assert.deepEqual(deletionPlan({ id: "sub_1", status: "canceled" }), { action: "delete_now", cancelStripe: false });
  assert.deepEqual(deletionPlan({ id: "sub_1", status: "incomplete_expired" }), { action: "delete_now", cancelStripe: false });
  // A subscription Stripe is still retrying must be ended so the card is not charged again.
  assert.deepEqual(deletionPlan({ id: "sub_1", status: "past_due" }), { action: "delete_now", cancelStripe: true });
  assert.deepEqual(deletionPlan({ id: "sub_1", status: "unpaid" }, "period_end"), { action: "delete_now", cancelStripe: true });
  assert.equal(isDeleteWhen("now"), true);
  assert.equal(isDeleteWhen("period_end"), true);
  assert.equal(isDeleteWhen("later"), false);
});

test("the webhook finishes a deletion when the subscription ends, and drops it when renewal is turned back on", () => {
  const asked = "2026-10-06T12:00:00Z";
  assert.equal(deletionAfterSync(null, { id: "sub_1", status: "canceled" }), "keep");
  assert.equal(deletionAfterSync(asked, { id: "sub_1", status: "active", cancel_at_period_end: true }), "keep");
  assert.equal(deletionAfterSync(asked, { id: "sub_1", status: "canceled" }), "delete");
  assert.equal(deletionAfterSync(asked, { id: "sub_1", status: "past_due", cancel_at_period_end: true }), "delete");
  assert.equal(deletionAfterSync(asked, { id: "sub_1", status: "active", cancel_at_period_end: false }), "clear");
});

test("\"I'm full\" takes only pause or resume", () => {
  assert.equal(isPauseAction("pause"), true);
  assert.equal(isPauseAction("resume"), true);
  assert.equal(isPauseAction("stop"), false);
  assert.equal(isPauseAction(undefined), false);
});

test("pausing a Stripe-billed listing pauses collection, keeps the subscription", () => {
  const now = new Date("2026-12-14T10:00:00Z");
  const paying = { stripe_subscription_id: "sub_1", subscription_status: "active" };
  const plan = listingPausePlan("pause", paying, { paused_at: null }, now);
  assert.equal(plan.unchanged, false);
  assert.equal(plan.pausedAt, "2026-12-14T10:00:00.000Z");
  assert.deepEqual(plan.stripe, STRIPE_PAUSE);
  // Invoices are voided rather than kept or marked uncollectible: nothing is
  // owed for the time the listing was down, and the price (and a founding
  // rate) stays on the subscription.
  assert.deepEqual(plan.stripe, { pause_collection: { behavior: "void" } });
  assert.deepEqual(plan.undo, STRIPE_RESUME);
});

test("resuming clears paused_at and lets Stripe collect again", () => {
  const paying = { stripe_subscription_id: "sub_1", subscription_status: "active" };
  const plan = listingPausePlan("resume", paying, { paused_at: "2026-12-01T00:00:00Z" });
  assert.equal(plan.unchanged, false);
  assert.equal(plan.pausedAt, null);
  assert.deepEqual(plan.stripe, { pause_collection: "" });
  assert.deepEqual(plan.undo, STRIPE_PAUSE);
});

test("a founding therapist in the free period is trialing, so Stripe is paused too", () => {
  const founding = { stripe_subscription_id: "sub_f", subscription_status: "trialing" };
  assert.deepEqual(listingPausePlan("pause", founding, { paused_at: null }).stripe, STRIPE_PAUSE);
});

test("a complimentary membership, or none, has no bill to pause", () => {
  const comped = { stripe_subscription_id: "sub_old", subscription_status: "comped" };
  const plan = listingPausePlan("pause", comped, { paused_at: null });
  assert.equal(plan.stripe, null);
  assert.equal(plan.undo, null);
  assert.ok(plan.pausedAt);
  const none = { stripe_subscription_id: null, subscription_status: null };
  assert.equal(listingPausePlan("resume", none, { paused_at: "2026-12-01T00:00:00Z" }).stripe, null);
});

test("asking for the state the listing is already in changes nothing", () => {
  const paying = { stripe_subscription_id: "sub_1", subscription_status: "active" };
  const already = listingPausePlan("pause", paying, { paused_at: "2026-12-01T00:00:00Z" });
  assert.equal(already.unchanged, true);
  assert.equal(already.pausedAt, "2026-12-01T00:00:00Z");
  assert.equal(already.stripe, null);
  const live = listingPausePlan("resume", paying, { paused_at: null });
  assert.equal(live.unchanged, true);
  assert.equal(live.pausedAt, null);
  assert.equal(live.stripe, null);
});

console.log(`\n${n} checks passed`);
