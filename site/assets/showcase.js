/* ==========================================================================
   Theraglee — the feature showcase.
   A run of cards, one per feature, that the visitor can scroll or swipe and
   that advances by itself when left alone. Every card is a link. A feature
   the viewer cannot open yet sends a visitor to sign-up (and on to the feature
   afterwards), and a signed-in member whose tier is too low to the plans.
   chrome() in app.js stands it beside the page on every page except the
   therapist ones: a column in the right third that runs top to bottom, next to
   the page's content in the left two thirds (see placeShowcase there). The
   landing page mounts it itself, as a sideways strip inside the explore section.
   The script reads which way the track runs from its CSS, so one strip can be a
   column on a wide screen and a row on a phone.
   ========================================================================== */
import { DOORS, LOCK_LABEL } from './app.js';

/* [name, description, where it opens, tier needed, public]. Tier 0 is open to
   everyone, 1 to 3 need a free account, which has everything (see TIERS in
   app.js). The label on the card says what the feature needs. A fifth entry of
   true marks a page anyone can read (an explainer rather than the feature
   itself): the card links straight to it whoever is looking, instead of sending
   a visitor to sign-up first.
   The first entry is Theraglee Match Mode, drawn bigger and in brand green. The
   switch itself is part of the free membership (tier 1), so the card says Free;
   the card opens match-mode.html, the public explainer, for everyone. It
   opens the strip and comes round again after every four other features
   (see cardOrder), so it is never far away however far someone scrolls. */
export const FEATURES = [
  ['Theraglee Match Mode',
   'Flip one switch and let licensed therapists or psychiatrists near you reach out. Your name stays private until you reply.',
   'match-mode.html', 1, true],
  ['Find a Therapist or Psychiatrist',
   'Browse licensed therapists and psychiatrists by location, insurance and specialty. No account needed.',
   'therapists.html', 0],
  ['Daily Quote',
   'A few words worth carrying through the day, picked fresh every morning.',
   'dashboard.html#daily-quote', 1],
  ['Daily Mental Health Tip',
   'One small, practical thing to try today.',
   'dashboard.html#daily-tip', 1],
  ['Daily Mental Health Did You Know',
   'A quick fact about how minds work, new each day.',
   'dashboard.html#daily-fact', 1],
  ['Daily Affirmation',
   'A steadying line to start the day with, chosen for you.',
   'dashboard.html#affirm-card', 1],
  ['Daily Journal Prompt',
   'A fresh question each day to write about, in your private journal.',
   'dashboard.html#journal', 1],
  ['Personal Journal',
   'Write freely or follow a prompt. Every entry stays yours alone.',
   'dashboard.html#journal', 1],
  ['Mood Tracker',
   'Log how you feel in one tap, rate what shaped it, and see which factors move with your mood.',
   'dashboard.html#mood-card', 1],
  ['Self-Discovery Tools',
   'Short, interactive ways to notice your own patterns. Free for everyone.',
   'discover.html', 0],
  ['Mental Health Quizzes',
   'Scored and explained self-assessments. Never a diagnosis.',
   'explore.html?type=quiz', 2],
  ['Mental Health Worksheets',
   'Thought records, values maps and self-compassion letters you fill in online.',
   'explore.html?type=worksheet', 2],
  ['Mental Health Checklists',
   'Work through a list step by step with your progress saved.',
   'explore.html?type=checklist', 1],
  ['Mental Health Challenges',
   'Pick a theme, choose 7 days to a year, and check off one small to-do a day.',
   'challenges.html', 1],
  ['Articles',
   'New mental health reads added every day, open to everyone.',
   'articles.html', 0],
  ['Mandalas',
   'Print one for your pencils, or color it right on the screen.',
   'mandalas.html', 3],
  ['Mental Health Trivia',
   'Test what you know with quick quizzes on how minds work.',
   'trivia.html', 2],
  ['Desktop Pet',
   'Meet Pip, a small companion who lives on your screen.',
   'pet.html', 2],
  ['Mental Health Goals',
   'Set a goal in your own words, pick milestones you would notice, and take small steps each day.',
   'dashboard.html#goals', 3],
  ['Music Playlists by Genre and Mood',
   'Pick a mood and a genre, and get forty songs to play right on the page.',
   'dashboard.html#playlists', 3],
  ['Mental Health Local Resource Map',
   'Find support near you on a map, plus national lines that answer any time.',
   'dashboard.html#nearby', 1],
];

