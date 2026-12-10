-- =============================================================================
-- Georgia's license lookup moved to GOALS.
-- -----------------------------------------------------------------------------
-- The Georgia Secretary of State retired the old verification site
-- (https://verify.sos.ga.gov/verification/) in favor of the Georgia Online
-- Application Licensing System (GOALS), whose public "Professional Licensee
-- Search" is the primary source verification for every Professional Licensing
-- Board, the Composite Board of Professional Counselors, Social Workers and
-- Marriage and Family Therapists included. Checked on 2026-12-10.
--
-- Only the behavioral_health row changes: Georgia has no separate psychology
-- row, and the medical row points at the Composite Medical Board, which runs
-- its own lookup.
--
-- Re-running is harmless: the row keeps its id.
-- =============================================================================

update public.state_boards
set verify_url = 'https://goals.sos.ga.gov/GASOSOneStop/s/licensee-search',
    notes      = 'Secretary of State GOALS licensee search (fill in at least two fields). One board for LPC, LCSW and LMFT.'
where state = 'GA'
  and profession = 'behavioral_health';
