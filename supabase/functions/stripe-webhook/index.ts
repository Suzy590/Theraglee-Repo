// Stripe -> Supabase sync.
//
// verify_jwt is intentionally false: Stripe cannot present a Supabase JWT.
// Authenticity is established by verifying the Stripe webhook signature below;
// any request without a valid signature is rejected.
//
// Two endpoints in the Stripe Dashboard can point at this one function:
//   - the account endpoint (STRIPE_WEBHOOK_SECRET): subscriptions, invoices,
//     checkout, disputes, Radar;
//   - the Connect endpoint (STRIPE_CONNECT_WEBHOOK_SECRET, "listen to events on
//     connected accounts"): account.updated for therapists' payout accounts.
//
// Every event is recorded in stripe_events. A record is only marked processed
// after its handler succeeds, so a failed delivery is retried by Stripe instead
// of being swallowed as a duplicate.
import { admin, deleteAccount, loadConfig } from "../_shared/supabase.ts";
import { type Stripe, stripeClient } from "../_shared/stripe.ts";
import {
  connectStatus, deletionAfterSync, FOUNDING_TRIAL_DAYS, foundingSubscriptionDescription, foundingTrialAction,
  foundingTrialEnd, isFoundingPrice, isFoundingSetup, isPlanKey, isStaleSubscription, keepsComp, leavesFreePeriod,
  planForPrice, subscriptionExists, subscriptionPatch,
} from "../_shared/billing.ts";

const idOf = (x: unknown): string | null =>
  typeof x === "string" ? x : (x && typeof x === "object" && "id" in x ? String((x as { id: string }).id) : null);

/* --------------------------------------------------------- subscriptions */

async function syncSubscription(stripe: Stripe, subscriptionId: string) {
  // Always read the current object rather than trusting the event payload:
  // deliveries can arrive out of order, and the latest state is what matters.
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const customerId = idOf(sub.customer)!;

  let userId = (sub.metadata?.supabase_user_id as string) || null;
  if (!userId) {
    const { data } = await admin.from("profiles").select("id").eq("stripe_customer_id", customerId).maybeSingle();
    userId = data?.id ?? null;
  }
  if (!userId) { console.error("no profile for customer", customerId); return; }

  const { data: profile } = await admin
    .from("profiles").select("stripe_subscription_id, subscription_status, deletion_requested_at, founding_member")
    .eq("id", userId).maybeSingle();
  if (isStaleSubscription(profile?.stripe_subscription_id, sub)) {
    console.log("ignoring stale subscription", sub.id, "current is", profile?.stripe_subscription_id);
    return;
  }
  if (keepsComp(profile?.subscription_status, sub)) {
    console.log("ignoring ended subscription", sub.id, "for a complimentary membership");
    return;
  }

  const cfg = await loadConfig();
  const priceId = sub.items?.data?.[0]?.price?.id;
  // Prefer the price id; fall back to the plan we stamped in metadata at checkout.
  const stamped = sub.metadata?.plan;
  const plan = planForPrice(cfg, priceId) ?? (isPlanKey(stamped) ? stamped : null);
  // A subscription on the founding price makes (and keeps) a founding member;
  // one that ends or moves to another price gives the mark up with the rate.
  const founding = isFoundingPrice(cfg, priceId);
  // The free period belongs to the founding offer: a founding membership
  // switched to the regular monthly or yearly plan while still free starts
  // paying now. Stripe answers with another update, which lands here again.
  if (leavesFreePeriod(profile ?? {}, sub, founding)) {
    await stripe.subscriptions.update(sub.id, { trial_end: "now" });
    console.log("founding free period ended on plan change", sub.id);
  }
  const { patch, unpublishTherapist } = subscriptionPatch(sub, customerId, plan, founding);

  if (unpublishTherapist) {
    await admin.from("therapist_profiles").update({ published: false }).eq("user_id", userId);
  }
  const { error } = await admin.from("profiles").update(patch).eq("id", userId);
  if (error) throw new Error(`profile update failed: ${error.message}`);

  // A member who chose Delete my account keeps the time they paid for; the
  // account goes when the subscription ends. Turning renewal back on in the
  // billing portal withdraws the request.
  const pending = deletionAfterSync(profile?.deletion_requested_at, sub);
  if (pending === "clear") {
    await admin.from("profiles").update({ deletion_requested_at: null }).eq("id", userId);
  } else if (pending === "delete") {
    if (sub.status !== "canceled") {
      try { await stripe.subscriptions.cancel(sub.id); } catch (err) { console.warn("cancel on deletion", sub.id, err); }
    }
    const failed = await deleteAccount(userId);
    if (failed) {
      await alert("deletion_blocked", sub.id, customerId,
        `Could not delete account ${userId} after its membership ended: ${failed}. Close it by hand.`, null);
    }
  }
}

/* ------------------------------------------------ founding free period */

