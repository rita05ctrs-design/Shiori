#!/usr/bin/env python3
"""Search and download free sounds from Openverse (standard library only).

  openverse.py search "whoosh" [--license cc0] [--max-seconds 5] [--limit 10]
  openverse.py get ID OUTPUT_DIR
"""
import argparse, json, os, re, urllib.parse, urllib.request

API = "https://api.openverse.org/v1/audio/"
UA = {"User-Agent": "openverse-audio-skill/1.0"}


def fetch(url, timeout=60):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout)


def search(a):
    q = {"q": a.query, "license": a.license, "page_size": min(20, a.limit * 2)}
    data = json.load(fetch(API + "?" + urllib.parse.urlencode(q)))
    rows = [r for r in data["results"] if not a.max_seconds or (r.get("duration") or 0) <= a.max_seconds * 1000]
    for r in rows[: a.limit]:
        print(f'{r["id"]}  {(r.get("duration") or 0) / 1000:6.1f}s  {r["license"]:8} {r.get("provider")}  {r["title"]}')
    if not rows:
        print("Aucun son trouvé.")


def get(a):
    r = json.load(fetch(API + urllib.parse.quote(a.id, safe="") + "/"))
    os.makedirs(a.out, exist_ok=True)
    slug = re.sub(r"[^a-z0-9]+", "-", r["title"].lower()).strip("-")[:50] or "son"
    ext = re.sub(r"[^a-z0-9]", "", (r.get("filetype") or "mp3").lower()) or "mp3"
    path = os.path.join(a.out, f"{slug}-{r['id'][:8]}.{ext}")
    with fetch(r["url"]) as src, open(path, "wb") as dst:
        dst.write(src.read())
    with open(os.path.join(a.out, "CREDITS.md"), "a", encoding="utf-8") as f:
        f.write(f"- {os.path.basename(path)} : {r.get('attribution') or r['title']} ({r['foreign_landing_url']})\n")
    print(path)


p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
s = p.add_subparsers(required=True)
x = s.add_parser("search"); x.add_argument("query"); x.add_argument("--license", default="cc0")
x.add_argument("--max-seconds", type=float); x.add_argument("--limit", type=int, default=10); x.set_defaults(f=search)
x = s.add_parser("get"); x.add_argument("id"); x.add_argument("out"); x.set_defaults(f=get)
a = p.parse_args(); a.f(a)
