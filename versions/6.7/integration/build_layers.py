#!/usr/bin/env python3
"""Omniscope extra-layer snapshots -> pages/data/*.json. Fail-soft: keep cache."""
import calendar
import gzip, io, json, math, os, sys, time, urllib.request, zipfile
from pathlib import Path
sys.path.insert(0, str(Path.home()/'workspace/.pylibs'))

OUT = Path.home() / "workspace/argus/pages/data"
CACHE = Path.home() / "workspace/argus/snapshot-cache"
OUT.mkdir(parents=True, exist_ok=True); CACHE.mkdir(parents=True, exist_ok=True)
UA = {"User-Agent": "Omniscope/6.7 (argus-redesigned.pages.dev)"}

def get(url, timeout=90, data=None, headers=None):
    try:
        req = urllib.request.Request(url, data=data, headers={**UA, **(headers or {})})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read()
    except Exception:
        if data is not None: raise
        import subprocess
        return subprocess.run(["curl", "-sL", "--max-time", str(timeout), "-A", UA["User-Agent"], url],
                              capture_output=True, check=True).stdout

def save(name, events, count=None, extra=None):
    doc = {"generated": int(time.time()), "count": count if count is not None else len(events),
           "events": events, **(extra or {})}
    (OUT / f"{name}.json").write_text(json.dumps(doc))
    print(name, doc["count"], "events", len(events))

def run(name, fn):
    import shutil
    target=OUT/(("power-outages" if name=="power" else name)+".json")
    old=CACHE/("prior-"+target.name)
    if name in ("gauges","conflict","frontline") and old.exists():
        shutil.copy2(old,target)
    try:
        fn()
        if target.exists():
            tmp=old.with_suffix(".part")
            shutil.copy2(target,tmp)
            tmp.replace(old)
    except Exception as e:
        target.unlink(missing_ok=True)
        ttl=7*86400 if name in ("gauges","conflict","frontline","flock") else 3600
        if old.exists() and time.time()-old.stat().st_mtime<ttl:
            doc=json.loads(old.read_bytes())
            doc["cached"]=True
            doc["retrieval_error"]=type(e).__name__
            target.write_text(json.dumps(doc))
        print(name, "FAILED",type(e).__name__,"cached" if target.exists() else "unavailable")

# 2. Power outages: MassOutage + Census gazetteer centroids
def power():
    gaz = CACHE / "gaz_counties.json"
    if not gaz.exists():
        z = zipfile.ZipFile(io.BytesIO(get(
            "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_counties_national.zip")))
        txt = z.read(z.namelist()[0]).decode("utf-8", "replace").splitlines()
        hdr = [h.strip() for h in txt[0].split("\t")]
        m = {}
        for line in txt[1:]:
            p = line.split("\t")
            if len(p) < len(hdr): continue
            r = dict(zip(hdr, [x.strip() for x in p]))
            m[r["GEOID"]] = [r["NAME"], float(r["INTPTLAT"]), float(r["INTPTLONG"])]
        gaz.write_text(json.dumps(m))
    counties = json.loads(gaz.read_text())
    d = json.loads(get("https://massoutage.com/api/v1/live/map"))["data"]
    ev, total = [], 0
    for fips, v in d["counties"].items():
        out = v[0]
        total += out
        if out <= 0 or fips not in counties: continue
        name, lat, lon = counties[fips]
        ev.append({"id": f"massoutage-{fips}", "title": f"{name} — {out:,} customers out",
                   "category": "power_outage", "source": "MassOutage (massoutage.com)",
                   "lat": lat, "lon": lon,
                   "severity": min(10, 3 + math.log10(out + 1) * 2),
                   "props": {"customers_out": out, "pct_out": v[1],
                             "customers_tracked": v[6] if len(v) > 6 else None,
                             "credit": "Data: MassOutage.com"}})
    save("power-outages", ev, count=total, extra={"source": "MassOutage"})