const BETWEEN = 4;         // other features between one Match Mode card and the next
const ADVANCE_MS = 3000;   // how long each card is shown before the strip moves on
const RESUME_MS  = 9000;   // how long after the visitor last touched it before it moves again

/** The label on a card: who can open the feature. Every card carries one, whoever
    is looking, so the explore section's "the label on each tile tells you which"
    holds for a member as much as for a visitor. Everything a member can open is
    free with an account, so there are two labels. */
const tierLabel = (need) => need === 0 ? 'Open to everyone' : LOCK_LABEL;

/** Where a card sends someone (see the note at the top). A public page opens
    for everyone whatever the feature needs. */
const hrefFor = (href, need, a, pub = false) =>
  pub || a.level >= need ? href
  : !a.authenticated ? `${DOORS.member.signup}?next=${encodeURIComponent(href)}`
  : 'pricing.html';

/** The cards in the order they are drawn: Match Mode, four features, Match Mode, four more, and so on. */
export function cardOrder(features = FEATURES) {
  const [star, ...rest] = features;
  const order = [];
  rest.forEach((f, i) => { if (i % BETWEEN === 0) order.push(star); order.push(f); });
  return order;
}

/**
 * Draws the strip.
 *   a         the access object from chrome()
 *   target    where it goes: right after this element, in its place with
 *             `replace`, or inside it (as its last child) with `inside`
 *   replace   true to swap `target` for the strip instead of following it
 *   inside    true to put the strip inside `target`
 *   embedded  true when the strip sits inside a card that has its own heading:
 *             no band, no kicker, just the cards and the arrows
 *   aside     true for the column beside a page's content (.showcase.aside in
 *             styles.css): no band, the cards stacked top to bottom
 */
