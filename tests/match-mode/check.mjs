// Checks that the Match Mode matching rules in
// supabase/migrations/20261008150000_match_mode_matching.sql use the same keys
// and labels as site/assets/match.js and site/assets/lists.js, so a member's
// answers and a therapist's listing are compared on words that exist.
//
//   node tests/match-mode/check.mjs
//
// Exits non-zero on the first failed assertion.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { SPECIALTIES, AGE_RANGES as AGES_SEEN, PARTICIPANTS, PROVIDER_TYPES, STATES,
         PSYCHIATRIST_LICENSES, PSYCHIATRIST_DEGREES, psychiatristLicenseType, isPsychiatristLicense } from "../../site/assets/lists.js";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const sql = readFileSync(here("../../supabase/migrations/20261008150000_match_mode_matching.sql"), "utf8");
// Psychiatrists: the kind of listing, who the member wants, and the medical boards.
const psy = readFileSync(here("../../supabase/migrations/20261208180000_psychiatrists.sql"), "utf8");
// match.js imports app.js, which loads the Supabase client from the network,
// so its lists are read from the source instead.
const matchSrc = readFileSync(here("../../site/assets/match.js"), "utf8");
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("ok -", name); };

const keysIn = (src, name) => {
  const block = src.match(new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\];`))[1];
  return [...block.matchAll(/\['([a-z_]+)',/g)].map((m) => m[1]);
};
const MEMBER_AGES = [...matchSrc.match(/export const AGE_RANGES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const GENDERS = keysIn(matchSrc, "GENDERS");
const SESSION_FOR = keysIn(matchSrc, "SESSION_FOR");
const PROVIDERS = keysIn(matchSrc, "PROVIDERS");

test("Life Coaching is gone from the specialties, and the Match Mode topics are the specialties", () => {
  assert.ok(!SPECIALTIES.includes("Life Coaching"));
  assert.match(matchSrc, /export const MATCH_TOPICS = SPECIALTIES;/);
  assert.match(matchSrc, /export const MATCH_TOPICS_MAX = 3;/);
  assert.match(sql, /cardinality\(p_topics\) <= 3/);
  assert.match(sql, /check \(public\.match_topics_ok\(match_topics\)\)/);
  assert.match(sql, /array_remove\(specialties, 'Life Coaching'\)/);
});

test("every member age range maps to one of the Ages seen chips", () => {
  const fallback = sql.match(/when '65\+'\s+then 'Senior adults'\s+else '([^']+)' end/)[1];
  assert.ok(AGES_SEEN.includes(fallback), `${fallback} is not an Ages seen chip`);
  for (const range of MEMBER_AGES) {
    const m = sql.match(new RegExp(`when '${range.replace("+", "\\+")}'\\s+then '([^']+)'`));
    const target = m ? m[1] : fallback;
    assert.ok(AGES_SEEN.includes(target), `${range} maps to ${target}, not an Ages seen chip`);
  }
});

test("the genders a therapist can pick are the member's choices, minus prefer_not", () => {
  const allowed = sql.match(/genders_seen <@ array\[([^\]]*)\]/)[1].match(/'([a-z_]+)'/g).map((s) => s.slice(1, -1));
  assert.deepEqual(allowed, GENDERS.filter((g) => g !== "prefer_not"));
  assert.match(sql, /p\.match_gender = 'prefer_not'/, "prefer_not fits everyone");
});

test("who the sessions are for uses the keys the window offers, each mapped to a Who you see chip", () => {
  const allowed = sql.match(/match_session_for in \(([^)]*)\)/)[1].match(/'([a-z]+)'/g).map((s) => s.slice(1, -1));
  assert.deepEqual(allowed, SESSION_FOR);
  const fallback = sql.match(/when 'family' then 'Families'\s+else '([^']+)' end/)[1];
  for (const k of SESSION_FOR) {
    const m = sql.match(new RegExp(`when '${k}' then '([^']+)'`));
    const target = m ? m[1] : fallback;
    assert.ok(PARTICIPANTS.includes(target), `${k} maps to ${target}, not a Who you see chip`);
  }
});

test("the old short topic list is folded into specialty names that exist", () => {
  const map = [...sql.matchAll(/when '([^']+)'\s+then '([^']+)'/g)]
    .filter(([, from]) => ["Panic", "Life transition", "Grief/loss", "Relationship issues", "Family issues", "Trauma"].includes(from));
  assert.equal(map.length, 6);
  for (const [, from, to] of map) assert.ok(SPECIALTIES.includes(to), `${from} maps to ${to}, not a specialty`);
});

