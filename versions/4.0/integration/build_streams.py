#!/usr/bin/env python3
"""Fetch free no-signup public data streams -> ARGUS lite events.
Fail-soft: per-stream cache in streams-cache.json keeps last good data.
Output: streams-events.json {generated, counts, events:[lite event dicts]}
"""
import json, pathlib, struct, time, urllib.request, urllib.parse, xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor

HERE = pathlib.Path.home()/"workspace/argus"
CACHE = HERE/"streams-cache.json"
OUT = HERE/"streams-events.json"
UA = {"User-Agent": "ARGUS-globe/1.0 (public snapshot dashboard; admin@example.com)"}
NOW = time.time()

def fetch(url, timeout=30, headers=None, raw=False):
    import gzip as _gz
    last = None
    for _ in range(3):
        try:
            req = urllib.request.Request(url, headers={**UA, "Accept-Encoding": "gzip", **(headers or {})})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                b = r.read()
                if r.headers.get("Content-Encoding") == "gzip": b = _gz.decompress(b)
            return b if raw else json.loads(b)
        except Exception as e:
            last = e; time.sleep(2)
    raise last

def ev(id_, source, category, title, lat, lon, severity=3.0, ts=None, props=None, country="US"):
    if lat is None or lon is None: return None
    try: lat, lon = float(lat), float(lon)
    except Exception: return None
    if not (-90 <= lat <= 90 and -180 <= lon <= 180) or (lat == 0 and lon == 0): return None
    return {"id": f"{source}:{id_}", "domain": "GEOINT", "source": source,
            "category": category, "title": str(title), "lat": round(lat,5),
            "lon": round(lon,5), "alt": None, "severity": severity,
            "ts": ts or NOW, "country": country, "props": props or {}}

def centroid(coords):
    pts = []
    def walk(c):
        if isinstance(c, list) and c and isinstance(c[0], (int,float)): pts.append(c)
        elif isinstance(c, list):
            for x in c: walk(x)
    walk(coords)
    if not pts: return None, None
    return sum(p[1] for p in pts)/len(pts), sum(p[0] for p in pts)/len(pts)

# --- TN streams ---
def tdot():
    q = urllib.parse.urlencode({"where":"1=1","outFields":"*","f":"geojson","resultRecordCount":2000})
    from pagination import arc_all
    d=arc_all(lambda url: fetch(url,45),f"https://spatial.tdot.tn.gov/ArcGIS/rest/services/Smartway/Smartway_Events/FeatureServer/0/query?{q}")
    out = []
    for f in d.get("features", []):
        p = f.get("properties", {}); g = f.get("geometry") or {}
        lat, lon = centroid(g.get("coordinates"))
        end = (p.get("END_DATE") or 0)/1000
        if end and end < NOW - 86400: continue
        title = p.get("DESCRIPTION") or p.get("EVENT_SUBTYPE") or "TDOT event"
        out.append(ev(p.get("ID") or p.get("OBJECTID"), "tdot_smartway", "tn_tdot_event",
            f"TDOT {p.get('EVENT_TYPE','')}: {title}", lat, lon,
            6.0 if p.get("HAS_CLOSURE") else 3.5, (p.get("START_DATE") or NOW*1000)/1000,
            {"county": p.get("COUNTY_NAME"), "impact": p.get("VEHICLE_IMPACT"),
             "road": p.get("CD_ROAD_NAMES"), "source_name": "TDOT SmartWay"}))
    return [e for e in out if e]

def nws_tn():
    d = fetch("https://api.weather.gov/alerts/active?area=TN")
    out = []
    for f in d.get("features", []):
        p = f["properties"]; lat = lon = None
        if f.get("geometry"):
            lat, lon = centroid(f["geometry"].get("coordinates"))
        if lat is None:
            for z in (p.get("affectedZones") or [])[:1]:
                try:
                    zd = fetch(z, 15)
                    lat, lon = centroid((zd.get("geometry") or {}).get("coordinates"))
                except Exception: pass
        sev = {"Extreme":9,"Severe":7,"Moderate":5,"Minor":3}.get(p.get("severity"), 4)
        out.append(ev(p.get("id",""), "nws_tn", "tn_nws_alert",
            f"NWS TN {p.get('event')}: {p.get('areaDesc','')}", lat, lon, sev,
            props={"headline": p.get("headline"), "expires": p.get("expires"),
                   "sender": p.get("senderName"), "source_name": "NWS api.weather.gov"}))
    return [e for e in out if e]