# 8. USGS gauges nationwide (gage height, active) — all sites, lite
def gauges():
    f = OUT / "gauges.json"
    if f.exists() and time.time() - f.stat().st_mtime < 86400:
        print("gauges cached"); return
    from concurrent.futures import ThreadPoolExecutor
    states = "al ak az ar ca co ct de fl ga hi id il in ia ks ky la me md ma mi mn ms mo mt ne nv nh nj nm ny nc nd oh ok or pa ri sc sd tn tx ut vt va wa wv wi wy dc pr".split()
    def fetch_state(st):
        try:
            txt = get("https://waterservices.usgs.gov/nwis/site/?format=rdb"
                      f"&stateCd={st}&parameterCd=00065&siteStatus=active", timeout=90).decode()
        except Exception as e:
            raise RuntimeError("Missing state "+st) from e
        lines = [l for l in txt.splitlines() if l and not l.startswith("#")]
        if len(lines) < 3: raise ValueError("Invalid gauge state "+st)
        hdr = lines[0].split("\t"); out = []
        for line in lines[2:]:
            r = dict(zip(hdr, line.split("\t")))
            try:
                out.append({"id": f"usgs-{r['site_no']}",
                            "title": r["station_nm"].title(),
                            "category": "river_gauge", "source": "USGS",
                            "lat": float(r["dec_lat_va"]), "lon": float(r["dec_long_va"]),
                            "props": {"site": r["site_no"], "state": st.upper()}})
            except (KeyError, ValueError):
                continue
        return out
    ev, seen = [], set()
    with ThreadPoolExecutor(8) as ex:
        for part in ex.map(fetch_state, states):
            for e in part:
                if e["id"] not in seen:
                    seen.add(e["id"]); ev.append(e)
    if len(ev) < 1000: raise RuntimeError(f"only {len(ev)} gauges")
    save("gauges", ev)

# 9. NIFC/WFIGS perimeters
def perimeters():
    url = ("https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/"
           "WFIGS_Interagency_Perimeters_Current/FeatureServer/0/query"
           "?where=1%3D1&outFields=poly_IncidentName,poly_GISAcres,attr_IncidentTypeCategory"
           "&returnGeometry=true&outSR=4326&f=geojson")
    from pagination import arc_all
    d=arc_all(lambda u: json.loads(get(u,timeout=180)),url)
    ev = []
    for f in d.get("features", []):
        g = f.get("geometry") or {}
        polys = [g["coordinates"]] if g.get("type") == "Polygon" else \
                g.get("coordinates", []) if g.get("type") == "MultiPolygon" else []
        rings = [ring for p in polys for ring in p if ring]
        pts = [pt for r in rings for pt in r]
        if not pts: continue
        p = f["properties"]
        ev.append({"id": f"wfigs-{len(ev)}",
                   "title": f"{p.get('poly_IncidentName') or 'Wildfire'} perimeter"
                            f" ({round(p.get('poly_GISAcres') or 0):,} acres)",
                   "category": "fire_perimeter", "source": "NIFC/WFIGS",
                   "lat": sum(x[1] for x in pts) / len(pts),
                   "lon": sum(x[0] for x in pts) / len(pts),
                   "geom": rings, "severity": 6,
                   "props": {"acres": p.get("poly_GISAcres"),"incident_type":p.get("attr_IncidentTypeCategory")}})
    save("perimeters", ev)

# 10. GPS jamming (gpsjam.org)
def gpsjam():
    import h3
    raw_man = get("https://gpsjam.org/data/manifest.csv")
    man = (gzip.decompress(raw_man) if raw_man[:2] == b"\x1f\x8b" else raw_man).decode()
    date = [l for l in man.splitlines()[1:] if l.strip()][-1].split(",")[0].strip()
    latest = f"merged/{date}-h3_4.csv"
    rb = get(f"https://gpsjam.org/data/{latest}")
    raw = (gzip.decompress(rb) if rb[:2] == b"\x1f\x8b" else rb).decode()
    ev = []
    for line in raw.splitlines()[1:]:
        p = line.split(",")
        if len(p) < 3: continue
        try:
            good, bad = float(p[1]), float(p[2])
        except ValueError: continue
        if good + bad < 5: continue
        pct = 100 * bad / (good + bad)
        if pct < 2: continue
        lat, lon = h3.cell_to_latlng(p[0].strip())
        ev.append({"id": f"gpsjam-{p[0]}", "title": f"GPS interference {pct:.0f}%",
                   "category": "gps_jamming", "source": "gpsjam.org",
                   "lat": lat, "lon": lon, "severity": min(10, 3 + pct / 10),
                   "props": {"pct_affected": pct, "date": date}})
    save("gpsjam", ev)

