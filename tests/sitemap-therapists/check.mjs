// Guards the way therapist profiles reach search engines: the sitemap XML
// built by supabase/functions/_shared/sitemap.ts, the robots.txt and
// vercel.json lines that serve it at /sitemap-therapists.xml, and the head of
// site/therapist.html, which writes the matching canonical itself.
//
//   node tests/sitemap-therapists/check.mjs
//
// Exits non-zero on the first failed assertion.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SITE, lastModified, profileUrl, therapistSitemap } from "../../supabase/functions/_shared/sitemap.ts";

const root = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("ok -", name); };

test("a profile's address is therapist.html?slug=, the one every link uses", () => {
  assert.equal(profileUrl("jane-doe"), `${SITE}/therapist.html?slug=jane-doe`);
  assert.equal(profileUrl("o'brien & co"), `${SITE}/therapist.html?slug=o'brien%20%26%20co`);
});

test("lastmod is the verification day, else the day the listing was made, else nothing", () => {
  assert.equal(lastModified({ slug: "a", verified_at: "2026-12-01T15:04:05Z", created_at: "2026-11-01T00:00:00Z" }), "2026-12-01");
  assert.equal(lastModified({ slug: "a", verified_at: null, created_at: "2026-11-01T00:00:00Z" }), "2026-11-01");
  assert.equal(lastModified({ slug: "a" }), null);
  assert.equal(lastModified({ slug: "a", verified_at: "not a date" }), null);
});

test("the sitemap lists each slug once, escaped, and skips blanks", () => {
  const xml = therapistSitemap([
    { slug: "jane-doe", verified_at: "2026-12-01T15:04:05Z" },
    { slug: "jane-doe", verified_at: "2026-12-02T00:00:00Z" },
    { slug: "  ", verified_at: "2026-12-02T00:00:00Z" },
    { slug: null },
    { slug: "o'brien", created_at: "2026-10-10T00:00:00Z" },
  ]);
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  assert.ok(xml.endsWith("</urlset>\n"));
  assert.equal((xml.match(/<url>/g) || []).length, 2);
  assert.ok(xml.includes(`<loc>${SITE}/therapist.html?slug=jane-doe</loc>\n    <lastmod>2026-12-01</lastmod>`));
  assert.ok(xml.includes(`<loc>${SITE}/therapist.html?slug=o&apos;brien</loc>\n    <lastmod>2026-10-10</lastmod>`));
  assert.ok(!xml.includes("<loc></loc>"));
});

test("an empty directory is still a valid, empty sitemap", () => {
  const xml = therapistSitemap([]);
  assert.ok(!xml.includes("<url>"));
  assert.ok(xml.includes("</urlset>"));
});

test("robots.txt names the profile sitemap beside the main one", () => {
  const robots = read("site/robots.txt");
  assert.ok(robots.includes(`Sitemap: ${SITE}/sitemap.xml`));
  assert.ok(robots.includes(`Sitemap: ${SITE}/sitemap-therapists.xml`));
  assert.ok(!/^Disallow: \/therapist\.html/m.test(robots), "the profile page must stay crawlable");
});

test("vercel.json serves /sitemap-therapists.xml from the sitemap-therapists function", () => {
  const vercel = JSON.parse(read("site/vercel.json"));
  const rw = vercel.rewrites.find((r) => r.source === "/sitemap-therapists.xml");
  assert.ok(rw, "no rewrite for /sitemap-therapists.xml");
  assert.match(rw.destination, /^https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/sitemap-therapists$/);
  const site = read("site/assets/app.js").match(/https:\/\/[a-z0-9]+\.supabase\.co/)[0];
  assert.ok(rw.destination.startsWith(site), "the rewrite points at a different Supabase project than the site uses");
  assert.ok(vercel.redirects.some((r) => r.source === "/therapist" && r.destination === "/therapists.html"));
  // Supabase relabels a GET answer that is not JSON as text/plain, so Vercel
  // puts the XML label back on the way through.
  const hdr = vercel.headers.find((h) => h.source === "/sitemap-therapists.xml");
  assert.ok(hdr?.headers.some((h) => h.key === "Content-Type" && /^application\/xml/.test(h.value)), "no Content-Type header for the sitemap");
});

test("the function is public: verify_jwt is off in supabase/config.toml", () => {
  const toml = read("supabase/config.toml");
  assert.match(toml, /\[functions\.sitemap-therapists\]\nverify_jwt = false/);
});

test("therapist.html describes itself and writes the canonical it is indexed under", () => {
  const html = read("site/therapist.html");
  assert.ok(!/name="robots" content="noindex"/.test(html.slice(0, html.indexOf("<body"))), "the head must not say noindex to every crawler");
  assert.match(html, /<meta name="description" content="[^"]{50,}">/);
  assert.ok(html.includes(`<meta property="og:image" content="${SITE}/assets/social-card.png">`));
  assert.ok(html.includes("'https://theraglee.com/therapist.html?slug=' + encodeURIComponent(slug)"), "the canonical must be the sitemap's address");
  assert.ok(html.includes("canon.rel = 'canonical'"));
  assert.ok(html.includes("robots.content = 'noindex'"), "no slug, or an unknown one, must say noindex");
});

console.log(`\n${n} checks passed`);
