// The sitemap of therapist and psychiatrist profiles, for search engines.
// site/vercel.json rewrites https://theraglee.com/sitemap-therapists.xml to
// this function, and site/robots.txt names that address, so Google finds
// every published, verified listing (therapist_directory) without the site
// having to know the slugs at build time. The XML is built in
// _shared/sitemap.ts.
//
//   GET -> the sitemap XML, cached for an hour. Supabase relabels any GET
//   answer that is not JSON as text/plain, so the Content-Type below does not
//   survive; the headers rule for /sitemap-therapists.xml in site/vercel.json
//   puts application/xml back for crawlers.
import { admin } from "../_shared/supabase.ts";
import { therapistSitemap } from "../_shared/sitemap.ts";

Deno.serve(async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  try {
    const { data, error } = await admin
      .from("therapist_directory")
      .select("slug, verified_at, created_at")
      .order("verified_at", { ascending: false });
    if (error) throw new Error(`therapist_directory read failed: ${error.message}`);
    const body = therapistSitemap(data ?? []);
    return new Response(req.method === "HEAD" ? null : body, {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600, must-revalidate",
      },
    });
  } catch (err) {
    console.error(err);
    return new Response("sitemap unavailable", { status: 500 });
  }
});
