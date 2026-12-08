/* Theraglee Match Mode — the pseudonymous profile a member shares, and the one
   line a therapist or psychiatrist reads. Used by the member dashboard, the
   account page and the practice dashboard, so the wording stays the same
   everywhere.

   A therapist never sees a member's name, exact location or email here, only
   the pseudonym the member picks. The real name travels only in a reply the
   member chooses to send (outreach_replies.member_name). */

import { sb, esc, modal, busy, toast } from './app.js';
import { INSURANCES, SPECIALTIES } from './lists.js';

/* Who the member wants to hear from (profiles.match_provider): a therapist
   (talk therapy), a psychiatrist (a medical doctor who can prescribe
   medication) or both. The database accepts only these keys
   (profiles_match_provider_check in 20261208180000_psychiatrists.sql), and
   match_fits() shows the member only to listings of the kind they asked for
   (therapist_profiles.provider_type). A member who answered before the
   question existed is treated as 'therapist', which is what they were asked. */
export const PROVIDERS = [
  ['therapist',    'A therapist',               'Talk therapy with a counselor, social worker, marriage and family therapist or psychologist.'],
  ['psychiatrist', 'A psychiatrist',            'A medical doctor who can prescribe medication.'],
  ['both',         'Either, or both',           'Hear from therapists and psychiatrists alike.'],
];
const PROVIDER_LINE = {
  therapist: 'looking for a therapist',
  psychiatrist: 'looking for a psychiatrist',
  both: 'looking for a therapist or a psychiatrist',
};
/* What a listing's member card says under "Wants". */
export const providerWantedLabel = (k) =>
  ({ therapist: 'A therapist', psychiatrist: 'A psychiatrist', both: 'A therapist or a psychiatrist' })[k || 'therapist'] || 'A therapist';

export const AGE_RANGES = ['18-24', '25-34', '35-44', '45-54', '55-64', '65+'];

/* profiles.match_gender; the database accepts only these keys
   (profiles_match_gender_check in 20260913200000_match_mode_anonymous.sql). */
export const GENDERS = [
  ['male',       'Male'],
  ['female',     'Female'],
  ['non_binary', 'Non-binary'],
  ['prefer_not', 'Prefer not to answer'],
];
const GENDER_LINE = { male: 'male', female: 'female', non_binary: 'non-binary', prefer_not: '' };
/* What a therapist's member card says under "Gender". */
export const genderLabel = (g) =>
  g === 'prefer_not' ? 'Prefers not to answer' : (GENDERS.find(([k]) => k === g)?.[1] || 'Not shared');

export const SESSION_PREFS = [
  ['in_person',  'In person'],
  ['telehealth', 'Video (telehealth)'],
  ['both',       'Either works for me'],
];

const SESSION_LINE = {
  in_person:  'seeking in-person sessions',
  telehealth: 'seeking video sessions',
  both:       'open to in-person or video',
};

/* The topics a member picks for Match Mode (profiles.match_topics): up to three
   from the same specialties list therapists pick from, so a member's topic and
   a therapist's specialty are the same word and the two can be matched
   (match_fits() in 20261008150000_match_mode_matching.sql). */
export const MATCH_TOPICS = SPECIALTIES;
export const MATCH_TOPICS_MAX = 3;

/* Who the sessions are for (profiles.match_session_for); the database accepts
   only these keys. A therapist's "Who you see" chips (Individuals, Couples,
   Families in lists.js) are matched against them. */
export const SESSION_FOR = [
  ['individual', 'Just me'],
  ['couple',     'My partner and me'],
  ['family',     'My family'],
];
const SESSION_FOR_LINE = { individual: 'therapy for myself', couple: 'couples therapy', family: 'family therapy' };
/* What a therapist's member card says under "For". */
export const sessionForLabel = (k) =>
  ({ individual: 'An individual', couple: 'A couple', family: 'A family' })[k] || 'Not shared';

/* How the member plans to pay (profiles.match_insurance): a plan from the same
   list therapists pick the plans they accept from, or one of these two. */
