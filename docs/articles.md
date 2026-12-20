# Articles — free for everyone, five new ones a day

Articles are the reading half of Theraglee's open front door (the discovery
tools are the other half). **Every article is free to anyone, registered or
not.** A signed-in member can also favorite an article, save it for later, and
mark it read, and those show up on the dashboard and under the library's member
views like every other activity.

## How access works

| Piece | Where | How |
|---|---|---|
| Reading | `articles` table, `site/article.html`, `site/articles.html` | Reads are gated by `min_level <= user_level()`, a visitor is level 0, and every article is `min_level = 0`. The check constraint `articles_free` (`supabase/migrations/20260909030000_articles_free.sql`) refuses any other value, so an article cannot be published behind a tier by accident. |
| Favorite | `favorites` with `list = 'favorite'`, `item_type = 'article'` | RLS `own rows`; any registered member |
| Save for later | `favorites` with `list = 'later'` | same |
| Mark as read | `item_progress (answered 1, total 1)` → `status = 'completed'` | same |
| Signed-out visitor | the favorite and save buttons open the free sign-up page (`signup.html?why=save&next=…`) and return to the article afterward | `signupHref()` in `site/assets/library.js` |
| Morning email | `digest_article()` picks an article the member has not been sent | every article is level 0, so every article is eligible |

`site/articles.html` reads the `articles` table directly (not the level-gated
`content_catalog` view), newest first, with a search box, one chip per tag in
use, and, for members, Favorites / Saved for later / Read / Not read yet.

## Where an article lives

The rows live in the database, and the repo copy is `data/articles.json`. The
two are kept in step the same way as worksheets and quizzes: edit the JSON,
run the check, generate the SQL, apply it, regenerate `documents/`.

```bash
python3 tools/article_photos.py <slug> "<search words>" "<alt text>"   # the article's photo (see below)
node tests/articles-fixture/check.mjs                 # data checks
python3 tools/articles_sql.py --since 2026-09-10      # SQL for a day's articles (an upsert on slug)
python3 tools/articles_sql.py slug-a slug-b           # or by slug
python3 tools/build_documents.py                      # the print-ready copies in documents/
python3 tools/build_seo_pages.py                      # the indexable page for each article (see seo.md)
```

The generated SQL goes in a migration named
`supabase/migrations/<YYYYMMDDHHMMSS>_articles_<YYYY_MM_DD>.sql` and is applied
to the project (`oekqzuguruyqkafsqhos`) with the Supabase CLI or the Supabase
MCP `apply_migration` tool. It is an upsert on `slug`, so applying it twice is
harmless and an edited article keeps its id and every member's favorites and
read marks.

## The daily routine

A scheduled routine ("Theraglee daily articles", created 2026-09-09) starts a
fresh session every day at 14:00 UTC (10 am Eastern) through **January 31,
2027**, and each session publishes five new articles by the steps above. A
one-shot reminder fires on January 31, 2027 asking what to do with articles
after that. Both are listed under Routines in Claude Code; the daily one stops
itself after its last day.

Each day's session:

1. Reads this file, `CLAUDE.md` and the last few articles in `data/articles.json`
   (for voice, and to avoid repeating a topic).
2. Writes five new articles and appends them to `data/articles.json` with
   today's date at 14:00:00+00:00 as `published_at`.
3. Gives each one a photo with `python3 tools/article_photos.py <slug>
   "<search words>" "<alt text>"` (the section **Every article has a photo**
   below says how to choose the words), then runs
   `node tests/articles-fixture/check.mjs` and fixes anything it flags.
4. Generates the day's migration with `tools/articles_sql.py --since <today>`
   and applies it to the database.
5. Confirms with a query that the five rows are in `articles` at `min_level 0`.
6. Runs `python3 tools/build_documents.py` and `python3 tools/build_seo_pages.py`
   (the second writes each new article's indexable page under `site/articles/`
   and its sitemap entry; the article check fails until it has run), and bumps
   the article counts in `README.md` and `docs/site.md`.
7. Commits everything to the branch the session was given (every routine
   session gets its own `claude/...` branch, started fresh from the default
   branch), pushes it, and opens one draft pull request titled
   `Daily articles for <YYYY-MM-DD>`. So each day is its own small pull
   request to review and merge; nothing is shared between days.

