#!/usr/bin/env python3
"""Economy/World/US news snapshots -> pages/data/{economy,world,us}.json. Fail-soft per source."""
import urllib.parse
import gzip, html, json, re, time, urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime
from email.utils import parsedate_to_datetime
from pathlib import Path

import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from classify import classify
BASE = Path.home() / "workspace/argus/pages/data"
TABS = {
 "economy": [
  ("Bloomberg Markets", "Markets", "https://feeds.bloomberg.com/markets/news.rss"),
  ("WSJ Markets", "Markets", "https://feeds.a.dj.com/rss/RSSMarketsMain.xml"),
  ("Financial Times", "Markets", "https://www.ft.com/rss/home"),
  ("MarketWatch", "Markets", "https://feeds.marketwatch.com/marketwatch/topstories/"),
  ("CNBC", "Business", "https://www.cnbc.com/id/100003114/device/rss/rss.html"),
  ("Federal Reserve", "Central banks", "https://www.federalreserve.gov/feeds/press_all.xml"),
  ("BEA", "Data", "https://www.bea.gov/rss.xml"),
  ("Reuters Business", "Business", "https://www.reutersagency.com/feed/?best-topics=business-finance&post_type=best"),
  ("BLS", "Data", "https://www.bls.gov/feed/bls_latest.rss"),
  ("EIA Today in Energy", "Energy", "https://www.eia.gov/rss/todayinenergy.xml"),
 ],
 "world": [
  ("BBC World", "World", "https://feeds.bbci.co.uk/news/world/rss.xml"),
  ("Al Jazeera", "World", "https://www.aljazeera.com/xml/rss/all.xml"),
  ("DW", "World", "https://rss.dw.com/rdf/rss-en-world"),
  ("Guardian World", "World", "https://www.theguardian.com/world/rss"),
  ("NPR World", "World", "https://feeds.npr.org/1004/rss.xml"),
  ("UN News", "World", "https://news.un.org/feed/subscribe/en/news/all/rss.xml"),
  ("ReliefWeb", "Humanitarian", "https://reliefweb.int/updates/rss.xml"),
  ("France24", "World", "https://www.france24.com/en/rss"),
 ],
 "us": [
  ("NPR", "National", "https://feeds.npr.org/1001/rss.xml"),
  ("PBS NewsHour", "National", "https://www.pbs.org/newshour/feeds/rss/headlines"),
  ("ABC News", "National", "https://feeds.abcnews.com/abcnews/usheadlines"),
  ("CBS News", "National", "https://www.cbsnews.com/latest/rss/us"),
  ("NBC News", "National", "https://feeds.nbcnews.com/nbcnews/public/news"),
  ("Politico", "Politics", "https://rss.politico.com/politics-news.xml"),
  ("The Hill", "Politics", "https://thehill.com/feed/"),
  ("Tennessee Lookout", "Tennessee", "https://tennesseelookout.com/feed/"),
  ("WPLN Nashville", "Tennessee", "https://wpln.org/feed/"),
 ],
}
CATS = {
 "economy": [("Markets", r"\b(stock|shares|market|dow|nasdaq|s&p|bond|yield|index|futures)\b"),
  ("Central banks", r"\b(fed|federal reserve|interest rate|rate cut|rate hike|inflation|powell|ecb|central bank)\b"),
  ("Energy", r"\b(oil|gas|energy|opec|crude|lng)\b"),
  ("Trade", r"\b(tariff|trade|export|import|china)\b"),
  ("Crypto", r"\b(bitcoin|crypto|ethereum)\b"),
  ("Data", r"\b(gdp|jobs|unemployment|retail sales|consumer|housing)\b")],
 "world": [
  ("Humanitarian", r"\b(aid|refugee|famine|displaced|humanitarian|earthquake|flood)\b"),
  ("Politics", r"\b(election|president|prime minister|parliament|summit)\b")],
 "us": [("Politics", r"\b(trump|congress|senate|house|election|supreme court|white house|governor)\b"),
  ("Tennessee", r"\b(tennessee|nashville|memphis|knoxville|chattanooga|sumner|gallatin)\b"),
  ("Weather", r"\b(storm|tornado|hurricane|flood|snow|wildfire)\b"),
],
}

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 ArgusGodsEye/3.1", "Accept-Encoding": "gzip"})
    with urllib.request.urlopen(req, timeout=30) as r:
        b = r.read()
    return gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b

def text(el, *names):
    for n in names:
        for c in el:
            if c.tag.split("}")[-1] == n and c.text:
                return html.unescape(c.text.strip())
            if c.tag.split("}")[-1] == n and c.get("href"):
                return c.get("href")
    return ""

def parse_ts(s):
    if not s: return 0
    try: return int(parsedate_to_datetime(s).timestamp())
    except Exception:
        try: return int(datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp())
        except Exception: return 0

for tab, feeds in TABS.items():
    items, status = [], {}
    for source, default, url in feeds:
        try:
            root = ET.fromstring(fetch(url))
            found = [e for e in root.iter() if e.tag.split("}")[-1] in ("item", "entry")]
            n = 0
            for e in found:
                title, link = text(e, "title"), text(e, "link")
                if not title or not link.startswith("http"): continue
                cat = default
                for c, pat in CATS[tab]:
                    if re.search(pat, title.lower()): cat = c; break
                category,reason=classify({'title':title})
                cat={'crime':'Crime','international_military':'International military actions and tensions','protest':'Protests and civil unrest'}.get(category,cat)
                items.append({"title": title, "source": source, "category": cat, "url": link,
                              "ts": parse_ts(text(e, "pubDate", "published", "updated", "date"))})
                n += 1
            status[source] = n
        except Exception as ex:
            status[source] = f"FAILED {repr(ex)[:80]}"
        print(tab, source, status[source])
    seen, uniq = set(), []
    for i in sorted(items, key=lambda x: -x["ts"]):
        url=urllib.parse.urlsplit(i["url"])
        query=sorted((k,v) for k,v in urllib.parse.parse_qsl(url.query,keep_blank_values=True)
                     if not k.lower().startswith("utm_") and k.lower() not in ("fbclid","gclid","mc_cid","mc_eid"))
        key=(url.netloc.lower(),url.path.rstrip("/"),tuple(query),url.fragment)
        if key not in seen:
            seen.add(key); uniq.append(i)
    if uniq:
        BASE.mkdir(parents=True, exist_ok=True)
        (BASE / f"{tab}.json").write_text(json.dumps(
            {"generated": int(time.time()), "count": len(uniq), "sources": status, "items": uniq}))
    print(tab, len(uniq), "items")