export function mountShowcase(a, target, { replace = false, inside = false, embedded = false, aside = false } = {}) {
  const sec = document.createElement('section');
  sec.className = 'showcase' + (embedded ? ' embedded' : '') + (aside ? ' aside' : '');
  sec.setAttribute('aria-roledescription', 'carousel');
  sec.setAttribute('aria-label', 'Everything Theraglee offers');
  sec.innerHTML = `<div class="wrap">
    <div class="showcase-head">
      ${embedded ? '' : '<p class="showcase-kicker">Everything on Theraglee</p>'}
      <div class="showcase-nav">
        <button type="button" class="showcase-arrow" data-dir="-1" aria-label="Previous feature">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
        <button type="button" class="showcase-arrow" data-dir="1" aria-label="Next feature">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
      </div>
    </div>
    <div class="showcase-track" tabindex="0" aria-live="off">
      ${cardOrder().map((feature) => {
        const [name, blurb, href, need, pub = false] = feature;
        const locked = a.level < need;
        const star = feature === FEATURES[0];
        return `<a class="showcase-card${star ? ' star' : ''}${locked ? ' locked' : ''}"
            href="${hrefFor(href, need, a, pub)}"
            aria-label="${name}, ${need === 0 ? 'open to everyone' : 'free with an account'}">
          ${star ? '<span class="showcase-flag"><span class="dot"></span> Featured</span>' : ''}
          <strong class="showcase-name">${name}</strong>
          <span class="showcase-blurb">${blurb}</span>
          <span class="badge ${locked ? 'lock' : 'gray'}">${tierLabel(need)}</span>
        </a>`;
      }).join('')}
    </div>
  </div>`;
  if (replace) target.replaceWith(sec);
  else if (inside) target.append(sec);
  else target.insertAdjacentElement('afterend', sec);

  const track = sec.querySelector('.showcase-track');
  const cards = [...track.querySelectorAll('.showcase-card')];

  // Which way the cards run: down the page (the column beside the content) or
  // across it (the strip). The stylesheet decides, and may change its mind
  // when the window is resized, so this is read fresh for every move.
  const down = () => getComputedStyle(track).flexDirection === 'column';
  // Where a card starts, measured from the start of the strip.
  const startOf = (c) => down() ? c.offsetTop - cards[0].offsetTop : c.offsetLeft - cards[0].offsetLeft;
  // How far the strip has scrolled.
  const scrolled = () => down() ? track.scrollTop : track.scrollLeft;
  // The card nearest the start of the strip, which is the one "on show".
  const current = () => {
    const x = scrolled();
    let best = 0, gap = Infinity;
    cards.forEach((c, i) => { const d = Math.abs(startOf(c) - x); if (d < gap) { gap = d; best = i; } });
    return best;
  };
  // The strip cannot scroll past its last screenful, so the last few cards
  // never reach the start. Once it is there, the next step is back to the beginning.
  const atEnd = () => down()
    ? track.scrollTop + track.clientHeight >= track.scrollHeight - 2
    : track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const goTo = (i) => {
    const n = (i + cards.length) % cards.length;
    const to = startOf(cards[n]);
    track.scrollTo({ ...(down() ? { top: to } : { left: to }), behavior: reduceMotion ? 'auto' : 'smooth' });
  };
  // One step is the next card that starts further along the strip. In a
  // single row or column that is simply the next card; where the stylesheet
  // lays the strip out in two rows (the landing page), the two cards of a
  // column share a start, so a step skips to the next column.
  const x0 = () => startOf(cards[current()]);
  const forward = () => {
    if (atEnd()) return goTo(0);
    const i = cards.findIndex(c => startOf(c) > x0());
    goTo(i < 0 ? 0 : i);
  };
  const back = () => {
    const x = x0();
    let i = -1;
    cards.forEach((c, k) => { if (startOf(c) < x) i = k; });
    goTo(i < 0 ? cards.length - 1 : i);
  };

  /* ---- moving by itself ----
     Advances one card at a time while the strip is on screen, the tab is
     visible and the visitor is not using it. Anything they do (hover, touch,
     wheel or trackpad, keyboard, focus) pauses it, and it resumes once they
     have been still for a while. The visitor's own scrolling is caught by those
     input events rather than by scroll events, which the strip's own moves and
     the browser's snap adjustments fire too. People who ask their device for
     less motion get a strip that stays put until they move it. */
  let timer = null, held = false, resume = null, seen = true;
  const stop  = () => { clearTimeout(timer); timer = null; };
  const start = () => {
    if (reduceMotion || timer || held || !seen || document.hidden) return;
    timer = setTimeout(() => { timer = null; forward(); start(); }, ADVANCE_MS);
  };
  const pause = () => {
    stop(); held = true;
    clearTimeout(resume);
    resume = setTimeout(() => { held = false; start(); }, RESUME_MS);
  };

  ['pointerdown', 'wheel', 'touchstart', 'keydown', 'focusin'].forEach(ev =>
    sec.addEventListener(ev, pause, { passive: true }));
  sec.addEventListener('mouseenter', () => { stop(); held = true; clearTimeout(resume); });
  sec.addEventListener('mouseleave', () => { held = false; start(); });

  sec.querySelectorAll('.showcase-arrow').forEach(b => b.addEventListener('click', () => {
    pause(); b.dataset.dir === '1' ? forward() : back();
  }));
  // The arrow keys move it either way round, whichever way it runs.
  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); forward(); }
    if (e.key === 'ArrowLeft'  || e.key === 'ArrowUp')   { e.preventDefault(); back(); }
  });

  document.addEventListener('visibilitychange', () => document.hidden ? stop() : start());
  new IntersectionObserver((entries) => {
    seen = entries.some(e => e.isIntersecting);
    seen ? start() : stop();
  }, { threshold: .25 }).observe(sec);

  start();
  return sec;
}