export const PAY_SELF = 'self_pay';
export const PAY_UNSURE = 'unsure';
export const insuranceLabel = (v) =>
  v === PAY_SELF ? 'paying out of pocket'
  : v === PAY_UNSURE ? 'not sure about insurance yet'
  : v ? 'has ' + v + ' insurance' : '';

/* True when the therapist accepts the member's plan (therapist_profiles.insurances). */
export const takesInsurance = (therapistPlans, v) =>
  Boolean(v && v !== PAY_SELF && v !== PAY_UNSURE && (therapistPlans || []).includes(v));

/* A pseudonym is 2 to 30 letters, digits, spaces and . ' _ - (the database checks the same). */
export const PSEUDONYM_RE = /^[A-Za-z0-9][A-Za-z0-9 .'_-]{1,29}$/;

/* A suggested pseudonym, like "Quiet Harbor 27". Never anything about the member. */
const P_WORDS = ['Quiet', 'Gentle', 'Bright', 'Steady', 'Calm', 'Hopeful', 'Kind', 'Brave', 'Clear', 'Warm',
  'Golden', 'Silver', 'Morning', 'Evening', 'Sunny', 'Misty'];
const P_NOUNS = ['Harbor', 'Meadow', 'River', 'Willow', 'Heron', 'Maple', 'Cedar', 'Sparrow', 'Brook', 'Fern',
  'Pine', 'Lark', 'Aspen', 'Juniper', 'Wren', 'Birch'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const suggestPseudonym = () =>
  `${pick(P_WORDS)} ${pick(P_NOUNS)} ${10 + Math.floor(Math.random() * 90)}`;

export const sessionLabel = (k) => SESSION_LINE[k] || '';
export const rangeLabel = (r) => r ? String(r).replace('-', '–') : '';

/* The only location a therapist sees: the first three digits of the zip code. */
export const areaOf = (zip) => (/^\d{5}/.test(zip || '') ? zip.slice(0, 3) + 'xx' : '');

/* True once the member has answered everything the window asks for. */
export const matchComplete = (p) =>
  Boolean(p?.match_pseudonym && p?.match_age_range && p?.match_delivery
    && p?.match_gender && (p?.match_topics || []).length && p?.match_session_for
    && p?.match_insurance && areaOf(p?.zip) && p?.match_provider);

/* "Quiet Harbor 27 · 35–44 · female · looking for a therapist · seeks help with anxiety and
   stress · couples therapy · seeking video sessions · has Aetna insurance · in the 902xx area"
   Accepts a member's own profile (match_* fields plus zip) or a member_discovery row.
   A member who switched Match Mode on before match_topics existed still shows issues. */
export function matchSummary(m, { withArea = true } = {}) {
  const range  = m.match_age_range ?? m.age_range;
  const own    = m.match_topics?.length ? m.match_topics : m.issues;
  const topics = (own || []).map(t => t === 'Other' ? 'something else' : t.toLowerCase());
  const area   = m.area ?? areaOf(m.zip);
  const parts = [
    m.match_pseudonym ?? m.pseudonym ?? '',
    range ? rangeLabel(range) : 'Theraglee member',
    GENDER_LINE[m.match_gender ?? m.gender] || '',
    PROVIDER_LINE[m.match_provider ?? m.provider ?? 'therapist'] || '',
    topics.length ? 'seeks help with ' + listWords(topics) : 'topics not chosen yet',
    SESSION_FOR_LINE[m.match_session_for ?? m.session_for] || '',
    sessionLabel(m.match_delivery ?? m.delivery),
    insuranceLabel(m.match_insurance ?? m.insurance),
    withArea && area ? 'in the ' + area + ' area' : '',
  ].filter(Boolean);
  return parts.join(' · ');
}

function listWords(words) {
  if (words.length <= 1) return words.join('');
  if (words.length === 2) return words.join(' and ');
  return words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1];
}

/* The explanation under every Match Mode switch (the dashboard and the
   account page): a circled "i" with "How Theraglee Match Mode works". The
   details list opens when the member hovers over it or clicks (or taps) it,
   and a second click closes it. Its first item is the invitation itself,
   "Let therapists and psychiatrists reach out to you", then what they see and
   the safeguards. Styled by .mm-info in styles.css. docs/match-mode-consent.md
   records these words; change both together. One per page. */
export const MATCH_BLURB = `
  <div class="mm-info">
    <button type="button" class="mm-how" aria-expanded="false" aria-controls="mm-how-list">
      <svg class="mm-i" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" stroke-width="1.5"/>
        <circle cx="10" cy="6.2" r="1.1" fill="currentColor"/>
        <path d="M10 9v5.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
      </svg>How Theraglee Match Mode works</button>
    <ul id="mm-how-list">
      <li class="mm-lead"><strong>Let therapists and psychiatrists reach out to you.</strong> Verified
        therapists and psychiatrists can see a private, pseudonymous profile and message you in
        your Theraglee inbox. You choose whether you want to hear from a therapist (talk therapy),
        a psychiatrist (a medical doctor who can prescribe medication), or both.
        <a href="match-mode.html">What is Theraglee Match Mode?</a></li>
      <li>What they see: Your pseudonym, whether you want a therapist, a psychiatrist or both, your
        age range, gender, broad topics you’d like to work on, whether the sessions are for you, a
        couple or your family, whether you’d prefer in-person/telehealth (video)/either, your
        insurance, and the first 3 digits of your ZIP.</li>
      <li>If you indicate that you are open to telehealth (video) sessions, matched therapists and
        psychiatrists anywhere in your state can reach out to you.</li>
      <li>Your real name is shared only if you reply.</li>
      <li>You can block any therapist or psychiatrist with one tap.</li>
      <li>Turning Theraglee Match Mode off makes you invisible to them again.</li>
    </ul>
  </div>`;

// Clicking "How Theraglee Match Mode works" pins the list open, or closes it again.
if (typeof document !== 'undefined') document.addEventListener('click', (e) => {
  const btn = e.target.closest?.('.mm-how');
  if (!btn) return;
  const box = btn.closest('.mm-info');
  const open = !box.classList.contains('open');
  box.classList.toggle('open', open);
  btn.setAttribute('aria-expanded', String(open));
});

/* Ask for the details, save them, and switch Match Mode on.
   Resolves with the saved fields, or null if the member closed the window. */
export function matchDetailsModal(p, { editing = false } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };

    const chips = (id, list, on, single) => `<div class="chips" id="${id}" ${single ? 'data-single' : ''}>${
      list.map(([v, l]) => `<button type="button" class="chip ${on(v) ? 'on' : ''}" data-v="${esc(v)}"
        aria-pressed="${on(v)}">${esc(l)}</button>`).join('')}</div>`;

    const back = modal(`
      <h2 style="margin-top:0">${editing ? 'What therapists and psychiatrists see' : 'Your pseudonymous profile'}</h2>
      <p class="muted" style="font-size:.93rem;margin-top:-6px">This is the whole of what a
        therapist or psychiatrist sees when <strong>Theraglee Match Mode</strong> is on. No real
        name, no exact location, no email, nothing you have written. Your real name stays private
        until you choose to reply to one of them.</p>

      <div class="field"><label for="mm-name">Your pseudonym</label>
        <div class="row" style="flex-wrap:nowrap">
          <input id="mm-name" type="text" maxlength="30" autocomplete="off" style="flex:1"
            value="${esc(p.match_pseudonym || suggestPseudonym())}">
          <button type="button" class="btn sm ghost" id="mm-suggest">Suggest another</button></div>
        <div class="help">Your pseudonym will be shared with the therapists and psychiatrists who
          could reach out to you. It is how they know you until you reply. Keep this one or type
          your own, but please don't use your real name.</div></div>

      <div class="field"><label>Who would you like to hear from?</label>
        ${chips('mm-provider', PROVIDERS.map(([k, l]) => [k, l]), k => p.match_provider === k, true)}
        <div class="help" id="mm-provider-help">${esc(PROVIDERS.find(([k]) => k === p.match_provider)?.[2]
          || 'A therapist offers talk therapy. A psychiatrist is a medical doctor who can prescribe medication. Choose either, or both.')}</div></div>

      <div class="field"><label>Your age range</label>
        ${chips('mm-age', AGE_RANGES.map(r => [r, rangeLabel(r)]), r => p.match_age_range === r, true)}</div>

      <div class="field"><label>Your gender</label>
        ${chips('mm-gender', GENDERS, g => p.match_gender === g, true)}</div>

      <div class="field"><label id="mm-topics-label">What would you like to work on?
          <span class="muted" style="font-weight:400">(pick up to ${MATCH_TOPICS_MAX})</span></label>
        <div class="pick" id="mm-issues">
          <button type="button" class="pick-btn" id="mm-topics-btn" aria-expanded="false"
            aria-controls="mm-topics-menu" aria-labelledby="mm-topics-label mm-topics-text">
            <span class="pick-text" id="mm-topics-text"></span>
            <span class="pick-caret" aria-hidden="true"></span></button>
          <div class="pick-menu" id="mm-topics-menu" role="group" aria-labelledby="mm-topics-label" hidden>
            ${MATCH_TOPICS.map(t => `<label class="pick-opt"><input type="checkbox" value="${esc(t)}"
              ${(p.match_topics || []).includes(t) ? 'checked' : ''}> ${esc(t)}</label>`).join('')}
          </div>
        </div>
        <div class="help">Tick up to ${MATCH_TOPICS_MAX}. These are the same specialties therapists
          and psychiatrists list, so you are matched with the ones who work on them.</div></div>

      <div class="field"><label>Who are the sessions for?</label>
        ${chips('mm-for', SESSION_FOR, k => p.match_session_for === k, true)}</div>

      <div class="field"><label>How would you like to meet?</label>
        ${chips('mm-delivery', SESSION_PREFS, k => p.match_delivery === k, true)}
        <div class="help">If you are open to video, therapists and psychiatrists anywhere in your
          state may reach out to you.</div></div>

      <div class="field"><label for="mm-ins">How do you plan to pay?</label>
        <select id="mm-ins">
          <option value="">Choose one</option>
          <option value="${PAY_SELF}" ${p.match_insurance === PAY_SELF ? 'selected' : ''}>I'll pay out of pocket</option>
          <option value="${PAY_UNSURE}" ${p.match_insurance === PAY_UNSURE ? 'selected' : ''}>I'm not sure yet</option>
          <optgroup label="My insurance plan">${INSURANCES.map(i =>
            `<option value="${esc(i)}" ${p.match_insurance === i ? 'selected' : ''}>${esc(i)}</option>`).join('')}</optgroup>
        </select>
        <div class="help">Therapists and psychiatrists see your plan's name so those who take it
          can reach out. Not listed? Choose "I'm not sure yet".</div></div>

      <div class="field"><label for="mm-zip">Zip code</label>
        <input id="mm-zip" type="text" inputmode="numeric" maxlength="10" value="${esc(p.zip||'')}" placeholder="5 digits">
        <div class="help">They see only the first three digits of your zip code, so they know
          you're nearby. Your full zip code stays private.</div></div>

      <div class="notice" id="mm-preview" style="margin-bottom:16px"></div>

      <div class="row" style="justify-content:flex-end">
        <button class="btn ghost" id="mm-no" type="button">${editing ? 'Cancel' : 'Not now'}</button>
        <button class="btn" id="mm-yes" type="button">${editing ? 'Save' : 'Turn Theraglee Match Mode on'}</button></div>`);

    const $ = (s) => back.querySelector(s);
    const one = (id) => $(`#${id} .chip.on`)?.dataset.v || null;
    const read = () => ({
      match_pseudonym: $('#mm-name').value.trim().replace(/\s+/g, ' ') || null,
      match_age_range: one('mm-age'),
      match_gender:    one('mm-gender'),
      match_provider:  one('mm-provider'),
      match_topics:    [...back.querySelectorAll('#mm-issues input:checked')].map(c => c.value),
      match_session_for: one('mm-for'),
      match_delivery:  one('mm-delivery'),
      match_insurance: $('#mm-ins').value || null,
      zip:             $('#mm-zip').value.trim() || null,
    });
    const preview = () => {
      $('#mm-preview').innerHTML = `<strong>They will read:</strong> ${esc(matchSummary(read()))}`;
      const why = PROVIDERS.find(([k]) => k === one('mm-provider'))?.[2];
      if (why) $('#mm-provider-help').textContent = why;
    };
    preview();
    // Age range, gender, who it's for and how to meet take one answer each.
    back.querySelectorAll('.chips .chip').forEach(c => c.addEventListener('click', () => {
      const group = c.parentElement;
      if (group.hasAttribute('data-single')) group.querySelectorAll('.chip').forEach(x => {
        if (x !== c) { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); }
      });
      c.classList.toggle('on', group.hasAttribute('data-single') || !c.classList.contains('on'));
      c.setAttribute('aria-pressed', String(c.classList.contains('on')));
      preview();
    }));
    $('#mm-suggest').onclick = () => { $('#mm-name').value = suggestPseudonym(); preview(); };

    // The topics drop-down: one list with a checkbox beside every topic. The
    // button reads what is ticked; once three are, the rest switch off.
    const pick = $('#mm-issues'), pickBtn = $('#mm-topics-btn'), pickMenu = $('#mm-topics-menu');
    const pickBoxes = [...pickMenu.querySelectorAll('input')];
    const paintPick = () => {
      const on = pickBoxes.filter(b => b.checked).map(b => b.value);
      const full = on.length >= MATCH_TOPICS_MAX;
      pickBoxes.forEach(b => {
        b.disabled = full && !b.checked;
        b.closest('.pick-opt').classList.toggle('off', b.disabled);
      });
      $('#mm-topics-text').textContent = on.length
        ? `${on.join(', ')} (${on.length} of ${MATCH_TOPICS_MAX})`
        : `Choose up to ${MATCH_TOPICS_MAX} topics`;
      $('#mm-topics-text').classList.toggle('empty', !on.length);
    };
    const openPick = (open) => {
      pickMenu.hidden = !open;
      pick.classList.toggle('open', open);
      pickBtn.setAttribute('aria-expanded', String(open));
    };
    pickBtn.onclick = () => openPick(pickMenu.hidden);
    pickBoxes.forEach(b => b.addEventListener('change', () => { paintPick(); preview(); }));
    back.addEventListener('click', (e) => { if (!pick.contains(e.target)) openPick(false); });
    paintPick();
    back.querySelectorAll('input, select').forEach(el => { el.addEventListener('input', preview); el.addEventListener('change', preview); });

    // Closing the window by clicking outside it or pressing Escape counts as "not now".
    const watch = new MutationObserver(() => { if (!document.body.contains(back)) { watch.disconnect(); done(null); } });
    watch.observe(document.body, { childList: true });

    $('#mm-no').onclick = () => { back.remove(); done(null); };
    $('#mm-yes').onclick = async (e) => {
      const v = read();
      if (!v.match_pseudonym || !PSEUDONYM_RE.test(v.match_pseudonym))
        return toast('Please choose a pseudonym of 2 to 30 letters or numbers.', 'err');
      if (!v.match_age_range)  return toast('Please choose your age range. Theraglee is for adults 18 and over.', 'err');
      if (!v.match_gender)     return toast('Please choose your gender, or "Prefer not to answer".', 'err');
      if (!v.match_provider)   return toast('Choose whether you would like to hear from a therapist, a psychiatrist, or either.', 'err');
      if (!v.match_topics.length) return toast('Pick at least one topic so they know how to help.', 'err');
      if (!v.match_session_for) return toast('Let them know whether the sessions are for you, a couple or your family.', 'err');
      if (!v.match_delivery)   return toast('Let them know whether you prefer in-person, video, or either.', 'err');
      if (!v.match_insurance)  return toast('Let them know your insurance, or that you will pay out of pocket.', 'err');
      if (!v.zip || !/^\d{5}(-\d{4})?$/.test(v.zip)) return toast('Please enter your 5-digit zip code.', 'err');
      busy(e.target, true, 'Saving…');
      const patch = { ...v, visible_to_therapists: true, onboarded: true };
      const { error } = await sb.from('profiles').update(patch).eq('id', p.id);
      busy(e.target, false);
      if (error) return toast(error.message, 'err');
      Object.assign(p, patch);
      back.remove();
      done(patch);
    };
  });
}
