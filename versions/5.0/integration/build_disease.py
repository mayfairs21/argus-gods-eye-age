#!/usr/bin/env python3
"""Disease & outbreaks -> pages/data/disease.json. Free/keyless, fail-soft per source."""
import gzip, hashlib, html, json, math, re, time, urllib.request, urllib.parse
import xml.etree.ElementTree as ET
from datetime import datetime
from email.utils import parsedate_to_datetime
from pathlib import Path

ROOT = Path.home() / "workspace/argus"
OUT = ROOT / "pages/data/disease.json"
CACHE = ROOT / "snapshot-cache/disease.json"
# country/place centroids (lat, lon) - common outbreak geographies + aliases
PLACES = {
 "united states":(39.8,-98.6),"usa":(39.8,-98.6),"u.s.":(39.8,-98.6),"america":(39.8,-98.6),
 "canada":(56.1,-106.3),"mexico":(23.6,-102.6),"brazil":(-14.2,-51.9),"peru":(-9.2,-75.0),
 "colombia":(4.6,-74.1),"argentina":(-38.4,-63.6),"chile":(-35.7,-71.5),"bolivia":(-16.3,-63.6),
 "ecuador":(-1.8,-78.2),"venezuela":(6.4,-66.6),"guyana":(4.9,-58.9),"paraguay":(-23.4,-58.4),
 "uruguay":(-32.5,-55.8),"haiti":(18.9,-72.3),"dominican republic":(18.7,-70.2),"cuba":(21.5,-78.7),
 "puerto rico":(18.2,-66.5),"panama":(8.5,-80.8),"guatemala":(15.5,-90.3),"honduras":(15.2,-86.2),
 "nicaragua":(12.9,-85.2),"costa rica":(9.7,-84.0),"jamaica":(18.1,-77.3),
 "democratic republic of the congo":(-2.9,23.7),"dr congo":(-2.9,23.7),"drc":(-2.9,23.7),"congo":(-0.7,14.9),
 "uganda":(1.4,32.4),"kenya":(0.5,37.9),"tanzania":(-6.4,34.9),"ethiopia":(9.1,40.5),"somalia":(5.2,46.2),
 "sudan":(12.9,30.2),"south sudan":(7.9,29.7),"nigeria":(9.1,8.7),"ghana":(7.9,-1.2),"cameroon":(7.4,12.4),
 "angola":(-12.3,17.9),"zambia":(-13.1,27.8),"zimbabwe":(-19.0,29.9),"mozambique":(-17.3,35.5),
 "madagascar":(-19.0,47.0),"malawi":(-13.3,34.3),"rwanda":(-1.9,30.1),"burundi":(-3.4,29.9),
 "central african republic":(6.6,20.9),"chad":(15.5,18.7),"niger":(17.6,8.1),"mali":(17.6,-4.0),
 "burkina faso":(12.2,-1.7),"guinea":(9.9,-11.8),"sierra leone":(8.5,-11.8),"liberia":(6.4,-9.3),
 "côte d'ivoire":(7.5,-5.5),"ivory coast":(7.5,-5.5),"senegal":(14.5,-14.5),"gambia":(13.4,-15.3),
 "mauritania":(21.0,-10.9),"south africa":(-29.0,24.7),"namibia":(-22.6,17.1),"botswana":(-22.3,24.7),
 "egypt":(26.8,30.8),"libya":(26.3,17.2),"algeria":(28.0,2.6),"morocco":(31.8,-6.0),"tunisia":(33.9,9.6),
 "eritrea":(15.2,39.8),"djibouti":(11.8,42.6),"comoros":(-11.9,43.9),"mauritius":(-20.2,57.5),
 "india":(21.1,78.4),"pakistan":(30.4,69.3),"bangladesh":(23.7,90.4),"nepal":(28.4,84.1),
 "sri lanka":(7.9,80.7),"china":(35.9,104.2),"japan":(36.2,138.3),"south korea":(36.5,127.9),
 "korea":(36.5,127.9),"vietnam":(14.1,108.3),"viet nam":(14.1,108.3),"thailand":(15.9,101.0),
 "myanmar":(21.9,96.0),"cambodia":(12.7,105.0),"laos":(19.9,102.5),"malaysia":(4.2,102.0),
 "indonesia":(-0.8,113.9),"philippines":(12.9,121.8),"singapore":(1.35,103.8),"taiwan":(23.7,121.0),
 "hong kong":(22.3,114.2),"mongolia":(46.9,103.8),"afghanistan":(33.9,67.7),"iran":(32.4,53.7),
 "iraq":(33.2,43.7),"saudi arabia":(23.9,45.1),"yemen":(15.6,47.6),"syria":(35.0,38.0),
 "lebanon":(33.9,35.9),"israel":(31.0,34.9),"jordan":(31.2,36.6),"turkey":(39.0,35.2),"türkiye":(39.0,35.2),
 "qatar":(25.3,51.2),"kuwait":(29.3,47.5),"oman":(21.5,57.0),"united arab emirates":(24.2,54.3),
 "united kingdom":(54.0,-2.5),"uk":(54.0,-2.5),"england":(52.4,-1.5),"france":(46.6,2.5),
 "germany":(51.2,10.4),"italy":(42.8,12.8),"spain":(40.2,-3.6),"portugal":(39.6,-8.0),
 "netherlands":(52.2,5.3),"belgium":(50.6,4.6),"switzerland":(46.8,8.2),"austria":(47.6,14.1),
 "poland":(51.9,19.1),"ukraine":(48.4,31.2),"russia":(61.5,105.3),"romania":(45.9,25.0),
 "bulgaria":(42.8,25.5),"greece":(39.1,21.8),"sweden":(62.0,15.0),"norway":(64.6,11.5),
 "finland":(63.2,25.9),"denmark":(56.3,9.5),"ireland":(53.2,-8.2),"iceland":(65.0,-18.7),
 "czech":(49.8,15.5),"hungary":(47.2,19.5),"croatia":(45.1,15.2),"serbia":(43.9,20.9),
 "australia":(-25.3,133.8),"new zealand":(-41.8,172.8),"papua new guinea":(-6.3,147.0),
 "fiji":(-17.8,178.1),"solomon islands":(-9.6,160.2),"vanuatu":(-15.4,167.0),
 "georgia":(42.3,43.7),"armenia":(40.1,44.9),"azerbaijan":(40.1,47.6),"kazakhstan":(48.0,67.0),
 "uzbekistan":(41.4,64.6),"kyrgyzstan":(41.2,74.8),"tajikistan":(38.9,71.3),"turkmenistan":(39.1,59.4),
 "belarus":(53.7,28.0),"moldova":(47.4,28.4),"lithuania":(56.0,24.0),"latvia":(56.9,24.6),
 "estonia":(58.6,25.0),"slovakia":(48.7,19.7),"slovenia":(46.2,15.0),"albania":(41.2,20.2),
 "north macedonia":(41.6,21.7),"bosnia":(43.9,17.7),"montenegro":(42.7,19.4),
 "tennessee":(35.9,-86.4),"texas":(31.5,-99.3),"florida":(27.8,-81.7),"california":(36.8,-119.4),
 "new york":(43.0,-75.5),"arizona":(34.3,-111.7),"colorado":(39.0,-105.5),"ohio":(40.4,-82.8),
 "georgia state":(32.7,-83.4),"washington":(47.4,-120.7),"oregon":(43.9,-120.6),
}
# longest names first so "democratic republic of the congo" beats "congo"
PLACE_KEYS = sorted(PLACES, key=len, reverse=True)
SEV = [(9.0,r"ebola|marburg|lassa|plague|hemorrhagic|haemorrhagic|pandemic"),
       (8.0,r"cholera|measles|mpox|monkeypox|avian influenza|bird flu|h5n1|h7n9|dengue|yellow fever|polio|meningitis|diphtheria|anthrax|rabies"),
       (6.5,r"outbreak|influenza|flu\b|covid|sars|mers|zika|malaria|tuberculosis|hepatitis|salmonella|listeria|e\. ?coli|norovirus|pertussis|whooping cough|west nile|chikungunya|nipah|hantavirus|legionnaires")]
