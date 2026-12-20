/* ==========================================================================
   Membership — the one place for what a member account includes.

   Member accounts are free and carry everything (since December 19, 2026):
   there are no Basic or Premium plans to sell, no prices to show and
   nothing for a member to cancel. The landing page, the plans page, the
   dashboard and the account page all render the same card from here, so
   the pitch never drifts between them. Therapist membership is separate
   and still paid; its founding offer is further down.
   ========================================================================== */

export const PLANS_INTRO = {
  title: 'Free for members. All of it.',
  lede: 'A member account is free, asks for no card, and opens everything on Theraglee. Registering takes about twenty seconds.',
};

export const PLANS_NOTE =
  'No card, no bill, nothing to cancel. Your journal entries and tracking history stay yours and private.';

// Level 3 is what every member gets (see TIERS in app.js). One plan, so the
// list is everything a member can do, grouped the way the dashboard is.
export const PLANS = [
  { key: 'member', level: 3, name: 'Free membership', featured: true,
    feats: [
      'Browse the therapist directory, no account needed',
      'Your private dashboard with mood tracking and patterns over time',
      'Extensive library of mental health articles',
      'Tons of self-discovery tools',
      'Daily mental health quotes, tips, fun facts, and affirmations',
      'Journal prompts with your own private journal',
      'Mental health checklists',
      'Themed daily challenges, from a week to a full year',
      'Every mental health quiz and interactive worksheet',
      'Mental health trivia',
      'Downloadable desktop pet',
      'Music playlists by genre and mood',
      'Local mental health resource map',
      'Mandalas to print or color online',
      'Goals and a personal trail map that grows as you show up',
      'Theraglee Match Mode — let the right therapist find you',
    ],
    cta: { label: 'Create my free account', href: 'signup.html' } },
];

/**
 * The therapist founding offer (free until the first member match, then the
 * founding rate locked in), from the same app_config keys the admin screen
 * writes (founding_enabled, price_therapist_founding,
 * display_therapist_founding, founding_spots, founding_deadline). Mirrors
 * foundingOffer() in supabase/functions/_shared/billing.ts — keep the two in
 * step. The server is the one that decides at checkout; this only chooses
 * what the page shows.
 */
export function foundingOffer(cfg, now = new Date()) {
  const priceId = (cfg.price_therapist_founding || '').trim();
  const spotsRaw = parseInt(cfg.founding_spots || '', 10);
  const spots = Number.isFinite(spotsRaw) && spotsRaw > 0 ? spotsRaw : null;
  const deadline = (cfg.founding_deadline || '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(deadline);
  const end = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 23, 59, 59, 999)) : null;

  let closedBecause = null;
  if (cfg.founding_enabled !== 'true') closedBecause = 'off';
  else if (!priceId) closedBecause = 'no_price';
  else if (end && now.getTime() > end.getTime()) closedBecause = 'expired';

  return {
    open: closedBecause === null,
    closedBecause,
    priceId,
    rate: (cfg.display_therapist_founding || '').trim(),
    spots,
    deadline,
    // "December 31, 2026" for the page; '' when there is no deadline.
    deadlineText: end ? end.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '',
  };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** The membership card. `level` is the viewer's level (0 for a visitor): a
 *  signed-in member sees "Your membership" in place of the sign-up button. */
export function tierCards({ level = 0 } = {}) {
  return `<div class="tiers one">${PLANS.map((p) => {
    const mine = level >= p.level;
    const cta = mine ? `<span class="btn ghost block tier-current">Your membership</span>`
              : `<a class="btn block" href="${p.cta.href}">${esc(p.cta.label)}</a>`;
    return `<div class="tier featured">
      <span class="flag">Everything included</span>
      <h3>${esc(p.name)}</h3>
      <div class="price">$0<small> forever</small></div><span class="alt">no card required</span>
      <ul>${p.feats.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
      ${cta}
    </div>`;
  }).join('')}</div>`;
}