def usgs_gauges():
    d = fetch("https://waterservices.usgs.gov/nwis/iv/?format=json&stateCd=TN&parameterCd=00065&siteStatus=active", 60)
    out = []
    for ts in d["value"]["timeSeries"]:
        s = ts["sourceInfo"]; geo = s.get("geoLocation", {}).get("geogLocation", {})
        vals = ts["values"][0]["value"] if ts.get("values") else []
        if not vals: continue
        v = vals[-1]
        out.append(ev(s.get("siteCode",[{}])[0].get("value"), "usgs_tn_gauges", "tn_stream_gauge",
            f"USGS gauge {s.get('siteName','TN')} — gage height {v.get('value')} ft",
            geo.get("latitude"), geo.get("longitude"), 2.5,
            props={"value_ft": v.get("value"), "time": v.get("dateTime"),
                   "source_name": "USGS Water Services"}))
    return [e for e in out if e]

def usgs_quakes():
    start = time.strftime("%Y-%m-%d", time.gmtime(NOW-30*86400))
    d = fetch(f"https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime={start}"
              "&minlatitude=33&maxlatitude=38.5&minlongitude=-92&maxlongitude=-80&minmagnitude=1")
    out = []
    for f in d.get("features", []):
        p = f["properties"]; c = f["geometry"]["coordinates"]
        out.append(ev(f["id"], "usgs_tn_quakes", "tn_earthquake",
            f"M{p.get('mag')} earthquake — {p.get('place')}", c[1], c[0],
            min(9, 2+(p.get("mag") or 0)), (p.get("time") or NOW*1000)/1000,
            {"mag": p.get("mag"), "url": p.get("url"), "source_name": "USGS"}))
    return [e for e in out if e]

# --- atypical ---
def faa_tfr():
    d = fetch("https://tools.tensorust.com/api/tfr", 45)  # FAA tfr.faa.gov data, rebuilt hourly, keyless
    out = []
    for f in d.get("features", []):
        p = f.get("properties", {})
        lat, lon = centroid((f.get("geometry") or {}).get("coordinates"))
        out.append(ev(p.get("notam_id"), "faa_tfr", "faa_tfr",
            f"TFR {p.get('type','')} {p.get('notam_id','')} — {str(p.get('description',''))}",
            lat, lon, 7.0 if p.get("type") in ("VIP","SECURITY") else 5.0,
            props={"type": p.get("type"), "state": p.get("state"),
                   "effective": p.get("effective_utc"), "expires": p.get("expires_utc"),
                   "active_now": p.get("active_now"), "url": p.get("faa_url"),
                   "source_name": "FAA TFR (via keyless GeoJSON rebuild)"}))
    return [e for e in out if e]

def swpc():
    out = []
    kp = fetch("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json")
    if kp:
        last = kp[-1]
        out.append(ev("kp", "noaa_swpc", "space_weather",
            f"Planetary Kp index {last.get('Kp')} (geomagnetic activity)", 40.01, -105.27,
            8.0 if (last.get("Kp") or 0) >= 5 else 3.0,
            props={"kp": last.get("Kp"), "time": last.get("time_tag"),
                   "source_name": "NOAA SWPC, Boulder CO"}))
    alerts = fetch("https://services.swpc.noaa.gov/products/alerts.json")
    for a in alerts:
        msg = " ".join(str(a.get("message","")).split())
        out.append(ev(a.get("product_id","")+str(a.get("issue_datetime","")), "noaa_swpc",
            "space_weather", f"SWPC {a.get('product_id')}: {msg}", 40.02, -105.26, 5.0,
            props={"issued": a.get("issue_datetime"), "source_name": "NOAA SWPC"}))
    return [e for e in out if e]

def amtrak():
    d = fetch("https://api-v3.amtraker.com/v3/trains", 45)
    out = []
    for trains in d.values():
        for t in trains:
            out.append(ev(t.get("trainID"), "amtrak_live", "amtrak_train",
                f"Amtrak {t.get('routeName')} #{t.get('trainNum')} — {t.get('trainTimely') or 'en route'}",
                t.get("lat"), t.get("lon"), 2.0,
                props={"route": t.get("routeName"), "speed_mph": t.get("velocity"),
                       "heading": t.get("heading"), "source_name": "Amtrak live (amtraker)"}))
    return [e for e in out if e]

