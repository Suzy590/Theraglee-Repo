-- Extend the therapist founding offer to January 31, 2027.
--
-- The last day to join was December 31, 2026 (20260918120000_founding_member_offer.sql).
-- The offer itself is unchanged: free until the first member match, then the
-- founding rate locked in, for the first 150 therapists whose memberships go
-- live or anyone who joins before the deadline, whichever comes first. The
-- site, the practice dashboard and the stripe-checkout function all read this
-- row (foundingOffer() in site/assets/plans.js and
-- supabase/functions/_shared/billing.ts), so nothing else needs to change.
-- The admin screen (/admin.html, Stripe setup) edits the same row.
update public.app_config
   set value = '2027-01-31'
 where key = 'founding_deadline'
   and value = '2026-12-31';