FEEDS = [
 ("CDC HAN","https://tools.cdc.gov/api/v2/resources/media/413690.rss"),
 ("CDC Travel Notices","https://wwwnc.cdc.gov/travel/rss/notices.xml"),
 ("ECDC","https://www.ecdc.europa.eu/en/taxonomy/term/1505/feed"),
 ("WHO AFRO","https://www.afro.who.int/rss/emergencies.xml"),
 ("PAHO","https://www.paho.org/en/rss.xml"),
]
WHO = "https://www.who.int/api/news/diseaseoutbreaknews?$orderby=PublicationDate desc&$top=60"

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent":"Mozilla/5.0 ArgusGodsEye/3.3","Accept-Encoding":"gzip"})
    with urllib.request.urlopen(req, timeout=30) as r: b = r.read()
    return gzip.decompress(b) if b[:2]==b"\x1f\x8b" else b

def clean(s):
    return html.unescape(re.sub(r"<[^>]+>"," ",s or "")).strip() if s else ""
def parse_ts(s):
    if not s: return 0
    try: return int(parsedate_to_datetime(s).timestamp())
    except Exception:
        try: return int(datetime.fromisoformat(str(s).replace("Z","+00:00")).timestamp())
        except Exception: return 0
def severity(title):
    t=title.lower()
    for v,p in SEV:
        if re.search(p,t): return v
    return 5.0