# 5. Flock ALPR (OSM Overpass) — cached weekly
def flock():
    cache = CACHE / "flock.json"
    if cache.exists() and time.time() - cache.stat().st_mtime < 7 * 86400:
        (OUT / "flock.json").write_text(cache.read_text()); print("flock cached"); return
    q = ('[out:json][timeout:180];node["manufacturer"="Flock Safety"];out body;')
    d = json.loads(get("https://overpass-api.de/api/interpreter",
                       data=("data=" + urllib.request.quote(q)).encode(), timeout=240))
    pts = [[round(e["lat"], 5), round(e["lon"], 5)]
           for e in d.get("elements", []) if "lat" in e]
    doc = {"generated": int(time.time()), "count": len(pts), "points": pts}
    cache.write_text(json.dumps(doc))
    (OUT / "flock.json").write_text(json.dumps(doc, separators=(",", ":")))
    print("flock", len(pts))

# 6. Lightning: GOES GLM (NOAA AWS open data, netCDF4 in ~/.pylibs)
def lightning():
    import datetime, re
    from netCDF4 import Dataset
    ev = []
    for sat in ("noaa-goes19", "noaa-goes18"):
        now = datetime.datetime.now(datetime.timezone.utc)
        keys = []
        for back in range(0, 3):
            t = now - datetime.timedelta(hours=back)
            prefix = f"GLM-L2-LCFA/{t:%Y/%j/%H}/"
            xml = get(f"https://{sat}.s3.amazonaws.com/?list-type=2&prefix={prefix}").decode()
            keys += re.findall(r"<Key>([^<]+\.nc)</Key>", xml)
            if len(keys)>=45: break
        if not keys: continue
        # All 45 most recent granules per satellite (nominal 15 minutes)
        from concurrent.futures import ThreadPoolExecutor
        selected=sorted(set(keys))[-45:]
        with ThreadPoolExecutor(5) as pool:
            downloads=list(pool.map(lambda k:get(f"https://{sat}.s3.amazonaws.com/{k}", timeout=60),selected))
        for key,raw in zip(selected,downloads):
            ds = Dataset("inmem", memory=raw)
            try:
                lats, lons = ds.variables["flash_lat"][:], ds.variables["flash_lon"][:]
                for i in range(len(lats)):
                    ev.append({"id": f"glm-{sat}-{key[-40:-3]}-{i}",
                               "title": "Lightning flash (GOES GLM)",
                               "category": "lightning", "source": f"NOAA {sat} GLM",
                               "lat": float(lats[i]), "lon": float(lons[i]),
                               "severity": 4, "props": {}})
            finally:
                ds.close()
    if not ev: raise RuntimeError("no GLM flashes parsed")
    save("lightning", ev)