test("cash fits everyone, and video means anywhere in the state", () => {
  assert.match(sql, /p\.match_insurance in \('self_pay', 'unsure'\)/);
  assert.match(sql, /match_in_state\(t\.license_states, p\.zip\)/);
  assert.match(sql, /match_nearby\(t\.locations, p\.zip\)/);
  assert.match(sql, /p\.match_session_for as session_for/, "the view exposes session_for");
  assert.match(sql, /p\.match_session_for\s*\n\s+from public\.profiles p where p\.id = auth\.uid\(\)/, "my_access() returns match_session_for");
});

test("a listing is a therapist or a psychiatrist, and the member asks for one or both", () => {
  const kinds = PROVIDER_TYPES.map(([k]) => k);
  const listing = psy.match(/check \(provider_type in \(([^)]*)\)\)/)[1].match(/'([a-z]+)'/g).map((v) => v.slice(1, -1));
  assert.deepEqual(listing, kinds);
  const wanted = psy.match(/match_provider in \(([^)]*)\)/)[1].match(/'([a-z]+)'/g).map((v) => v.slice(1, -1));
  assert.deepEqual(wanted, PROVIDERS);
  assert.deepEqual(PROVIDERS, [...kinds, "both"], "the member's choices are the listing kinds plus both");
  assert.match(psy, /coalesce\(p\.match_provider, 'therapist'\) in \('both', t\.provider_type\)/, "match_fits honors the answer");
  assert.match(psy, /coalesce\(p\.match_provider, 'therapist'\) as provider\n/, "the view exposes provider");
  assert.match(psy, /p\.mood_reminder, p\.match_provider\n\s+from public\.profiles p where p\.id = auth\.uid\(\)/, "my_access() returns match_provider with the rest");
  assert.match(psy, /grant update \(match_provider\) on public\.profiles to authenticated/);
  assert.match(psy, /provider_type\n\s+from public\.therapist_profiles t\n\s+where published and verification = 'verified'/, "therapist_directory ends with provider_type");
  assert.match(psy, /p_provider text default null\)/, "search_therapists takes p_provider");
  assert.match(psy, /d\.provider_type = p_provider/);
  assert.match(psy, /drop function if exists public\.search_therapists\(text, text, text, text, text, text, text, text, integer, integer\);/, "the old signature is dropped first");
  assert.match(matchSrc, /match_provider:\s+one\('mm-provider'\)/, "the window saves the answer");
  assert.match(matchSrc, /&& p\?\.match_provider\)/, "matchComplete needs it");
});

test("every state has a psychiatrist license and a medical board", () => {
  for (const [abbr] of STATES) {
    assert.ok(PSYCHIATRIST_LICENSES[abbr], `${abbr} has no psychiatrist license`);
    for (const d of PSYCHIATRIST_DEGREES) {
      const t = psychiatristLicenseType(d, abbr);
      assert.ok(t && isPsychiatristLicense(t), `${abbr} ${d}: ${t}`);
    }
    assert.ok(new RegExp(`\\('${abbr}', 'medical', `).test(psy), `${abbr} has no medical board row`);
  }
  assert.equal((psy.match(/'medical'/g) || []).length, STATES.length, "one medical row per state, no more");
  assert.deepEqual(PSYCHIATRIST_DEGREES, ["MD", "DO"]);
  assert.equal(psychiatristLicenseType("MD", "ZZ"), null);
  assert.equal(isPsychiatristLicense("LMFT"), false);
});

test("the admin queue's feed is the whole listing row, so it carries provider_type", () => {
  const queue = readFileSync(here("../../supabase/migrations/20261208200000_admin_pending_therapists.sql"), "utf8");
  const admin = readFileSync(here("../../site/admin.html"), "utf8");
  assert.match(queue, /create or replace function public\.admin_pending_therapists\(\)\s+returns setof public\.therapist_profiles/);
  assert.match(queue, /select \* from public\.therapist_profiles/);
  assert.match(admin, /sb\.rpc\('admin_pending_therapists'\)/);
  assert.match(admin, /t\.provider_type === 'psychiatrist' \? '<span class="badge provider">Psychiatrist<\/span>/);
});

console.log(`\n${n} checks passed`);
