// Runs the stripe-checkout and stripe-webhook Edge Functions under plain Node,
// with Stripe and Supabase replaced by fakes, and checks the founding sign-up:
//
//   - the founding checkout only saves a card: no price, no free days, no
//     date, nothing Stripe could describe as "730 days free";
//   - when Stripe reports the card saved, the webhook starts the membership
//     once (a trialing subscription on the founding price, that card on
//     file), however many times the event arrives;
//   - every other checkout is untouched.
//
//   node tests/founding-signup/check.mjs
//
// The functions' imports of `jsr:@supabase/supabase-js` and `npm:stripe` are
// pointed at tests/founding-billing/stubs/ by a resolve hook, `Deno` is a
// small stand-in, and Node's built-in TypeScript stripping does the rest.
// Exits non-zero on the first failed assertion.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { FOUNDING_TRIAL_DAYS, foundingCheckoutNote } from "../../supabase/functions/_shared/billing.ts";

const stub = (name) => new URL(`../founding-billing/stubs/${name}`, import.meta.url).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("jsr:@supabase/supabase-js")) return { url: stub("supabase-js.mjs"), shortCircuit: true };
    if (specifier.startsWith("npm:stripe")) return { url: stub("stripe.mjs"), shortCircuit: true };
    return nextResolve(specifier, context);
  },
});

/* ------------------------------------------------------------ the fakes -- */

const THERAPIST = "11111111-1111-4111-8111-111111111111";
const MEMBER = "22222222-2222-4222-8222-222222222222";
const ADMIN = "33333333-3333-4333-8333-333333333333";
const PRICES = {
  price_therapist_founding: "price_founding", price_therapist_monthly: "price_t_month",
  price_therapist_yearly: "price_t_year", price_premium_monthly: "price_p_month",
  price_premium_yearly: "price_p_year", price_basic_monthly: "price_b_month", price_basic_yearly: "price_b_year",
};

const world = {};
function reset() {
  world.config = {
    stripe_enabled: "true", stripe_tax_enabled: "false", founding_enabled: "true",
    display_therapist_founding: "20", founding_spots: "150", founding_deadline: "2099-12-31", ...PRICES,
  };
  const blank = {
    tier: "free", full_name: null, stripe_customer_id: null, stripe_subscription_id: null,
    subscription_status: null, deletion_requested_at: null, founding_member: false, cancel_at_period_end: false,
    current_period_end: null,
  };
  world.profiles = [
    { ...blank, id: THERAPIST, role: "therapist", email: "ada@practice.example", stripe_customer_id: "cus_ada" },
    { ...blank, id: MEMBER, role: "member", email: "mel@example.com", stripe_customer_id: "cus_mel" },
    { ...blank, id: ADMIN, role: "admin", email: "owner@theraglee.example", subscription_status: "comped" },
  ];
  world.events = [];            // stripe_events rows
  world.listings = [];          // therapist_profiles rows
  world.sessions = [];          // Checkout Sessions asked for: { params, options }
  world.portals = [];
  world.subs = [];              // subscriptions Stripe holds
  world.created = [];           // subscriptions.create calls: { params, options }
  world.customerUpdates = [];
  world.intents = { seti_1: { id: "seti_1", payment_method: "pm_card_ada" } };
  world.createFails = null;     // an error message, or null
  world.keys = new Map();       // idempotency keys Stripe has seen
}

const tables = () => ({
  profiles: world.profiles,
  stripe_events: world.events,
  therapist_profiles: world.listings,
  billing_alerts: [],
  session_payments: [],
  app_config: Object.entries(world.config).map(([key, value]) => ({ key, value })),
});

function from(name) {
  const filters = [];
  let op = "select", values = null, lim = Infinity;
  const run = async () => {
    const rows = tables()[name];
    if (!rows) throw new Error(`the fake database has no table ${name}`);
    if (op === "insert") { rows.push({ processed_at: null, error: null, ...values }); return { data: null, error: null }; }
    const hit = rows.filter((r) => filters.every((f) => f(r)));
    if (op === "update") { hit.forEach((r) => Object.assign(r, values)); return { data: null, error: null }; }
    return { data: hit.slice(0, lim), error: null };
  };
  const q = {
    select: () => q,
    update: (v) => { op = "update"; values = v; return q; },
    insert: (v) => { op = "insert"; values = v; return q; },
    eq: (c, v) => { filters.push((r) => r[c] === v); return q; },
    is: (c, v) => { filters.push((r) => (r[c] ?? null) === v); return q; },
    limit: (n) => { lim = n; return q; },
    maybeSingle: () => run().then((r) => ({ data: r.data?.[0] ?? null, error: r.error })),
    then: (resolve, reject) => run().then(resolve, reject),
  };
  return q;
}

