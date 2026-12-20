#!/usr/bin/env python3
"""Give an article a free public domain photo.

Every article in data/articles.json carries a `photo`: a 1200x630 JPEG under
site/assets/articles/<slug>.jpg (the page's hero and its social share image),
an alt text, a credit line, and the page the photo came from. This tool finds
the photo, through Openverse (https://openverse.org), which indexes openly
licensed images; it asks only for CC0 and Public Domain Mark photographs, from
StockSnap, rawpixel and Flickr, the three whose files download cleanly.

    python3 tools/article_photos.py --missing
        List the articles that have no photo yet.

    python3 tools/article_photos.py <slug> "<search words>" "<alt text>"
        Find a photo for one article, save it, and record it in articles.json.
        Add --pick N to take the Nth candidate instead of the first, or --list
        to see the candidates without saving anything.

    python3 tools/article_photos.py --plan plan.json
        Many at once: a JSON list of {"slug", "query", "alt"}, where "query"
        is the search words or a list of them to try in turn. Articles that
        share a query share its pool of candidates, and no photo is used twice.

The search words describe the picture, not the article ("forest path morning
light", "two mugs of tea"); keep to calm scenes and objects, never a face. The
alt text says what is in the picture in one short sentence. Openverse allows
an anonymous client 20 searches a minute and 200 a day, so responses are
cached under --cache (the system temp folder by default) and the tool pauses
between searches.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import re
import shutil
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "articles.json"
OUT_DIR = ROOT / "site" / "assets" / "articles"
API = "https://api.openverse.org/v1/images/"
SOURCES = "stocksnap,rawpixel,flickr"
PREFER = {"stocksnap": 0, "rawpixel": 1, "flickr": 2}
SOURCE_NAMES = {"stocksnap": "StockSnap", "rawpixel": "rawpixel", "flickr": "Flickr"}
LICENSES = {"cc0": "CC0", "pdm": "Public domain"}
WIDTH, HEIGHT = 1200, 630
UA = "TheragleePhotoFetch/1.0 (+https://theraglee.com)"
PAUSE = 3.2  # seconds between searches: under 20 a minute
# Words in a title or tag that mean the picture is not a calm photograph of a
# place or a thing: renders and game avatars, signs and posters, scans of old
# art, archive photographs of soldiers and officials.
SKIP = ("second life", "secondlife", "render", "3d", "avatar", "sign", "poster", "painting", "drawing",
        "engraving", "illustration", "stereo", "print", "museum", "archive", "collage", "soldier",
        "military", "army", "navy", "war", "president", "minister", "sexy", "lingerie", "bikini", "model",
        "advert", "ad ", "logo", "brand", "selfie", "portrait", "face", "smiling", "man ", "woman ", "girl",
        "boy ", "people", "doctor", "nurse", "patient", "forklift", "campus", "college", "university")

_last_search = 0.0


def load() -> list[dict]:
    return json.loads(DATA.read_text(encoding="utf-8"))


def save(rows: list[dict]) -> None:
    DATA.write_text(json.dumps(rows, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


FALLBACKS = ROOT / "data" / "fallback-photos.json"


def assign_fallback(row: dict, alt: str | None = None) -> dict:
    """
    Give an article one of the house photos, and say which.

    A search cannot always find a photograph that is free, suitable and not
    already used, and Openverse's allowance runs out. Rather than let a day go
    unpublished, the article takes a house photo from data/fallback-photos.json.
    These are the only photographs allowed to appear on more than one article,
    and the article check enforces that. Pick the one used least so far, so they
    spread out rather than one appearing everywhere.
    """
    house = json.loads(FALLBACKS.read_text(encoding="utf-8"))
    counts = {h["source"]: 0 for h in house}
    for other in load():
        src = (other.get("photo") or {}).get("source")
        if src in counts and other["slug"] != row["slug"]:
            counts[src] += 1
    choice = min(house, key=lambda h: (counts[h["source"]], h["name"]))
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(ROOT / "site" / choice["image"], OUT_DIR / f"{row['slug']}.jpg")
    row["photo"] = {"file": f"assets/articles/{row['slug']}.jpg",
                    "alt": alt or choice["alt"],
                    "credit": choice["credit"],
                    "source": choice["source"],
                    "license": choice["license"]}
    return row["photo"]


def _token() -> str | None:
    """
    A bearer token for the registered Openverse application, or None.

    Anonymous callers share a small daily search allowance with everybody else
    on the same network, which runs out. Point OPENVERSE_CREDENTIALS at a JSON
    file holding the application's ``client_id`` and ``client_secret`` and the
    tool authenticates instead, which raises the allowance to 10000 searches a
    day and counts them against the application rather than the network. The
    file holds a secret, so it lives outside this repository. Without it the
    tool works exactly as before, anonymously.
    """
    path = os.environ.get("OPENVERSE_CREDENTIALS")
    if not path or not Path(path).is_file():
        return None
    store = Path(path).with_name("openverse-token.json")
    if store.is_file():
        kept = json.loads(store.read_text(encoding="utf-8"))
        if kept.get("expires_at", 0) > time.time() + 300:
            return kept["access_token"]
    creds = json.loads(Path(path).read_text(encoding="utf-8"))
    body = urllib.parse.urlencode({"client_id": creds["client_id"],
                                   "client_secret": creds["client_secret"],
                                   "grant_type": "client_credentials"}).encode()
    req = urllib.request.Request(API.replace("/images/", "/auth_tokens/token/"), data=body,
                                 headers={"Content-Type": "application/x-www-form-urlencoded",
                                          "User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        got = json.loads(r.read())
    got["expires_at"] = time.time() + int(got.get("expires_in", 0))
    store.write_text(json.dumps(got), encoding="utf-8")
    store.chmod(0o600)
    return got["access_token"]


def fetch(url: str, timeout: int = 60) -> bytes:
    headers = {"User-Agent": UA, "Accept": "*/*"}
    try:
        token = _token()
    except Exception as exc:                      # fall back to anonymous
        print(f"  (openverse: no token, continuing anonymously: {exc})")
        token = None
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def search(query: str, cache: Path, sources: str = SOURCES) -> list[dict]:
    """Up to twenty public domain photographs matching the words, cached."""
    global _last_search
    key = hashlib.sha1(f"{query.lower().strip()}|{sources}".encode()).hexdigest()[:16]
    hit = cache / f"{key}.json"
    if hit.exists():
        return json.loads(hit.read_text(encoding="utf-8"))["results"]
    params = {"q": query, "license": "cc0,pdm", "category": "photograph",
              "source": sources, "page_size": "20", "mature": "false"}
    wait = PAUSE - (time.monotonic() - _last_search)
    if wait > 0:
        time.sleep(wait)
    _last_search = time.monotonic()
    body = fetch(API + "?" + urllib.parse.urlencode(params))
    cache.mkdir(parents=True, exist_ok=True)
    hit.write_bytes(body)
    return json.loads(body)["results"]


def candidates(results: list[dict]) -> list[dict]:
    """Landscape photographs wide enough to crop to 1200x630, best source first."""
    good = []
    for r in results:
        w, h = r.get("width") or 0, r.get("height") or 0
        if r.get("mature") or r.get("source") not in PREFER:
            continue
        if w < 900 or h < 500 or w / h < 1.2:
            continue
        if r["source"] == "rawpixel" and "photo" not in (r.get("foreign_landing_url") or ""):
            continue  # rawpixel also indexes scans of old artwork
        words = " ".join([r.get("title") or "", r.get("creator") or ""] +
                         [t.get("name", "") for t in (r.get("tags") or [])]).lower() + " "
        if any(k in words for k in SKIP):
            continue
        good.append(r)
    good.sort(key=lambda r: (PREFER[r["source"]], -(r.get("width") or 0)))
    return good


def clean_name(name: str) -> str:
    """StockSnap names reach Openverse URL-escaped ("Krzysztof%20Puszczy%u0144ski");
    give the photographer their real name back."""
    name = re.sub(r"%u([0-9a-fA-F]{4})", lambda m: chr(int(m.group(1), 16)), name)
    try:
        name = urllib.parse.unquote(name, encoding="utf-8", errors="strict")
    except UnicodeDecodeError:
        name = urllib.parse.unquote(name, encoding="latin-1")
    return " ".join(name.split())


def credit(r: dict) -> str:
    who = clean_name(r.get("creator") or "")
    by = f"Photo by {who} " if who else "Photo "
    return f"{by}via {SOURCE_NAMES[r['source']]}, {LICENSES[r['license']]}"


def to_jpeg(raw: bytes) -> bytes:
    im = Image.open(io.BytesIO(raw))
    im = ImageOps.exif_transpose(im).convert("RGB")
    im = ImageOps.fit(im, (WIDTH, HEIGHT), method=Image.Resampling.LANCZOS, centering=(0.5, 0.45))
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=80, optimize=True, progressive=True)
    return buf.getvalue()


def used_sources(rows: list[dict]) -> set[str]:
    return {a["photo"]["source"] for a in rows if a.get("photo")}


def choose(query: str | list[str], cache: Path, taken: set[str], pick: int | None = None,
           sources: str = SOURCES) -> dict | None:
    """The first unused candidate for the words; a list of queries is tried in
    order, so a plan can name a fallback for a narrow search."""
    for words in [query] if isinstance(query, str) else query:
        pool = [c for c in candidates(search(words, cache, sources)) if c["foreign_landing_url"] not in taken]
        if pick is not None:
            return pool[pick - 1] if 0 < pick <= len(pool) else None
        if pool:
            return pool[0]
    return None


def assign(article: dict, r: dict, alt: str) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out = OUT_DIR / f"{article['slug']}.jpg"
    out.write_bytes(to_jpeg(fetch(r["url"])))
    article["photo"] = {
        "file": f"assets/articles/{article['slug']}.jpg",
        "alt": alt.strip(),
        "credit": credit(r),
        "source": r["foreign_landing_url"],
        "license": r["license"],
    }
    print(f"{article['slug']}: {r['source']} {r['width']}x{r['height']} — {(r.get('title') or '')[:50]!r} -> {out.relative_to(ROOT)}")


def main(argv: list[str]) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("slug", nargs="?")
    p.add_argument("query", nargs="?")
    p.add_argument("alt", nargs="?")
    p.add_argument("--plan", type=Path, help="JSON list of {slug, query, alt}")
    p.add_argument("--missing", action="store_true", help="list articles without a photo")
    p.add_argument("--list", action="store_true", help="show the candidates for the words, save nothing")
    p.add_argument("--pick", type=int, help="take the Nth candidate (1-based)")
    p.add_argument("--replace", action="store_true", help="give an article that has a photo a new one")
    p.add_argument("--fallback", action="store_true",
                   help="use a house photo from data/fallback-photos.json instead of searching")
    p.add_argument("--cache", type=Path, default=Path(tempfile.gettempdir()) / "theraglee-article-photos")
    p.add_argument("--sources", default=SOURCES,
                   help=f"which of {SOURCES} to search; StockSnap and rawpixel are curated, Flickr is not")
    a = p.parse_args(argv)

    rows = load()
    by_slug = {r["slug"]: r for r in rows}

    if a.missing:
        missing = [r["slug"] for r in rows if not r.get("photo")]
        print("\n".join(missing) if missing else "every article has a photo")
        return 0

    if a.fallback:
        if not a.slug:
            p.error("--fallback needs the slug")
        row = by_slug.get(a.slug)
        if row is None:
            print(f"not in articles.json: {a.slug}")
            return 1
        if row.get("photo") and not a.replace:
            print(f"{a.slug}: already has a photo; pass --replace to swap it")
            return 1
        print(f"{a.slug}: {assign_fallback(row, a.alt)['credit']}")
        save(rows)
        return 0

    if a.list:
        words = a.query or a.slug
        if not words:
            p.error("--list needs the search words")
        taken = used_sources(rows)
        for i, c in enumerate(candidates(search(words, a.cache, a.sources)), 1):
            flag = " (used)" if c["foreign_landing_url"] in taken else ""
            print(f"{i:2}. {c['source']:9} {c['license']:3} {c['width']}x{c['height']} {c['title'][:60]!r} {c['foreign_landing_url']}{flag}")
        return 0

    if a.plan:
        plan = json.loads(a.plan.read_text(encoding="utf-8"))
    elif a.slug and a.query and a.alt:
        plan = [{"slug": a.slug, "query": a.query, "alt": a.alt}]
    else:
        p.error("give a slug, search words and alt text, or --plan, --missing or --list")

    taken = used_sources(rows)
    failed = []
    for item in plan:
        art = by_slug.get(item["slug"])
        if not art:
            sys.exit(f"not in {DATA.name}: {item['slug']}")
        if art.get("photo") and not a.replace:
            continue
        if art.get("photo"):
            taken.discard(art["photo"]["source"])
        try:
            r = choose(item["query"], a.cache, taken, a.pick if len(plan) == 1 else None, a.sources)
            if not r:
                failed.append(f"{item['slug']}: nothing left for {item['query']!r}")
                continue
            assign(art, r, item["alt"])
            taken.add(r["foreign_landing_url"])
        except Exception as e:  # keep going; the rest of the plan still runs
            failed.append(f"{item['slug']}: {e}")
            continue
        save(rows)
    if failed:
        print("\n".join(failed), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