# minimal GTFS-RT protobuf wire parser (vehicle positions only)
def _varint(b, i):
    shift = val = 0
    while True:
        x = b[i]; i += 1; val |= (x & 0x7f) << shift
        if not x & 0x80: return val, i
        shift += 7
def _fields(b):
    i, out = 0, []
    while i < len(b):
        tag, i = _varint(b, i); num, wt = tag >> 3, tag & 7
        if wt == 0: v, i = _varint(b, i)
        elif wt == 2:
            ln, i = _varint(b, i); v = b[i:i+ln]; i += ln
        elif wt == 5: v = struct.unpack("<f", b[i:i+4])[0]; i += 4
        elif wt == 1: v = struct.unpack("<d", b[i:i+8])[0]; i += 8
        else: break
        out.append((num, wt, v))
    return out
def wego():
    b = fetch("http://transitdata.nashvillemta.org/TMGTFSRealTimeWebService/vehicle/vehiclepositions.pb",
              30, raw=True)
    out = []
    for num, wt, ent in _fields(b):
        if num != 2 or wt != 2: continue
        for n2, w2, veh in _fields(ent):
            if n2 != 4 or w2 != 2: continue
            lat = lon = route = vid = None
            for n3, w3, v3 in _fields(veh):
                if n3 == 2 and w3 == 2:
                    for n4, w4, v4 in _fields(v3):
                        if n4 == 1: lat = v4
                        if n4 == 2: lon = v4
                elif n3 == 1 and w3 == 2:
                    for n4, w4, v4 in _fields(v3):
                        if n4 == 5: route = v4.decode(errors="ignore")
                elif n3 == 8 and w3 == 2:
                    for n4, w4, v4 in _fields(v3):
                        if n4 in (1,2): vid = v4.decode(errors="ignore")
            out.append(ev(vid or f"{lat},{lon}", "wego_gtfsrt", "wego_bus",
                f"WeGo bus {vid or ''} route {route or '?'} (Nashville)", lat, lon, 1.5,
                props={"route": route, "vehicle": vid, "source_name": "WeGo GTFS-RT"}))
    return [e for e in out if e]

def safecast():
    after = time.strftime("%Y-%m-%d", time.gmtime(NOW-3*86400))
    d=[];ids=set();page=1
    while True:
        group=fetch(f"https://api.safecast.org/measurements.json?captured_after={after}&per_page=250&page={page}",45)
        if not isinstance(group,list):raise ValueError("Invalid Safecast data")
        if not group:break
        new=[m for m in group if m['id'] not in ids]
        if not new:raise ValueError("Safecast did not advance")
        d.extend(new);ids.update(m['id'] for m in new)
        page+=1
    out = []
    for m in d:
        v = m.get("value")
        if v is None or v > 1000: continue  # sane filter vs faulty spikes
        out.append(ev(m.get("id"), "safecast", "radiation_sensor_live",
            f"Safecast radiation {v} {m.get('unit','cpm')}", m.get("latitude"), m.get("longitude"),
            6.0 if v > 200 else 2.5, country="",
            props={"value": v, "unit": m.get("unit"), "captured_at": m.get("captured_at"),
                   "source_name": "Safecast"}))
    return [e for e in out if e]

def wikipedia():
    q = urllib.parse.urlencode({"action":"query","list":"recentchanges","rcprop":"title|timestamp",
        "rclimit":500,"rcnamespace":0,"format":"json"})
    d = fetch(f"https://en.wikipedia.org/w/api.php?{q}")
    counts = {}
    for rc in d["query"]["recentchanges"]:
        counts[rc["title"]] = counts.get(rc["title"], 0) + 1
    top = [t for t, c in sorted(counts.items(), key=lambda x: -x[1]) if c >= 3]
    if not top: return []
    out = []
    for start in range(0,len(top),50):
        q2 = urllib.parse.urlencode({"action":"query","prop":"coordinates","titles":"|".join(top[start:start+50]),
        "format":"json","colimit":"max"})
        d2 = fetch(f"https://en.wikipedia.org/w/api.php?{q2}")
        for page in d2["query"]["pages"].values():
            co = (page.get("coordinates") or [{}])[0]
            out.append(ev(page.get("title"), "wikipedia_edits", "wikipedia_spike",
                f"Wikipedia edit spike: {page.get('title')} ({counts.get(page.get('title'))} edits in latest 500)",
                co.get("lat"), co.get("lon"), 4.0, country="",
                props={"edits": counts.get(page.get("title")),
                       "url": "https://en.wikipedia.org/wiki/" + urllib.parse.quote(page.get("title","")),
                       "source_name": "Wikipedia recent changes"}))
    return [e for e in out if e]