globalThis.__fakeSupabase = {
  from,
  // A session token is just the account's id here.
  auth: {
    getUser: async (jwt) => world.profiles.some((p) => p.id === jwt)
      ? { data: { user: { id: jwt, email: world.profiles.find((p) => p.id === jwt).email } }, error: null }
      : { data: { user: null }, error: { message: "no session" } },
  },
};

const copy = (x) => structuredClone(x);
let nextSub = 0;
globalThis.__fakeStripe = {
  customers: {
    create: async () => ({ id: "cus_new" }),
    update: async (id, params) => { world.customerUpdates.push({ id, ...params }); return { id }; },
  },
  billingPortal: { sessions: { create: async (params) => { world.portals.push(params); return { url: "https://billing.test/portal" }; } } },
  checkout: {
    sessions: {
      create: async (params, options) => {
        world.sessions.push({ params, options });
        return { id: `cs_${world.sessions.length}`, url: `https://pay.test/cs_${world.sessions.length}` };
      },
    },
  },
  setupIntents: {
    retrieve: async (id) => {
      if (!world.intents[id]) throw new Error(`No such setupintent: ${id}`);
      return copy(world.intents[id]);
    },
  },
  subscriptions: {
    list: async ({ customer, price, status }) => ({
      has_more: false,
      data: world.subs.filter((s) => (!customer || s.customer === customer)
        && (!price || s.items.data[0].price.id === price)
        && (!status || status === "all" || s.status === status)).map(copy),
    }),
    retrieve: async (id) => {
      const s = world.subs.find((x) => x.id === id);
      if (!s) throw new Error(`No such subscription: ${id}`);
      return copy(s);
    },
    create: async (params, options) => {
      if (world.createFails) throw new Error(world.createFails);
      const key = options?.idempotencyKey;
      if (key && world.keys.has(key)) return copy(world.keys.get(key));
      world.created.push({ params, options });
      const trial = params.trial_period_days ?? 0;
      const sub = {
        id: `sub_${++nextSub}`, status: trial ? "trialing" : "active", customer: params.customer,
        cancel_at_period_end: false, metadata: params.metadata ?? {}, description: params.description ?? null,
        default_payment_method: params.default_payment_method ?? null,
        trial_end: trial ? Math.floor(Date.now() / 1000) + trial * 86400 : null,
        items: { data: [{ price: { id: params.items[0].price },
          current_period_end: Math.floor(Date.now() / 1000) + (trial || 30) * 86400 }] },
      };
      world.subs.push(sub);
      if (key) world.keys.set(key, sub);
      return copy(sub);
    },
    update: async (id, params) => {
      const s = world.subs.find((x) => x.id === id);
      if (params.metadata) s.metadata = params.metadata;
      return copy(s);
    },
    cancel: async (id) => { const s = world.subs.find((x) => x.id === id); s.status = "canceled"; return copy(s); },
  },
  // The signature check itself is Stripe's; here a delivery is genuine when it says so.
  webhooks: {
    constructEventAsync: async (raw, signature) => {
      if (signature !== "genuine") throw new Error("signature mismatch");
      return JSON.parse(raw);
    },
  },
};

const env = {
  SUPABASE_URL: "http://fake.local", SUPABASE_SERVICE_ROLE_KEY: "service-role", SITE_URL: "https://theraglee.com",
  STRIPE_SECRET_KEY: "sk_test_fake", STRIPE_WEBHOOK_SECRET: "whsec_fake",
};
let served;
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { served = h; } };

await import("../../supabase/functions/stripe-checkout/index.ts");
const checkoutFn = served;
await import("../../supabase/functions/stripe-webhook/index.ts");
const webhookFn = served;
assert.ok(typeof checkoutFn === "function" && typeof webhookFn === "function" && checkoutFn !== webhookFn);

