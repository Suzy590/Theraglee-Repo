// "I'm full": pauses or resumes a therapist's listing, and their Stripe bill
// with it. The therapist flips the switch on the practice dashboard's
// Membership tab; this is the only thing that writes
// therapist_profiles.paused_at (the therapist_guard trigger freezes it for the
// browser), so the listing and the bill always move together.
//
//   POST { action: "pause" | "resume" }  with the therapist's session
//   -> { ok, paused_at, published }
//
// The decisions are in _shared/billing.ts (listingPausePlan). Stripe is
// updated first; if the database write then fails, Stripe is put back.
import { CORS, json, readBody } from "../_shared/http.ts";
import { admin, callerFrom, therapistFor } from "../_shared/supabase.ts";
import { stripeClient } from "../_shared/stripe.ts";
import { isPauseAction, listingPausePlan } from "../_shared/billing.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const caller = await callerFrom(req);
    if (!caller) return json({ error: "unauthorized", message: "Please sign in first." }, 401);
    const { profile } = caller;
    if (profile.role !== "therapist" && profile.role !== "admin") {
      return json({ error: "forbidden", message: "Only a therapist account has a listing to pause." }, 403);
    }

    const body = await readBody(req);
    const action = body.action;
    if (!isPauseAction(action)) {
      return json({ error: "bad_action", message: "Say whether to pause or resume." }, 400);
    }

    const listing = await therapistFor(profile.id);
    if (!listing) return json({ error: "no_listing", message: "Fill in your profile first." }, 400);

    const plan = listingPausePlan(action, profile, listing);
    if (plan.unchanged) {
      return json({ ok: true, paused_at: listing.paused_at, published: listing.published, unchanged: true });
    }

    // The bill first. A membership paid through Stripe stops being charged
    // (or starts again) before the listing changes, so a therapist is never
    // billed for a listing that is down.
    let stripe = null;
    if (plan.stripe) {
      stripe = stripeClient();
      if (!stripe) return json({ error: "billing_not_configured", message: "Stripe is not connected yet." }, 503);
      await stripe.subscriptions.update(profile.stripe_subscription_id!, plan.stripe);
    }

    const { data, error } = await admin.from("therapist_profiles")
      .update({ paused_at: plan.pausedAt })
      .eq("id", listing.id)
      .select("paused_at, published")
      .single();
    if (error) {
      if (stripe && plan.undo) {
        try { await stripe.subscriptions.update(profile.stripe_subscription_id!, plan.undo); }
        catch (undoErr) { console.error("could not put Stripe back after a failed pause", profile.id, undoErr); }
      }
      throw new Error(`listing update failed: ${error.message}`);
    }
    console.log(action, "listing", listing.id, plan.stripe ? "with Stripe collection" : "no Stripe bill");
    return json({ ok: true, paused_at: data.paused_at, published: data.published });
  } catch (err) {
    console.error(err);
    return json({ error: "server_error", message: String((err as Error)?.message ?? err) }, 500);
  }
});