def locate(text):
    t=" "+text.lower()+" "
    for k in PLACE_KEYS:
        if re.search(r"(?<![a-z])"+re.escape(k)+r"(?![a-z])",t):
            return PLACES[k],k.title()
    return None,None
def mk(title,source,ts,url,summary,place_hint=""):
    title=clean(title); summary=clean(summary)[:600]
    if not title: return None
    loc,place = locate(place_hint+" "+title+" "+summary[:200])
    if not loc: return None
    return {"id":"disease-"+hashlib.md5((source+title+url).encode()).hexdigest()[:12],
      "title":title,"category":"outbreak","source":source,"lat":loc[0],"lon":loc[1],
      "severity":severity(title),"ts":ts or int(time.time()),"url":url,"summary":summary,
      "props":{"place":place}}

events, status = [], {}
# WHO DON OData
try:
    d=json.loads(fetch(urllib.parse.quote(WHO,safe=":/?&=$")))
    n=0
    for it in d.get("value",[]):
        title=it.get("Title") or ""
        url="https://www.who.int/emergencies/disease-outbreak-news/item/"+(it.get("UrlName") or "")
        e=mk(title,"WHO Disease Outbreak News",parse_ts(it.get("PublicationDate")),url,
             it.get("Summary") or it.get("Overview") or "")
        if e: events.append(e); n+=1
    status["WHO Disease Outbreak News"]=n
except Exception as ex: status["WHO Disease Outbreak News"]=f"err {ex}"
# RSS feeds
for source,url in FEEDS:
    try:
        root=ET.fromstring(fetch(url)); n=0
        for el in root.iter():
            if el.tag.split("}")[-1] not in ("item","entry"): continue
            f={}
            for c in el:
                k=c.tag.split("}")[-1]
                if k not in f: f[k]=c.text or c.get("href") or ""
            e=mk(f.get("title",""),source,parse_ts(f.get("pubDate") or f.get("published") or f.get("updated") or f.get("date")),
                 f.get("link",""),f.get("description") or f.get("summary") or "", "United States" if source.startswith("CDC") else "")
            if e: events.append(e); n+=1
        status[source]=n
    except Exception as ex: status[source]=f"err {ex}"
# backend outbreak/health_news
try:
    n=0
    with gzip.open(ROOT/"private/latest-events.jsonl.gz","rt") as fh:
        for line in fh:
            r=json.loads(line)
            if r.get("category") not in ("outbreak","health_news"): continue
            if r.get("lat") is None: 
                e=mk(r.get("title",""),"AGE backend ("+(r.get("source") or "?")+")",int(r.get("ts") or 0),r.get("url") or "",r.get("summary") or "")
            else:
                e=mk(r.get("title",""),"AGE backend ("+(r.get("source") or "?")+")",int(r.get("ts") or 0),r.get("url") or "",r.get("summary") or "")
                if e: e["lat"],e["lon"]=r["lat"],r["lon"]
            if e:
                if r.get("severity"): e["severity"]=max(e["severity"],float(r["severity"]))
                events.append(e); n+=1
    status["AGE backend"]=n
except Exception as ex: status["AGE backend"]=f"err {ex}"

cutoff=int(time.time())-180*86400
seen={}
for e in events:
    if e["ts"]<cutoff: continue
    key=re.sub(r"\W+"," ",e["title"].lower()).strip()[:90]
    if key not in seen or e["ts"]>seen[key]["ts"]: seen[key]=e
events=sorted(seen.values(),key=lambda e:-e["ts"])
# jitter duplicates at same centroid
counts={}
for e in events:
    k=(round(e["lat"],2),round(e["lon"],2)); i=counts.get(k,0); counts[k]=i+1
    if i:
        ang=i*2.39996; rad=0.35*math.sqrt(i)
        e["lat"]=round(e["lat"]+rad*math.sin(ang),4); e["lon"]=round(e["lon"]+rad*math.cos(ang),4)
out={"generated":int(time.time()),"count":len(events),"sources":status,"events":events}
if events:
    OUT.parent.mkdir(parents=True,exist_ok=True); CACHE.parent.mkdir(parents=True,exist_ok=True)
    OUT.write_text(json.dumps(out)); CACHE.write_text(json.dumps(out))
elif CACHE.exists():
    OUT.write_text(CACHE.read_text()); print("disease: all sources empty, cache kept")
print("disease",len(events),status)
for e in events[:8]: print(" ",e["severity"],e["source"],"|",e["title"][:110])