/** Runs a function quietly: its own log lines are kept off the test output. */
async function quietly(fn) {
  const { log, warn, error } = console;
  console.log = console.warn = console.error = () => {};
  try { return await fn(); } finally { Object.assign(console, { log, warn, error }); }
}

/** A signed-in account asks to start a checkout, as the site's buttons do. */
const checkout = (who, body) => quietly(async () => {
  const res = await checkoutFn(new Request("https://fake.local/functions/v1/stripe-checkout", {
    method: "POST", headers: { "Content-Type": "application/json", ...(who ? { Authorization: `Bearer ${who}` } : {}) },
    body: JSON.stringify({ return_url: "https://theraglee.com", ...body }),
  }));
  return { status: res.status, body: await res.json() };
});

/** Stripe delivers an event to the webhook. */
let nextEvent = 0;
const deliver = (type, object, { id = `evt_${++nextEvent}`, signature = "genuine" } = {}) => quietly(async () => {
  const res = await webhookFn(new Request("https://fake.local/functions/v1/stripe-webhook", {
    method: "POST", headers: { "stripe-signature": signature }, body: JSON.stringify({ id, type, data: { object } }),
  }));
  return { status: res.status, text: await res.text(), id };
});

/** What Stripe sends when the founding checkout's card has been saved. */
const cardSaved = (over = {}) => ({
  id: "cs_live_founding_1", object: "checkout.session", mode: "setup", customer: "cus_ada", setup_intent: "seti_1",
  subscription: null, client_reference_id: THERAPIST,
  metadata: { supabase_user_id: THERAPIST, plan: "therapist", interval: "founding" }, ...over,
});

const profile = (id) => world.profiles.find((p) => p.id === id);

let n = 0;
const test = async (name, fn) => { reset(); await fn(); n++; console.log("ok -", name); };

/* ------------------------------------------------------- the checkout -- */

await test("the founding checkout only saves a card: no price, no free days, no date", async () => {
  const r = await checkout(THERAPIST, { plan: "therapist", interval: "founding" });
  assert.deepEqual(r, { status: 200, body: { url: "https://pay.test/cs_1" } });
  assert.equal(world.sessions.length, 1);
  const { params, options } = world.sessions[0];

  assert.equal(params.mode, "setup");
  assert.equal(params.customer, "cus_ada");
  assert.deepEqual(params.payment_method_types, ["card"]);
  // Nothing Stripe could turn into "730 days free, then $20.00 per month starting ...".
  for (const key of ["line_items", "subscription_data", "allow_promotion_codes", "payment_method_collection",
    "automatic_tax", "tax_id_collection"]) {
    assert.equal(key in params, false, `${key} is not sent`);
  }
  assert.doesNotMatch(JSON.stringify(params), /trial|730|price_founding/);

  // The terms are ours, word for word, above the button.
  assert.equal(params.custom_text.submit.message, foundingCheckoutNote("20"));

  // What the webhook needs to start the membership afterwards.
  assert.deepEqual(params.metadata, { supabase_user_id: THERAPIST, plan: "therapist", interval: "founding" });
  assert.deepEqual(params.setup_intent_data.metadata, params.metadata);
  assert.equal(params.client_reference_id, THERAPIST);

  assert.equal(params.success_url,
    "https://theraglee.com/therapist-dashboard.html?checkout=success&offer=founding&session_id={CHECKOUT_SESSION_ID}");
  assert.equal(params.cancel_url, "https://theraglee.com/pricing.html?checkout=cancelled");
  assert.match(options.idempotencyKey, /^checkout-card-/);
});

await test("with Stripe Tax on, the founding checkout asks for the address and nothing a card-only page cannot have", async () => {
  world.config.stripe_tax_enabled = "true";
  await checkout(THERAPIST, { plan: "therapist", interval: "founding" });
  const { params } = world.sessions[0];
  assert.equal(params.mode, "setup");
  assert.equal(params.billing_address_collection, "required");
  assert.deepEqual(params.customer_update, { address: "auto", name: "auto" });
  assert.equal("automatic_tax" in params, false);
  assert.equal("tax_id_collection" in params, false);
});