# --- War-map feeds (Tony 2026-12-27) ---
def frontline():
    f = OUT / "frontline.json"
    if f.exists() and time.time() - f.stat().st_mtime < 86400:
        print("frontline cached"); return
    import datetime
    for back in range(0, 6):
        d = datetime.date.today() - datetime.timedelta(days=back)
        for fmt in ("%Y%m%d", "%Y-%m-%d"):
            url = ("https://raw.githubusercontent.com/cyterat/deepstate-map-data/main/data/"
                   f"deepstatemap_data_{d.strftime(fmt)}.geojson")
            try:
                doc = json.loads(get(url, timeout=120))
            except Exception:
                continue
            feats = doc.get("features", [doc]) if isinstance(doc, dict) else []
            ev = []
            for ft in feats:
                g = ft.get("geometry") or {}
                polys = [g["coordinates"]] if g.get("type") == "Polygon" else \
                        g.get("coordinates", []) if g.get("type") == "MultiPolygon" else []
                rings = []
                for p in polys:
                    if p:
                        rings.extend(p)
                pts = [pt for r in rings for pt in r]
                if not pts: continue
                ev.append({"id": f"deepstate-{d}-{len(ev)}", "title": f"Russian-occupied Ukraine (DeepStateMap {d})",
                           "category": "frontline", "source": "DeepStateMap via cyterat/deepstate-map-data",
                           "lat": sum(x[1] for x in pts)/len(pts), "lon": sum(x[0] for x in pts)/len(pts),
                           "geom": rings, "severity": 8,
                           "props": {"date": str(d), "credit": "Front line: DeepStateMap (deepstatemap.live)"}})
            if ev:
                save("frontline", ev, extra={"date": str(d)}); return
    raise RuntimeError("no DeepState snapshot found")

def conflict():
    f = OUT / "conflict.json"
    if f.exists() and time.time() - f.stat().st_mtime < 7*86400:
        print("conflict cached"); return
    import csv, datetime, re
    page = get("https://ucdp.uu.se/downloads/").decode("utf-8", "replace")
    files = sorted(set(re.findall(r"candidateged/(GEDEvent_v26_0_\d+\.csv)", page)))
    if not files: raise RuntimeError("no UCDP candidate file listed")
    name = files[-1]
    txt = get(f"https://ucdp.uu.se/downloads/candidateged/{name}", timeout=180).decode("utf-8", "replace")
    keep = {"Ukraine","Russia","Iran","Israel","Lebanon","Syria","Yemen","Iraq","Palestine"}
    ev = []
    for r in csv.DictReader(io.StringIO(txt)):
        
        try:
            lat, lon = float(r["latitude"]), float(r["longitude"])
            deaths = int(float(r.get("best") or 0))
        except (KeyError, ValueError): continue
        ts = 0
        try: ts = int(datetime.datetime.fromisoformat((r.get("date_start") or "")[:10]).replace(tzinfo=datetime.timezone.utc).timestamp())
        except ValueError: pass
        ev.append({"id": f"ucdp-{r.get('id')}", "title": f"{r.get('side_a','?')} vs {r.get('side_b','?')} — {r.get('where_description','')} ({r.get('country')})",
                   "category": "conflict_event", "source": "UCDP Candidate (CC BY 4.0)",
                   "lat": lat, "lon": lon, "ts": ts,
                   "severity": min(10, 4 + deaths/10),
                   "props": {"date": (r.get("date_start") or "")[:10], "deaths_best": deaths,
                             "country": r.get("country"), "credit": "Uppsala Conflict Data Program (UCDP), CC BY 4.0"}})
    ev.sort(key=lambda e: -e["ts"])
    save("conflict", ev, extra={"file": name})

def firms():
    import csv
    ev, seen = [], set()
    for region in ("Europe", "Asia", "MiddleEast", "Russia_Asia"):
        try:
            txt = get(f"https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-21-viirs-c2/csv/J1_VIIRS_C2_{region}_24h.csv", timeout=180).decode()
        except Exception as e:
            print("firms", region, "skip", repr(e)[:80]); continue
        for r in csv.DictReader(io.StringIO(txt)):
            try: lat, lon, frp = float(r["latitude"]), float(r["longitude"]), float(r.get("frp") or 0)
            except ValueError: continue
            in_ua = 44 <= lat <= 52.5 and 22 <= lon <= 40.5
            in_me = 12 <= lat <= 42 and 34 <= lon <= 63.5
            if not (in_ua or in_me): continue
            key = (round(lat,3), round(lon,3))
            if key in seen: continue
            seen.add(key)
            try:
                acquired=calendar.timegm(time.strptime(r["acq_date"]+" "+r["acq_time"].zfill(4),"%Y-%m-%d %H%M"))
            except (ValueError,KeyError,AttributeError):
                acquired=None
            ev.append({"ts":acquired,"id": f"firms-{lat}-{lon}", "title": f"Thermal detection FRP {frp:.0f} MW ({'Ukraine area' if in_ua else 'Middle East'})",
                       "category": "thermal", "source": "NASA FIRMS VIIRS (NOAA-21)",
                       "lat": lat, "lon": lon, "severity": min(10, 3 + frp/20),
                       "props": {"frp_mw": frp, "acq_date": r.get("acq_date"), "confidence": r.get("confidence"),
                                 "satellite": r.get("satellite"), "daynight": r.get("daynight"), "instrument": r.get("instrument"),
                                 "credit": "NASA FIRMS"}})
    if not ev: raise RuntimeError("no FIRMS detections in boxes")
    save("firms", ev)