/**
 * Stripe warns three days before a trial ends. A founding membership is free
 * until its first match, so while the therapist still has none the trial is
 * pushed out again (FOUNDING_TRIAL_DAYS); the founding-billing function is
 * the only thing that lets it end, once the first match has arrived.
 */
async function trialWillEnd(stripe: Stripe, subscriptionId: string) {
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const userId = (sub.metadata?.supabase_user_id as string) || null;
  if (!userId) return;
  const cfg = await loadConfig();
  const founding = isFoundingPrice(cfg, sub.items?.data?.[0]?.price?.id);
  const { data: profile } = await admin.from("profiles")
    .select("founding_member, first_match_at").eq("id", userId).maybeSingle();
  if (foundingTrialAction(profile ?? {}, sub, founding) !== "extend") return;
  await stripe.subscriptions.update(sub.id, { trial_end: foundingTrialEnd(), proration_behavior: "none" });
  console.log("founding free period extended", sub.id);
}

/* ---------------------------------------------------- founding sign-up */

/**
 * The founding checkout only saves a card (billing.ts, "Founding sign-up",
 * says why). When Stripe reports it saved, the membership starts here: a
 * trialing subscription on the founding price with that card on file, the
 * same thing the subscription checkout used to create. Nothing is charged.
 *
 * Safe to run more than once for the same checkout: a membership the
 * customer already has on the founding price is synced, never doubled. If a
 * step fails the event is left unprocessed and Stripe delivers it again.
 */
async function startFoundingMembership(stripe: Stripe, s: Stripe.Checkout.Session) {
  const userId = s.metadata?.supabase_user_id || s.client_reference_id || null;
  const customerId = idOf(s.customer);
  if (!userId || !customerId) throw new Error(`founding sign-up ${s.id} has no member or customer`);

  const cfg = await loadConfig();
  const priceId = (cfg.price_therapist_founding ?? "").trim();
  if (!priceId) throw new Error(`founding sign-up ${s.id}: no founding price is set`);

  const had = await stripe.subscriptions.list({ customer: customerId, price: priceId, status: "all", limit: 20 });
  const already = had.data.find((x) => subscriptionExists(x.status));
  if (already) { await syncSubscription(stripe, already.id); return; }

  const intentId = idOf(s.setup_intent);
  if (!intentId) throw new Error(`founding sign-up ${s.id} has no setup intent`);
  const intent = await stripe.setupIntents.retrieve(intentId);
  const card = idOf(intent.payment_method);
  if (!card) throw new Error(`founding sign-up ${s.id} saved no card`);

  // The saved card is what pays once billing begins.
  await stripe.customers.update(customerId, { invoice_settings: { default_payment_method: card } });

  const sub = await stripe.subscriptions.create({
    customer: customerId,
    items: [{ price: priceId, quantity: 1 }],
    trial_period_days: FOUNDING_TRIAL_DAYS,
    trial_settings: { end_behavior: { missing_payment_method: "cancel" } },
    default_payment_method: card,
    description: foundingSubscriptionDescription(cfg.display_therapist_founding),
    ...(cfg.stripe_tax_enabled === "true" ? { automatic_tax: { enabled: true } } : {}),
    metadata: { supabase_user_id: userId, plan: "therapist", interval: "founding" },
  }, { idempotencyKey: `founding-membership-${s.id}` });

  await syncSubscription(stripe, sub.id);
}

/* ----------------------------------------------------- session payments */

async function checkoutCompleted(stripe: Stripe, s: Stripe.Checkout.Session) {
  if (isFoundingSetup(s)) {
    await startFoundingMembership(stripe, s);
    return;
  }

  if (s.mode === "subscription" && s.subscription) {
    const subId = idOf(s.subscription)!;
    // Make sure the subscription itself carries the member link for later events.
    if (s.metadata?.supabase_user_id) {
      const sub = await stripe.subscriptions.retrieve(subId);
      if (!sub.metadata?.supabase_user_id) {
        await stripe.subscriptions.update(subId, {
          metadata: { ...sub.metadata, supabase_user_id: s.metadata.supabase_user_id, plan: s.metadata.plan ?? "" },
        });
      }
    }
    await syncSubscription(stripe, subId);
    return;
  }

  if (s.mode === "payment" && s.metadata?.kind === "session") {
    const paid = s.payment_status === "paid";
    const { error } = await admin.from("session_payments").update({
      status: paid ? "paid" : "pending",
      payment_intent_id: idOf(s.payment_intent),
      payer_email: s.customer_details?.email ?? null,
      amount_cents: s.amount_total ?? undefined,
      paid_at: paid ? new Date().toISOString() : null,
    }).eq("checkout_session_id", s.id);
    if (error) throw new Error(`session payment update failed: ${error.message}`);
  }
}

async function chargeRefunded(ch: Stripe.Charge) {
  const pi = idOf(ch.payment_intent);
  if (!pi) return;
  const full = ch.refunded || (ch.amount_refunded >= ch.amount);
  await admin.from("session_payments").update({
    status: full ? "refunded" : "partially_refunded",
    refunded_cents: ch.amount_refunded,
    refunded_at: new Date().toISOString(),
  }).eq("payment_intent_id", pi);
}

