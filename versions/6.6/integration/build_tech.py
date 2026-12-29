#!/usr/bin/env python3
"""Tech news snapshot (moremoonshots.com/news sources) -> pages/data/tech.json. Fail-soft per source."""
import gzip, html, json, re, time, urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

OUT = Path.home() / "workspace/argus/pages/data/tech.json"
FEEDS = [
    ("Interesting Engineering", "Engineering", "https://interestingengineering.com/feed"),
    ("NASASpaceFlight", "Space", "https://www.nasaspaceflight.com/feed/"),
    ("New Atlas", "Science", "https://newatlas.com/index.rss"),
    ("TechCrunch AI", "AI", "https://techcrunch.com/category/artificial-intelligence/feed/"),
    ("Electrek", "Energy", "https://electrek.co/feed/"),
    ("Google DeepMind", "AI", "https://deepmind.google/blog/rss.xml"),
    ("SciTechDaily", "Science", "https://scitechdaily.com/feed/"),
    ("The Decoder", "AI", "https://the-decoder.com/feed/"),
    ("ScienceDaily", "Science", "https://www.sciencedaily.com/rss/all.xml"),
    ("IEEE Spectrum", "Computing", "https://spectrum.ieee.org/feeds/feed.rss"),
    ("Scientific American", "Science", "https://www.scientificamerican.com/platform/syndication/rss/"),
    ("Fight Aging!", "Longevity", "https://www.fightaging.org/feed/"),
]
CATS = [
    ("AI", r"\b(ai|artificial intelligence|llm|chatgpt|openai|anthropic|gemini|neural|machine learning|gpt)\b"),
    ("Space", r"\b(space|nasa|rocket|satellite|mars|moon|lunar|orbit|starship|spacex|telescope|astronaut)\b"),
    ("Energy", r"\b(battery|ev\b|electric vehicle|solar|fusion|energy|charging|hydrogen|nuclear)\b"),
    ("Robotics", r"\b(robot|robotic|drone|humanoid)\b"),
    ("Biotech", r"\b(gene|crispr|protein|cell|biotech|dna|vaccine|cancer|drug)\b"),
    ("Longevity", r"\b(aging|longevity|lifespan|senescen|rejuvenat)\b"),
    ("Computing", r"\b(chip|quantum|semiconductor|processor|computer|software|cyber)\b"),
    ("Engineering", r"\b(engineer|bridge|material|3d print|manufactur|turbine|aircraft)\b"),
]

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 ArgusGodsEye/3.1", "Accept-Encoding": "gzip"})
    with urllib.request.urlopen(req, timeout=30) as r:
        b = r.read()
    if b[:2] == b"\x1f\x8b":
        b = gzip.decompress(b)
    return b

def text(el, *names):
    for n in names:
        for c in el:
            if c.tag.split("}")[-1] == n and c.text:
                return html.unescape(c.text.strip())
            if c.tag.split("}")[-1] == n and c.get("href"):
                return c.get("href")
    return ""

def parse_ts(s):
    if not s:
        return 0
    try:
        return int(parsedate_to_datetime(s).timestamp())
    except Exception:
        try:
            return int(datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp())
        except Exception:
            return 0

def guess(title, default):
    t = title.lower()
    for cat, pat in CATS:
        if re.search(pat, t):
            return cat
    return default

items, status = [], {}
for source, default, url in FEEDS:
    try:
        root = ET.fromstring(fetch(url))
        found = [e for e in root.iter() if e.tag.split("}")[-1] in ("item", "entry")]
        n = 0
        for e in found:
            title, link = text(e, "title"), text(e, "link")
            if not title or not link.startswith("http"):
                continue
            ts = parse_ts(text(e, "pubDate", "published", "updated", "date"))
            items.append({"title": title, "source": source, "category": guess(title, default),
                          "url": link, "ts": ts})
            n += 1
        status[source] = n
    except Exception as ex:
        status[source] = f"FAILED {repr(ex)[:80]}"
    print(source, status[source])

# dedupe by url, newest first
seen, uniq = set(), []
for i in sorted(items, key=lambda x: -x["ts"]):
    if i["url"] not in seen:
        seen.add(i["url"]); uniq.append(i)
if uniq:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"generated": int(time.time()), "count": len(uniq),
                               "sources": status, "items": uniq}))
print("tech", len(uniq), "items ->", OUT)