await test("the regular therapist checkout is the subscription it always was", async () => {
  await checkout(THERAPIST, { plan: "therapist", interval: "monthly" });
  const { params, options } = world.sessions[0];
  assert.equal(params.mode, "subscription");
  assert.deepEqual(params.line_items, [{ price: "price_t_month", quantity: 1 }]);
  assert.equal(params.allow_promotion_codes, true);
  assert.deepEqual(params.subscription_data, { metadata: { supabase_user_id: THERAPIST, plan: "therapist", interval: "monthly" } });
  assert.equal("custom_text" in params, false);
  assert.equal("payment_method_types" in params, false);
  assert.equal(params.success_url,
    "https://theraglee.com/therapist-dashboard.html?checkout=success&session_id={CHECKOUT_SESSION_ID}");
  assert.match(options.idempotencyKey, /^checkout-11111111/);
});

await test("a member is turned away: member accounts are free and the member plans are not sold", async () => {
  for (const plan of ["premium", "basic"]) {
    const r = await checkout(MEMBER, { plan, interval: "yearly" });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, "members_free");
    assert.match(r.body.message, /free/);
  }
  // Not to the administrator either, who may otherwise test checkouts.
  const r = await checkout(ADMIN, { plan: "premium", interval: "monthly" });
  assert.equal(r.body.error, "members_free");
  assert.equal(world.sessions.length, 0);
});

await test("the founding checkout still closes with the offer, fills up, and is not sold twice", async () => {
  world.config.founding_enabled = "false";
  let r = await checkout(THERAPIST, { plan: "therapist", interval: "founding" });
  assert.equal(r.status, 409); assert.equal(r.body.error, "founding_closed");
  // The administrator can still try it with the switch off, and gets the same card-only page.
  r = await checkout(ADMIN, { plan: "therapist", interval: "founding" });
  assert.equal(r.status, 200); assert.equal(world.sessions[0].params.mode, "setup");

  reset();
  world.config.founding_spots = "1";
  world.subs.push({ id: "sub_taken", status: "trialing", customer: "cus_other", metadata: {},
    items: { data: [{ price: { id: "price_founding" } }] } });
  r = await checkout(THERAPIST, { plan: "therapist", interval: "founding" });
  assert.equal(r.status, 409); assert.equal(r.body.error, "founding_full");
  assert.equal(world.sessions.length, 0);

  reset();
  Object.assign(profile(THERAPIST), { stripe_subscription_id: "sub_mine", subscription_status: "trialing" });
  r = await checkout(THERAPIST, { plan: "therapist", interval: "founding" });
  assert.deepEqual(r.body, { url: "https://billing.test/portal", portal: true });
  assert.equal(world.sessions.length, 0);

  reset();
  r = await checkout(null, { plan: "therapist", interval: "founding" });
  assert.equal(r.status, 401);
});

/* -------------------------------------------------------- the webhook -- */

await test("card saved: the membership starts free, on the founding price, with that card on file", async () => {
  const r = await deliver("checkout.session.completed", cardSaved());
  assert.equal(r.status, 200);

  assert.equal(world.created.length, 1);
  const { params, options } = world.created[0];
  assert.equal(params.customer, "cus_ada");
  assert.deepEqual(params.items, [{ price: "price_founding", quantity: 1 }]);
  assert.equal(params.trial_period_days, FOUNDING_TRIAL_DAYS);
  assert.deepEqual(params.trial_settings, { end_behavior: { missing_payment_method: "cancel" } });
  assert.equal(params.default_payment_method, "pm_card_ada");
  assert.equal(params.description, "Founding membership: free until your first member match, then $20 a month");
  assert.deepEqual(params.metadata, { supabase_user_id: THERAPIST, plan: "therapist", interval: "founding" });
  assert.equal("automatic_tax" in params, false);
  assert.equal(options.idempotencyKey, "founding-membership-cs_live_founding_1");

  // The saved card is the one invoices will use once billing begins.
  assert.deepEqual(world.customerUpdates, [{ id: "cus_ada", invoice_settings: { default_payment_method: "pm_card_ada" } }]);

  // And the site knows: a founding member, free period running.
  const p = profile(THERAPIST);
  assert.equal(p.subscription_status, "trialing");
  assert.equal(p.founding_member, true);
  assert.equal(p.role, "therapist");
  assert.equal(p.stripe_subscription_id, world.subs[0].id);
  assert.ok(p.current_period_end);
  assert.ok(world.events.find((e) => e.id === r.id).processed_at);
});

