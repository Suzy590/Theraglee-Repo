// The sitemap of therapist and psychiatrist profiles. A profile lives at
// therapist.html?slug=<slug>, drawn in the browser from therapist_directory,
// so nothing in site/ can list the profiles at build time: the
// sitemap-therapists Edge Function reads the view and answers with the XML
// this file builds, and site/vercel.json serves it as
// https://theraglee.com/sitemap-therapists.xml. The page writes the matching
// canonical itself (see the head of site/therapist.html).
//
// No imports, so node tests/sitemap-therapists/check.mjs can load it as is.

export const SITE = "https://theraglee.com";

/** The one address a profile is indexed under; every link on the site uses it. */
export const profileUrl = (slug: string): string =>
  `${SITE}/therapist.html?slug=${encodeURIComponent(slug)}`;

export interface ProfileRow {
  slug: string | null;
  verified_at?: string | null;
  created_at?: string | null;
}

const xml = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** The day a listing last changed for search purposes: when it was verified, else when it was made. */
export function lastModified(row: ProfileRow): string | null {
  const when = row.verified_at || row.created_at;
  if (!when) return null;
  const d = new Date(when);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/** One <url> per published, verified listing; blank and repeated slugs are left out. */
export function therapistSitemap(rows: ProfileRow[]): string {
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const row of rows) {
    const slug = (row.slug ?? "").trim();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    const day = lastModified(row);
    urls.push(
      "  <url>\n" +
        `    <loc>${xml(profileUrl(slug))}</loc>\n` +
        (day ? `    <lastmod>${day}</lastmod>\n` : "") +
        "    <changefreq>weekly</changefreq>\n" +
        "    <priority>0.7</priority>\n" +
        "  </url>",
    );
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.join("\n") + (urls.length ? "\n" : "") +
    "</urlset>\n";
}