If a day is missed the next day does not double up; the site simply gets five
that day.

### Getting the SQL into the database

The session that writes the articles applies the SQL itself when it has a
working Supabase connector. The routine carries that connector, but it only
works while the connector is signed in on the claude.ai account, so there are
two ways to make the daily run hands-off. Either one is enough; both together
are fine.

1. **Keep the Supabase connector signed in.** In claude.ai, under Settings
   → Connectors, make sure Supabase is connected (reconnect it if it asks).
   Then each session applies its own SQL and confirms the rows.
2. **Let GitHub apply it.** `.github/workflows/apply-content-migrations.yml`
   runs on every push to a `claude/...` branch that adds or changes an
   `*_articles_*.sql` file (or a `*_therapist_resources_*.sql` file, the
   clinician library's equivalent) and applies those files with `psql`. It needs one
   repository secret, `SUPABASE_DB_URL`: the project's Postgres connection
   string (Supabase dashboard → Connect → Session pooler URI, with the
   database password filled in), added under Settings → Secrets and
   variables → Actions. Until the secret is set the workflow says so and
   does nothing. It can also be run by hand from the Actions tab with "all"
   checked, which applies every article file (they are upserts on slug, so
   this is safe).

When neither is in place, a day's articles are still written, checked,
committed and pushed; only the database step waits. The daily session says in
its pull request comment whether the rows reached the database, and
`python3 tools/articles_sql.py --since <date>` regenerates the SQL for any
span of days to paste into the Supabase SQL editor.

## Every article has a photo

Every article carries a free public domain photo: the picture at the top of
the article, the thumbnail on its tile, and the image a shared link shows on
social media. It lives in the article's `photo`:

| Key | What it is |
|---|---|
| `file` | `assets/articles/<slug>.jpg`, a 1200x630 JPEG under `site/` |
| `alt` | One short sentence saying what is in the picture |
| `credit` | `Photo by <name> via <StockSnap, rawpixel or Flickr>, <CC0 or Public domain>` |
| `source` | The page the photo came from, which the credit links to |
| `license` | `cc0` or `pdm` (the Public Domain Mark); nothing else qualifies |

The database carries the same four strings as `photo_url` (with a leading
slash), `photo_alt`, `photo_credit` and `photo_source`
(`supabase/migrations/20261117150000_articles_photos.sql`), and
`tools/articles_sql.py` writes them with the rest of the row.

`tools/article_photos.py` finds the photo through
[Openverse](https://openverse.org), which indexes openly licensed images; the
tool asks only for CC0 and Public Domain Mark photographs from StockSnap,
rawpixel and Flickr, skips anything that is not landscape or is too small,
never uses a photo twice, crops and saves the JPEG, and writes `photo`:

```bash
python3 tools/article_photos.py --missing                                 # which articles still need one
python3 tools/article_photos.py --list "two mugs of tea table"             # see the candidates first
python3 tools/article_photos.py how-to-repair-after-an-argument "two mugs of tea table" "Two mugs of tea side by side"
python3 tools/article_photos.py <slug> "<words>" "<alt>" --pick 3          # take the third candidate instead
python3 tools/article_photos.py <slug> "<words>" "<alt>" --replace         # swap a photo the article already has
```

Choosing the words: describe a calm picture, not the article's subject. A
place, an object, hands, weather, light: "forest path morning light", "two
mugs of tea", "an alarm clock on a bedside table". Never a face, never anything
that illustrates distress, never a stock photo of someone looking sad; the
photo sets a mood, it does not act the article out. Write the alt text as
what a reader would see if the picture loaded, in one sentence, US English.
Look at the saved JPEG before committing; if it misses, run the tool again
with `--replace` and different words or `--pick`.

Search all three sources. The daily run leaves `--sources` off so the tool
uses its own default of StockSnap, rawpixel and Flickr. Flickr holds far more
CC0 and Public Domain Mark photographs than the two curated sites, and with it
excluded a day's five searches mostly come back with pictures other articles
already use. It is uncurated, so more of its candidates are unusable; that is
what looking at the saved JPEG before committing is for, and it is less work
than searching a catalog that has run dry.

### The Openverse API key

An anonymous client shares a small daily search allowance with every other
caller on the same network, and the daily run kept exhausting it: on
2026-12-17 the service answered every search with "expected available in
81878 seconds" and that day published nothing. Theraglee is now registered as
an Openverse application ("Theraglee article photos", registered against
`hello@theraglee.com`), which raises the allowance to 10000 searches a day and
100 a minute, counted against the application rather than the network.

The application's `client_id` and `client_secret` are a secret and never live
in this repository. Keep them in a JSON file outside it, holding just those two
keys, and point `OPENVERSE_CREDENTIALS` at that file:

```bash
OPENVERSE_CREDENTIALS=/path/to/openverse.json python3 tools/article_photos.py <slug> "<words>" "<alt>"
```

`tools/article_photos.py` then exchanges them for a bearer token, caches it
beside the file until it expires, and sends it with every search. Without the
variable the tool runs anonymously exactly as it did before, so a missing file
slows a run down but never breaks it.

If the credentials are ever lost, register again at
`POST https://api.openverse.org/v1/auth_tokens/register/` with a `name`, a
`description` and an `email`; the application name has to be unique, and the
secret is shown once and cannot be retrieved later.

Retry sparingly. A refused search costs an allowance slot just as a successful
one does, so hammering a throttled service digs the hole deeper: a few tries
per search phrase, and stop the run when the service says the wait is longer
than a few minutes.

### The house photos, for when a search comes up empty

```bash
python3 tools/article_photos.py --fallback <slug>            # give it a house photo
python3 tools/article_photos.py --fallback <slug> --replace  # swap one it already has
```

`data/fallback-photos.json` holds a handful of calm, subject-neutral
photographs, each already checked by eye, with their masters under
`site/assets/articles/fallback/`. They are the only photographs allowed on more
than one article. `--fallback` copies the one used least so far to the
article's own file and writes its credit, so the picture still carries proper
attribution.

Use them when a search finds nothing free and unused, when Openverse is
unreachable, or when its allowance is spent. Between 2026-12-15 and 2026-12-19
the daily run published nothing at all on five days running because no photo
could be found, which is a far worse outcome for the site than a repeated
picture. Search first, always, and reach for a house photo rather than let a
day go unpublished.

Broad search words work and narrow ones do not. "winter woods", "stone wall"
and "storm clouds" return usable photographs; "lamp lit window evening" and
"coats on a rack" reliably return nothing. Describe a kind of place or texture,
not a scene.

## Writing an article

The check enforces the shape; this is the intent behind it.

- **Plain language, second person, warm and direct.** Short sentences. No
  jargon without a one-line explanation. The reader is smart and tired.
- **600 to 1300 words**, in sections. A heading is a short line (under 90
  characters) with no closing punctuation, on its own between blank lines; both
  `article.html` and the print build turn those into headings. Everything else
  is a paragraph. Blank lines between paragraphs, never single line breaks, no
  Markdown marks, no HTML.
- **The excerpt is a written summary** of 15 to 45 words, not the first lines
  of the body. It is the description on the tile and in the morning email.
- **Title under 70 characters**, no trailing period, no clickbait numbers
  unless the article really is a list.
- **One to three tags** from the fixed vocabulary in
  `tests/articles-fixture/check.mjs` (the same list the worksheets use). Spread
  a day's five across different tags.
- **No invented evidence.** No "a 2023 study found", no percentages, no
  "science-backed". Say how something works and why it tends to help; that is
  more honest and reads better.
- **Never about the reader's diagnosis.** No "you may have a disorder", no
  labels for people, nothing that reads as screening. The page carries the
  "not medical advice" notice, so the article does not repeat it.
- **The closing paragraph points to a professional** for when things are
  heavier than an article can help with. Articles tagged Grief, Loss, Trauma,
  Panic or Depression end with the exact sentence
  `In the US you can call or text 988 at any time.`
- **US English** (`CLAUDE.md` has the table). The check catches the common
  ones, including "towards", "whilst" and "amongst".
- **Vary the topics day to day.** Look at the last twenty or so before choosing.
  Good ground: anxiety and worry, sleep, stress and burnout, boundaries and
  communication, self-esteem and the inner critic, habits and motivation, grief
  and change, relationships and loneliness, anger, focus, emotions, values and
  meaning, work and school, parenting and caregiving, the body and movement,
  mindfulness and grounding, how therapy works.