/* --------------------------------------------------------------- alerts */

async function alert(kind: string, stripeId: string, customerId: string | null, summary: string, raw: unknown) {
  let userId: string | null = null;
  if (customerId) {
    const { data } = await admin.from("profiles").select("id").eq("stripe_customer_id", customerId).maybeSingle();
    userId = data?.id ?? null;
  }
  await admin.from("billing_alerts").insert({ kind, stripe_id: stripeId, customer_id: customerId, user_id: userId, summary, raw });
}

/* -------------------------------------------------------------- connect */

async function accountUpdated(acct: Stripe.Account) {
  const { error } = await admin.from("therapist_profiles").update({
    stripe_account_status: connectStatus(acct),
    charges_enabled: !!acct.charges_enabled,
    payouts_enabled: !!acct.payouts_enabled,
  }).eq("stripe_account_id", acct.id);
  if (error) throw new Error(`account update failed: ${error.message}`);
}

/* ----------------------------------------------------------------- main */

async function verifiedEvent(stripe: Stripe, raw: string, sig: string): Promise<Stripe.Event | null> {
  const secrets = [Deno.env.get("STRIPE_WEBHOOK_SECRET"), Deno.env.get("STRIPE_CONNECT_WEBHOOK_SECRET")]
    .filter((s): s is string => !!s);
  for (const secret of secrets) {
    try { return await stripe.webhooks.constructEventAsync(raw, sig, secret); } catch { /* try the next */ }
  }
  return null;
}

Deno.serve(async (req) => {
  const stripe = stripeClient();
  if (!stripe || !Deno.env.get("STRIPE_WEBHOOK_SECRET")) {
    return new Response("billing not configured", { status: 503 });
  }
  const sig = req.headers.get("stripe-signature");
  if (!sig) return new Response("missing signature", { status: 400 });

  const raw = await req.text();
  const event = await verifiedEvent(stripe, raw, sig);
  if (!event) {
    console.error("signature verification failed");
    return new Response("invalid signature", { status: 400 });
  }

  // Idempotency: Stripe retries, and we must not double-apply — but a delivery
  // whose handler failed must be allowed to run again.
  const { data: seen } = await admin.from("stripe_events").select("processed_at").eq("id", event.id).maybeSingle();
  if (seen?.processed_at) return new Response("ok (duplicate)", { status: 200 });
  if (!seen) {
    await admin.from("stripe_events").insert({ id: event.id, type: event.type, account: event.account ?? null });
  }

  try {
    const obj = event.data.object as any;
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await checkoutCompleted(stripe, obj as Stripe.Checkout.Session);
        break;

      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
      case "customer.subscription.paused":
      case "customer.subscription.resumed":
        await syncSubscription(stripe, (obj as Stripe.Subscription).id);
        break;

      case "customer.subscription.trial_will_end":
        await trialWillEnd(stripe, (obj as Stripe.Subscription).id);
        break;

      case "invoice.paid":
      case "invoice.payment_failed":
      case "invoice.payment_action_required": {
        // Stripe has already moved the subscription's status (past_due, active…);
        // re-reading it keeps us exactly in step, whatever order events arrive in.
        const subId = idOf(obj.subscription) ?? idOf(obj.parent?.subscription_details?.subscription);
        if (subId) await syncSubscription(stripe, subId);
        break;
      }

      case "account.updated":
        await accountUpdated(obj as Stripe.Account);
        break;

      case "charge.refunded":
        await chargeRefunded(obj as Stripe.Charge);
        break;

      case "charge.dispute.created": {
        const d = obj as Stripe.Dispute;
        const pi = idOf(d.payment_intent);
        if (pi) await admin.from("session_payments").update({ status: "disputed" }).eq("payment_intent_id", pi);
        await alert("dispute", d.id, null,
          `Dispute of ${(d.amount / 100).toFixed(2)} ${d.currency.toUpperCase()} (${d.reason}) on charge ${idOf(d.charge)}`, d);
        break;
      }

      case "radar.early_fraud_warning.created": {
        const w = obj as Stripe.Radar.EarlyFraudWarning;
        await alert("early_fraud_warning", w.id, null,
          `Radar early fraud warning (${w.fraud_type}) on charge ${idOf(w.charge)} — consider refunding before it becomes a dispute`, w);
        break;
      }

      default:
        // Recorded in stripe_events, nothing to apply.
        break;
    }
  } catch (err) {
    console.error("handler error", event.type, err);
    await admin.from("stripe_events").update({ error: String((err as Error)?.message ?? err) }).eq("id", event.id);
    return new Response("handler error", { status: 500 });
  }

  await admin.from("stripe_events").update({ processed_at: new Date().toISOString(), error: null }).eq("id", event.id);
  return new Response("ok", { status: 200 });
});