await test("the same card-saved news arriving again never starts a second membership", async () => {
  const first = await deliver("checkout.session.completed", cardSaved());
  // The very same delivery, repeated.
  const repeat = await deliver("checkout.session.completed", cardSaved(), { id: first.id });
  assert.equal(repeat.text, "ok (duplicate)");
  // A new delivery about the same checkout.
  const again = await deliver("checkout.session.completed", cardSaved());
  assert.equal(again.status, 200);
  // And the subscription's own "created" event, which Stripe sends as well.
  await deliver("customer.subscription.created", { id: world.subs[0].id });

  assert.equal(world.created.length, 1);
  assert.equal(world.subs.length, 1);
  assert.equal(profile(THERAPIST).founding_member, true);
});

await test("if Stripe has no card for the checkout, nothing starts and Stripe is asked to try again", async () => {
  world.intents.seti_1.payment_method = null;
  const r = await deliver("checkout.session.completed", cardSaved());
  assert.equal(r.status, 500);
  assert.equal(world.created.length, 0);
  assert.equal(profile(THERAPIST).subscription_status, null);
  const row = world.events.find((e) => e.id === r.id);
  assert.equal(row.processed_at, null);
  assert.match(row.error, /saved no card/);

  // Stripe's retry, once the card is there, goes through.
  world.intents.seti_1.payment_method = "pm_card_ada";
  const retry = await deliver("checkout.session.completed", cardSaved(), { id: r.id });
  assert.equal(retry.status, 200);
  assert.equal(world.created.length, 1);
  assert.equal(profile(THERAPIST).founding_member, true);
});

await test("if starting the membership fails, the retry starts exactly one", async () => {
  world.createFails = "Stripe is unavailable";
  const r = await deliver("checkout.session.completed", cardSaved());
  assert.equal(r.status, 500);
  assert.equal(world.subs.length, 0);

  world.createFails = null;
  await deliver("checkout.session.completed", cardSaved(), { id: r.id });
  await deliver("checkout.session.completed", cardSaved());
  assert.equal(world.subs.length, 1);
  assert.equal(profile(THERAPIST).subscription_status, "trialing");
});

await test("with Stripe Tax on, the membership is started with automatic tax", async () => {
  world.config.stripe_tax_enabled = "true";
  await deliver("checkout.session.completed", cardSaved());
  assert.deepEqual(world.created[0].params.automatic_tax, { enabled: true });
});

await test("a card saved for anything else starts nothing", async () => {
  for (const metadata of [null, {}, { plan: "therapist", interval: "monthly" }, { plan: "premium", interval: "founding" }]) {
    const r = await deliver("checkout.session.completed", cardSaved({ metadata }));
    assert.equal(r.status, 200);
  }
  assert.equal(world.created.length, 0);
  assert.equal(world.customerUpdates.length, 0);
  assert.equal(profile(THERAPIST).subscription_status, null);
});

await test("a regular subscription checkout is still synced the way it was", async () => {
  world.subs.push({ id: "sub_premium", status: "active", customer: "cus_mel", cancel_at_period_end: false,
    metadata: { supabase_user_id: MEMBER, plan: "premium", interval: "monthly" },
    items: { data: [{ price: { id: "price_p_month" }, current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400 }] } });
  const r = await deliver("checkout.session.completed", {
    id: "cs_live_premium", object: "checkout.session", mode: "subscription", customer: "cus_mel",
    subscription: "sub_premium", metadata: { supabase_user_id: MEMBER, plan: "premium", interval: "monthly" },
  });
  assert.equal(r.status, 200);
  assert.equal(world.created.length, 0, "the webhook creates nothing for a subscription checkout");
  assert.equal(profile(MEMBER).tier, "premium");
  assert.equal(profile(MEMBER).subscription_status, "active");
  assert.equal(profile(MEMBER).founding_member, false);
});

await test("a delivery that is not signed by Stripe is refused", async () => {
  const r = await deliver("checkout.session.completed", cardSaved(), { signature: "forged" });
  assert.equal(r.status, 400);
  assert.equal(world.created.length, 0);
  assert.equal(world.events.length, 0);
});

console.log(`\n${n} checks passed`);