def edgar():
    # latest 8-Ks; geo = SEC HQ Washington DC (filings have no reliable geo)
    b = fetch("https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&count=40&output=atom",
              30, raw=True)
    root = ET.fromstring(b); ns = {"a": "http://www.w3.org/2005/Atom"}
    out = []
    for i, e in enumerate(root.findall("a:entry", ns)):
        title = e.findtext("a:title", "", ns)
        link = e.find("a:link", ns)
        out.append(ev(f"8k-{i}-{title}", "sec_edgar", "sec_filing",
            f"SEC 8-K: {title}", 38.90 + (i % 8)*0.004, -77.03 + (i//8)*0.004, 3.0,
            props={"url": link.get("href") if link is not None else None,
                   "updated": e.findtext("a:updated", "", ns),
                   "note": "plotted at SEC HQ; filing itself is not geo-located",
                   "source_name": "SEC EDGAR"}))
    return [e for e in out if e]

def tides():
    stations = [("8771450","Galveston Pier 21 TX"),("9414290","San Francisco CA"),
                ("8518750","The Battery NY"),("8729108","Panama City FL"),
                ("9447130","Seattle WA"),("8658120","Wilmington NC"),
                ("8761724","Grand Isle LA"),("9455920","Anchorage AK")]
    out = []
    for sid, name in stations:
        try:
            d = fetch(f"https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?date=latest"
                      f"&station={sid}&product=water_level&datum=MLLW&units=english&time_zone=gmt&format=json", 20)
            md, data = d.get("metadata", {}), (d.get("data") or [{}])[0]
            out.append(ev(sid, "noaa_tides", "tide_gauge",
                f"NOAA tide {name}: water level {data.get('v')} ft MLLW",
                md.get("lat"), md.get("lon"), 2.0,
                props={"value_ft": data.get("v"), "time": data.get("t"),
                       "source_name": "NOAA CO-OPS"}))
        except Exception: pass
    return [e for e in out if e]

STREAMS = {"tdot": tdot, "nws_tn": nws_tn, "usgs_gauges": usgs_gauges,
           "usgs_quakes": usgs_quakes, "faa_tfr": faa_tfr, "swpc": swpc,
           "amtrak": amtrak, "wego": wego, "safecast": safecast,
           "wikipedia": wikipedia, "edgar": edgar, "tides": tides}

def main():
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    def run(item):
        name, fn = item
        try:
            events = fn()
            if events is not None: cache[name] = {"ts": NOW, "events": events}
            return name, len(events), None
        except Exception as e:
            return name, 0, str(e)[:160]
    with ThreadPoolExecutor(max_workers=6) as ex:
        results = list(ex.map(run, STREAMS.items()))
    CACHE.write_text(json.dumps(cache))
    events, counts = [], {}
    for name, n, err in results:
        last=cache.get(name,{})
        age=NOW-last.get("ts",0)
        kept = last.get("events", []) if not err or (age<3600 and name not in ("tdot","nws_tn","faa_tfr")) else []
        if err: kept=[dict(x,props={**x.get("props",{}),"cached_at":last.get("ts"),"cached_reason":"Feed unavailable"}) for x in kept]
        counts[name] = {"fresh": n, "kept": len(kept), "error": err, "last_success":last.get("ts")}
        events.extend(kept)
        print(name, "fresh", n, "kept", len(kept), err or "")
    OUT.write_text(json.dumps({"generated": NOW, "counts": counts, "events": events},
                              separators=(",", ":")))
    print("total events", len(events), "bytes", OUT.stat().st_size)

if __name__ == "__main__":
    main()