def milair():
    d = json.loads(get("https://api.adsb.lol/v2/mil", timeout=90))
    ev = []
    for a in d.get("ac", []):
        if "lat" not in a: continue
        cs = (a.get("flight") or "").strip() or a.get("hex")
        ev.append({"id": f"mil-{a.get('hex')}", "title": f"{cs} {a.get('t') or ''} ({a.get('r') or ''})".strip(),
                   "category": "aircraft_mil", "source": "adsb.lol (ODbL)",
                   "lat": a["lat"], "lon": a["lon"], "severity": 5,
                   "props": {"callsign": cs, "type": a.get("t"), "reg": a.get("r"),
                             "alt_ft": a.get("alt_baro"), "gs_kt": a.get("gs"),
                             "credit": "adsb.lol"}})
    if len(ev) < 10: raise RuntimeError(f"only {len(ev)} mil aircraft")
    save("milair", ev)

def gdelt():
    import csv, zipfile as zf
    import datetime, re
    last = get("http://data.gdeltproject.org/gdeltv2/lastupdate.txt").decode().splitlines()[0].split()[-1]
    stamp = re.search(r"(\d{14})", last).group(1)
    t0 = datetime.datetime.strptime(stamp, "%Y%m%d%H%M%S")
    txt = ""
    for back in range(0, 32, 1):  # last ~8h of 15-min files
        t = t0 - datetime.timedelta(minutes=15 * back)
        url = f"http://data.gdeltproject.org/gdeltv2/{t:%Y%m%d%H%M%S}.export.CSV.zip"
        try:
            z = zf.ZipFile(io.BytesIO(get(url, timeout=60)))
            txt += z.read(z.namelist()[0]).decode("utf-8", "replace") + "\n"
        except Exception as e:
            print("gdelt skip", url, repr(e)[:60])
    ev, seen = [], set()
    # GDELT 2.0 export cols: 0 id,1 date,26 eventcode,29 quadclass,30 goldstein,
    # 52 actiongeo_country,56 lat,57 lon,60 sourceurl
    for line in txt.splitlines():
        p = line.split("\t")
        if len(p) < 61: continue
        
        if p[29] not in ("3", "4"): continue
        try: lat, lon = float(p[56]), float(p[57])
        except ValueError: continue
        key = p[0]
        if key in seen: continue
        seen.add(key)
        ev.append({"id": f"gdelt-{p[0]}", "title": f"GDELT event {p[26]} — {p[52]}",
                   "category": "gdelt_report", "source": "GDELT 2.0",
                   "lat": lat, "lon": lon, "severity": 5,
                   "props": {"event_code": p[26], "root":p[28], "actor_country":p[7], "second_country":p[17], "actor_types":p[12:15]+p[22:25], "goldstein": p[30], "url": p[60],
                             "credit": "GDELT Project"}})
    save("gdelt", ev)

if __name__ == "__main__":
    which = sys.argv[1:] or ["power", "gauges", "perimeters", "gpsjam", "flock", "lightning", "frontline", "conflict", "firms", "milair", "gdelt"]
    for n in which:
        run(n, globals()[n])
