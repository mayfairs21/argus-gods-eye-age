#!/usr/bin/env python3
"""Fetch PUBLIC government/agency traffic-camera catalogs (keyless, no signup)
and write all_open_cameras.json. Public agency feeds only — no
Shodan/Insecam/private IP cams. Fail-soft per source with on-disk cache.
Expanded 2026-12-27 (Tony): US state DOTs + Canada + intl agencies."""
import gzip, json, pathlib, re, sys, time, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from collections import Counter
from camera_coverage import river_cameras, smokies, suffix, clean_cameras
from concurrent.futures import ThreadPoolExecutor

OUT = pathlib.Path.home() / ".local/share/osint_tester/cache/all_open_cameras.json"
CACHE = pathlib.Path.home() / ".local/share/osint_tester/cache/cameras"
UA = {"User-Agent": "Mozilla/5.0 (ARGUS public camera catalog)", "Accept": "*/*"}

def get_bytes(url, headers=None):
    import http.client
    h = dict(UA); h.update(headers or {})
    for attempt in range(2):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=22) as r:
                try:
                    b = r.read()
                except http.client.IncompleteRead as e:
                    raise
                if r.headers.get("Content-Encoding") == "gzip" or b[:2] == b"\x1f\x8b":
                    b = gzip.decompress(b)
                return b
        except Exception:
            if attempt == 1:
                raise
            time.sleep(2)

def get_json(url, headers=None):
    return json.loads(get_bytes(url, headers))

def cam(cid, name, city, state, country, lat, lon, url, operator, source_id):
    city = (str(city).strip() if city else "") or state
    return {"id": str(cid), "name": str(name or cid).strip(), "city": city,
            "state": state, "place": f"{city}, {state}" if city != state else state,
            "country": country, "lat": float(lat), "lon": float(lon),
            "stream_url": url, "live_image_url": url, "operator": operator,
            "source_id": source_id}

# ---------- existing four ----------
def caltrans():
    out = []
    for d in range(1, 13):
        try:
            data = get_json(f"https://cwwp2.dot.ca.gov/data/d{d}/cctv/cctvStatusD{d:02d}.json")
        except Exception as e:
            print(f"caltrans d{d}: {e}", file=sys.stderr); continue
        for item in data.get("data", []):
            c = item.get("cctv", {})
            loc, img = c.get("location", {}), c.get("imageData", {}).get("static", {})
            url = img.get("currentImageURL") or ""
            if c.get("inService") != "true" or not url:
                continue
            try:
                out.append(cam(f"caltrans-d{d}-{c.get('index')}",
                               loc.get("locationName") or f"Caltrans D{d} CCTV",
                               loc.get("nearbyPlace") or "California", "CA", "US",
                               loc["latitude"], loc["longitude"], url,
                               "Caltrans (California DOT)", "CALTRANS"))
            except (KeyError, ValueError):
                continue
    return out

def nycdot():
    out = []
    for c in get_json("https://webcams.nyctmc.org/api/cameras/"):
        if str(c.get("isOnline")).lower() != "true" or not c.get("imageUrl"):
            continue
        out.append(cam(f"nycdot-{c['id']}", c.get("name") or "NYC DOT Camera",
                       c.get("area") or "New York City", "NY", "US",
                       c["latitude"], c["longitude"], c["imageUrl"],
                       "NYC DOT Traffic Management Center", "NYCDOT"))
    return out

def tfl():
    out = []
    for p in get_json("https://api.tfl.gov.uk/Place/Type/JamCam"):
        props = {a["key"]: a["value"] for a in p.get("additionalProperties", [])}
        if props.get("available") != "true" or not props.get("imageUrl"):
            continue
        out.append(cam(f"tfl-{p['id'].replace('JamCams_', '')}",
                       p.get("commonName") or "TfL JamCam", "London", "UK", "GB",
                       p["lat"], p["lon"], props["imageUrl"],
                       "Transport for London (TfL JamCams)", "TFL_JAMCAMS"))
    return out

def finland():
    import subprocess
    raw = subprocess.run(["curl", "-s", "--compressed", "-H", "Accept-Encoding: gzip",
                          "-H", "Digitraffic-User: argus-globe",
                          "https://tie.digitraffic.fi/api/weathercam/v1/stations"],
                         capture_output=True, timeout=90, check=True).stdout
    data = json.loads(raw)
    out = []
    for f in data.get("features", []):
        props = f.get("properties", {})
        presets = [p["id"] for p in props.get("presets", []) if p.get("inCollection")]
        coords = f.get("geometry", {}).get("coordinates") or []
        if not presets or len(coords) < 2 or props.get("collectionStatus") != "GATHERING":
            continue
        name = (props.get("name") or props.get("id") or "Weathercam").replace("_", " ")
        for j, preset in enumerate(presets):
            tag = "" if not j else "-"+preset
            out.append(cam(f"fin-{props['id']}{tag}", name+" · "+preset, name.split()[-1], "Finland", "FI",
                       coords[1], coords[0],
                       f"https://weathercam.digitraffic.fi/{preset}.jpg",
                       "Fintraffic / Digitraffic · CC BY 4.0", "FINTRAFFIC"))
    return out

# ---------- generic patterns ----------
def arcgis(base, prefix, state, country, operator, source_id, fields):
    """fields: dict name/city/url/id -> property name or list of candidates.
    Optional filter: (prop, [allowed lowercase substrings]) or callable."""
    out, offset, seen_pages = [], 0, set()
    while True:
        q = urllib.parse.urlencode({"where": "1=1", "outFields": "*", "outSR": 4326,
                                    "f": "geojson", "resultRecordCount": 2000,
                                    "resultOffset": offset})
        data = get_json(f"{base}/query?{q}")
        feats = data.get("features", [])
        if "error" in data: raise ValueError("ArcGIS rejected camera query")
        signature = repr((feats[0],feats[-1])) if feats else None
        if feats and signature in seen_pages: raise ValueError("ArcGIS pagination stalled")
        seen_pages.add(signature)
        for f in feats:
            p = f.get("properties", {}) or {}
            coords = (f.get("geometry") or {}).get("coordinates") or []
            if len(coords) < 2:
                continue
            def pick(key):
                v = fields.get(key)
                for k in ([v] if isinstance(v, str) else v or []):
                    if p.get(k):
                        return p[k]
                return None
            url = pick("url")
            if not url or not str(url).startswith("http"):
                continue
            flt = fields.get("filter")
            if flt and not flt(p):
                continue
            url = urllib.parse.quote(str(url), safe=":/?&=#%+@,;~")
            if url.startswith("http://"):
                url = "https://" + url[7:]
            out.append(cam(f"{prefix}-{pick('id') or len(out)}", pick("name") or operator,
                           (pick("city") or (fields.get("city") if fields.get("city") in ("Honolulu","Lexington") else None) or state), state, country,
                           coords[1], coords[0], url, operator, source_id))
        offset += len(feats)
        if not feats or not (data.get("exceededTransferLimit") or (data.get("properties") or {}).get("exceededTransferLimit")):
            break
    return out

def cars(code, prefix, state, country, operator, source_id, host=None):
    host = host or f"{code}tg.carsprogram.org"
    out = []
    for c in get_json(f"https://{host}/cameras_v1/api/cameras"):
        loc = c.get("location") or {}
        views = c.get("views") or []
        if c.get('public') is False or loc.get('latitude') is None: continue
        city = re.sub(r"^(in|near|at)\s+", "", str(loc.get("cityReference") or ""), flags=re.I)
        # Retain the historical first view ID for bookmarks.
        options = [(v["videoPreviewUrl"],v) for v in views if v.get("videoPreviewUrl")]
        options += [(v["url"],v) for v in views if not v.get("videoPreviewUrl") and v.get("type")=="STILL_IMAGE" and v.get("url")]
        for j,(url,v) in enumerate(options):
            name=c.get("name") or operator
            if v.get("name") and v["name"]!=name: name+=" · "+v["name"]
            tag = "" if not j else "-"+suffix(url.strip())
            out.append(cam(f"{prefix}-{c['id']}{tag}", name,city or state,state,country,
                           loc["latitude"], loc["longitude"], url.strip(), operator, source_id))
    return out

def castle(site, prefix, state, country, operator, source_id):
    data = get_json(f"https://{site}/map/mapIcons/Cameras")
    out = []
    for it in data.get("item2", []):
        loc = it.get("location") or []
        if len(loc) < 2 or not it.get("itemId"):
            continue
        out.append(cam(f"{prefix}-{it['itemId']}",
                       it.get("title") or f"{operator} camera {it['itemId']}",
                       state, state, country, loc[0], loc[1],
                       f"https://{site}/map/Cctv/{it['itemId']}", operator, source_id))
    return out

# ---------- custom sources ----------
def virginia():
    out = []
    for f in get_json("https://511.vdot.virginia.gov/services/511/map/array/cameras").get("data", []):
        p = f.get("properties", {})
        coords = (f.get("geometry") or {}).get("coordinates") or []
        url = p.get("image_url") or ""
        if len(coords) < 2 or not url or p.get("active") is False:
            continue
        out.append(cam(f"vdot-{p.get('id') or len(out)}", p.get("description") or "VDOT camera",
                       p.get("jurisdiction") or "Virginia", "VA", "US",
                       coords[1], coords[0], url, "VDOT 511 Virginia", "VDOT"))
    return out

def michigan():
    out = []
    for c in get_json("https://mdotjboss.state.mi.us/MiDrive/camera/list"):
        m = re.search(r"lat=([\-\d.]+)&lon=([\-\d.]+).*?&id=(\d+)", c.get("county", ""))
        img = re.search(r'src="([^"]+)"', c.get("image", ""))
        if not m or not img:
            continue
        county = re.sub(r"<[^>]+>", "", c.get("county", "")).strip()
        out.append(cam(f"mdot-{m.group(3)}",
                       f"{c.get('route','')} {c.get('location','')}".strip() or "MDOT camera",
                       county or "Michigan", "MI", "US",
                       m.group(1), m.group(2), img.group(1), "MDOT MiDrive", "MDOT"))
    return out

def arkansas():
    out = []
    data = get_json("https://layers.idrivearkansas.com/cameras.geojson")
    for f in data.get("features", []):
        p = f.get("properties", {})
        coords = (f.get("geometry") or {}).get("coordinates") or []
        if len(coords) < 2 or not p.get("id"):
            continue
        out.append(cam(f"ardot-{p['id']}", p.get("name") or "ARDOT camera",
                       "Arkansas", "AR", "US", coords[1], coords[0],
                       f"https://actis.idrivearkansas.com/index.php/api/cameras/image?camera={p['id']}",
                       "ARDOT iDrive Arkansas", "ARDOT"))
    return out

def austin():
    out = []
    records=[]
    visited=set()
    while True:
        batch=get_json("https://data.austintexas.gov/resource/b4k4-adkb.json?$limit=5000&$order=:id&$offset="+str(len(records)))
        if not isinstance(batch,list):raise ValueError("Austin response")
        if not batch:break
        signature=repr(batch[0])
        if signature in visited:raise ValueError("Austin page repeated")
        visited.add(signature)
        records.extend(batch)
        if len(batch)<5000:break
    for c in records:
        coords = (c.get("location") or {}).get("coordinates") or []
        if len(coords) < 2 or not c.get("screenshot_address"):
            continue
        if c.get("camera_status") and c["camera_status"] != "TURNED_ON":
            continue
        out.append(cam(f"austin-{c.get('camera_id')}", (c.get("location_name") or "Austin camera").strip(),
                       "Austin", "TX", "US", coords[1], coords[0],
                       c["screenshot_address"], "City of Austin ATD", "AUSTIN"))
    return out

def houston():
    txt = get_bytes("https://traffic.houstontranstar.org/data/layers/cctvSnapshots_out.js").decode("utf-8", "replace")
    out = []
    for m in re.finditer(r"new CctvCamera\('([^']*)','[^']*','[^']*','([^']*)','([\-\d.]+)','([\-\d.]+)','[^']*','([^']+)'", txt):
        name, loc, lat, lon, path = m.groups()
        out.append(cam(f"transtar-{path}", f"{name} {loc}".strip(), "Houston", "TX", "US",
                       lat, lon, f"https://www.houstontranstar.org/snapshots/cctv/{path}",
                       "Houston TranStar", "TRANSTAR"))
    return out

def queensland():
    out = []
    for kind in ("webcameras", "floodcameras"):
        try:
            data = get_json(f"https://data.qldtraffic.qld.gov.au/{kind}.geojson")
        except Exception:
            continue
        for f in data.get("features", []):
            p = f.get("properties", {})
            coords = (f.get("geometry") or {}).get("coordinates") or []
            if len(coords) < 2 or not p.get("image_url"):
                continue
            out.append(cam(f"qld-{kind[:3]}-{p.get('id') or len(out)}",
                           p.get("description") or "QLD camera",
                           p.get("locality") or "Queensland", "QLD, Australia", "AU",
                           coords[1], coords[0], p["image_url"],
                           "QLDTraffic (Queensland Govt)", "QLDTRAFFIC"))
    return out

def drivebc():
    out = []
    for c in get_json("https://www.drivebc.ca/api/webcams/"):
        coords = (c.get("location") or {}).get("coordinates") or []
        img = (c.get("links") or {}).get("imageDisplay") or ""
        if len(coords) < 2 or not img or c.get("is_on") is False:
            continue
        url = img if img.startswith("http") else "https://www.drivebc.ca" + img.split("?")[0]
        out.append(cam(f"drivebc-{c['id']}", c.get("name") or "DriveBC camera",
                       c.get("region_name") or "British Columbia", "BC, Canada", "CA",
                       coords[1], coords[0], url, "DriveBC (BC Govt)", "DRIVEBC"))
    return out

def nzta():
    out = []
    data = get_json("https://www.journeys.nzta.govt.nz/assets/map-data-cache/cameras.json")
    for f in data.get("features", []):
        p = f.get("properties", {})
        if str(p.get("Offline")) not in ("0", "False", "false", "None") and p.get("Offline"):
            continue
        lat, lon = p.get("Latitude"), p.get("Longitude")
        coords = (f.get("geometry") or {}).get("coordinates") or []
        if lat is None and len(coords) >= 2:
            lon, lat = coords[0], coords[1]
            if abs(lat) > 90:
                lat, lon = coords[0], coords[1]
        if lat is None or not p.get("ImageUrl"):
            continue
        out.append(cam(f"nzta-{len(out)}", p.get("Name") or "NZTA camera",
                       "New Zealand", "New Zealand", "NZ", lat, lon,
                       p["ImageUrl"], "Waka Kotahi NZTA", "NZTA"))
    return out

def hongkong():
    root = ET.fromstring(get_bytes(
        "https://static.data.gov.hk/td/traffic-snapshot-images/code/Traffic_Camera_Locations_En.xml"))
    out = []
    for img in root.iter("image"):
        g = lambda t: (img.findtext(t) or "").strip()
        if not g("url") or not g("latitude"):
            continue
        out.append(cam(f"hktd-{g('key')}", g("description") or "HK camera",
                       g("district") or "Hong Kong", "Hong Kong", "HK",
                       g("latitude"), g("longitude"), g("url"),
                       "Hong Kong Transport Department", "HKTD"))
    return out

def singapore():
    out = []
    data = get_json("https://api.data.gov.sg/v1/transport/traffic-images")
    for item in data.get("items", []):
        for c in item.get("cameras", []):
            loc = c.get("location") or {}
            if loc.get("latitude") is None or not c.get("image"):
                continue
            out.append(cam(f"sglta-{c.get('camera_id')}", f"Singapore expressway camera {c.get('camera_id')}",
                           "Singapore", "Singapore", "SG",
                           loc["latitude"], loc["longitude"], c["image"],
                           "Singapore LTA (data.gov.sg)", "SG_LTA"))
    return out

def iceland():
    q = urllib.parse.quote("{ Cameras { results { id name roadNr coordinates { lat lon } images { url description } } } }")
    data = get_json(f"https://umferdin.is/api/graphql?query={q}",
                    {"apollo-require-preflight": "true"})
    out = []
    for c in (((data.get("data") or {}).get("Cameras") or {}).get("results") or []):
        coords = c.get("coordinates") or {}
        imgs = c.get("images") or []
        if coords.get("lat") is None or not imgs or not imgs[0].get("url"):
            continue
        for j, image in enumerate(imgs):
            if not image.get("url"): continue
            tag = "" if not j else "-"+suffix(image["url"])
            out.append(cam(f"iceland-{c.get('id')}{tag}", image.get("description") or c.get("name") or "Iceland camera",
                       c.get("name") or "Iceland", "Iceland", "IS",
                       coords["lat"], coords["lon"], image["url"],
                       "Vegagerðin (Icelandic Road Admin)", "VEGAGERDIN"))
    return out

def norway():
    data = get_json("https://road-weather-and-view.atlas.vegvesen.no/weather-information/measurement-sites",
                    {"X-System-ID": "vvtraf"})
    out = []
    for f in data.get("features", []):
        p = f.get("properties", {})
        coords = (f.get("geometry") or {}).get("coordinates") or []
        cams = [c for c in p.get("cameras", []) if c.get("stillImageUrl")]
        if len(coords) < 2 or not cams:
            continue
        county = ((p.get("location") or {}).get("county") or {}).get("name") if isinstance((p.get("location") or {}).get("county"), dict) else None
        for j, view in enumerate(cams):
            if view.get("status","OK")!="OK": continue
            tag = "" if not j else "-"+suffix(view["stillImageUrl"])
            out.append(cam(f"norway-{p.get('id')}{tag}", (p.get("name") or "Norway camera")+" · "+str(view.get("orientationDescription") or j+1),
                       county or p.get("name") or "Norway", "Norway", "NO",
                       coords[1], coords[0], view["stillImageUrl"],
                       "Statens vegvesen (Norway)", "VEGVESEN"))
    return out

def toronto():
    out = []
    data = get_json("https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/a3309088-5fd4-4d34-8297-77c8301840ac/resource/4a568300-c7f8-496d-b150-dff6f5dc6d4f/download/traffic-camera-list-4326.geojson")
    for f in data.get("features", []):
        p = f.get("properties", {})
        coords = (f.get("geometry") or {}).get("coordinates") or []
        if coords and isinstance(coords[0], list):
            coords = coords[0]
        if len(coords) < 2 or not p.get("IMAGEURL"):
            continue
        name = " / ".join(x for x in [p.get("MAINROAD"), p.get("CROSSROAD")] if x)
        out.append(cam(f"toronto-{len(out)}", name or "Toronto camera",
                       "Toronto", "ON, Canada", "CA", coords[1], coords[0],
                       p["IMAGEURL"], "City of Toronto", "TORONTO"))
    return out


# ---------- missing-state sources (2026-12-28) ----------
def alabama():
    out = []
    for c in get_json("https://api.algotraffic.com/v4.0/Cameras"):
        if c.get("accessLevel") != "Public":
            continue
        loc = c.get("location") or {}
        url = c.get("snapshotImageUrl") or ""
        if loc.get("latitude") is None or not url:
            continue
        name = " @ ".join(x for x in [loc.get("displayRouteDesignator"),
                                      loc.get("displayCrossStreet")] if x)
        out.append(cam(f"algo-{c['id']}", name or "ALDOT camera",
                       loc.get("city") or "Alabama", "AL", "US",
                       loc["latitude"], loc["longitude"], url,
                       "ALDOT ALGO Traffic", "ALGO"))
    return out

def maryland():
    out = []
    data = get_json("https://chartexp1.sha.maryland.gov/CHARTExportClientService/getCameraMapDataJSON.do")
    for c in data.get("data", []):
        if c.get("opStatus") == "COMM_FAILURE" or c.get("lat") is None or not c.get("id"):
            continue
        cats = c.get("cameraCategories") or []
        out.append(cam(f"chart-{c['id']}", c.get("description") or "MDOT CHART camera",
                       cats[0] if cats else "Maryland", "MD", "US",
                       c["lat"], c["lon"],
                       f"https://chart.maryland.gov/wwwroot/thumbnails/{c['id']}.jpg",
                       "MDOT SHA CHART", "MDCHART"))
    return out

def mississippi():
    import concurrent.futures, subprocess
    raw = subprocess.run(["curl", "-s", "--compressed", "-X", "POST",
                          "-H", "Content-Type: application/json", "-d", "{}",
                          "https://www.mdottraffic.com/default.aspx/LoadCameraData"],
                         capture_output=True, timeout=90, check=True).stdout
    sites = json.loads(raw).get("d", [])
    def fetch(site):
        m = re.search(r"camsite_(\d+)", site.get("markerid", ""))
        if not m or site.get("lat") is None:
            return None
        try:
            html = subprocess.run(
                ["curl", "-s", "--compressed", "--max-time", "20",
                 f"https://www.mdottraffic.com/mapbubbles/camerasite.aspx?site={m.group(1)}"],
                capture_output=True, timeout=30).stdout.decode("utf-8", "replace")
        except Exception:
            return None
        img = re.search(r'javaimgsrc\s*=\s*"([^"]+)"', html)
        if not img:
            return None
        url = img.group(1).replace("size=352x240", "size=1280x720")
        return cam(f"msdot-{m.group(1)}", site.get("tooltip") or "MDOT camera",
                   "Mississippi", "MS", "US", site["lat"], site["lon"], url,
                   "Mississippi DOT MDOTtraffic", "MSDOT")
    out = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=32) as ex:
        for got in ex.map(fetch, sites):
            if got:
                out.append(got)
    return out

def iteris_geojson(url, prefix, state, operator, source_id, drop_unavailable=False):
    """Iteris ATIS icons geojson: sites with nested cameras[] stills (MT/SD)."""
    out = []
    for f in get_json(url).get("features", []):
        p = f.get("properties", {})
        coords = (f.get("geometry") or {}).get("coordinates") or []
        if len(coords) < 2:
            continue
        for v in p.get("cameras") or []:
            img = v.get("image") or ""
            if not img or (drop_unavailable and "camera_unavailable" in img):
                continue
            out.append(cam(f"{prefix}-{f.get('id')}-{v.get('id')}",
                           v.get("description") or v.get("name") or p.get("description") or operator,
                           p.get("name") or state, state, "US",
                           coords[1], coords[0], img, operator, source_id))
    return out

def new_mexico():
    txt = get_bytes("https://servicev5.nmroads.com/RealMapWAR/GetCameraInfo?callback=cb").decode("utf-8", "replace")
    data = json.loads(txt[txt.index("(") + 1:txt.rindex(")")])
    out = []
    for c in data if isinstance(data, list) else data.get("cameraInfo", []):
        if c.get("enabled") is False or c.get("lat") is None or not c.get("name"):
            continue
        url = ("https://servicev5.nmroads.com/RealMapWAR/GetCameraImage?ts=0&cameraName="
               + urllib.parse.quote(str(c["name"])))
        out.append(cam(f"nmroads-{c['name']}", c.get("title") or "NMDOT camera",
                       (c.get("grouping") or "New Mexico").replace(" Area", ""), "NM", "US", c["lat"], c["lon"], url,
                       "NMDOT NMRoads", "NMROADS"))
    return out

def north_dakota():
    out = []
    data = get_json("https://travelfiles.dot.nd.gov/geojson/cameras/cameras.json")
    for f in data.get("features", []):
        p = f.get("properties", {})
        coords = (f.get("geometry") or {}).get("coordinates") or []
        if len(coords) < 2:
            continue
        for i, v in enumerate(p.get("Cameras") or []):
            url = v.get("FullPath") or v.get("LinkPath") or ""
            if not url:
                continue
            if url.startswith("/"):
                url = "https://www.dot.nd.gov" + url
            out.append(cam(f"nddot-{p.get('ObjectID')}-{i}",
                           v.get("Description") or "NDDOT camera",
                           p.get("Region") or "North Dakota", "ND", "US",
                           coords[1], coords[0], url, "NDDOT ND Roads", "NDDOT"))
    return out

def south_carolina():
    out = []
    data = get_json("https://sc.cdn.iteris-atis.com/geojson/icons/metadata/icons.cameras.geojson")
    for f in data.get("features", []):
        p = f.get("properties", {})
        coords = (f.get("geometry") or {}).get("coordinates") or []
        url = p.get("image_url") or ""
        if len(coords) < 2 or not url or p.get("active") is False:
            continue
        out.append(cam(f"scdot-{p.get('id') or len(out)}",
                       p.get("description") or p.get("name") or "SCDOT camera",
                       p.get("jurisdiction") or "South Carolina", "SC", "US",
                       coords[1], coords[0], url, "SCDOT 511SC", "SCDOT"))
    return out

def wyoming():
    import base64, struct, subprocess
    raw = subprocess.run(["curl", "-s", "--compressed",
                          "https://map.wyoroad.info/wti511map-data/Msg-FFBK373B.pbf"],
                         capture_output=True, timeout=90, check=True).stdout
    key = b"EkhJp6wsgahsqkiw5nahFOSCwAND1zhZ"
    def dec(v):
        data = base64.b64decode(v)
        return bytes(c ^ key[i % len(key)] for i, c in enumerate(data)).decode("utf-8", "replace")
    def varint(b, i):
        r = s = 0
        while True:
            x = b[i]; i += 1; r |= (x & 0x7F) << s
            if not x & 0x80:
                return r, i
            s += 7
    def fields(b):
        i = 0
        while i < len(b):
            tag, i = varint(b, i)
            fn, wt = tag >> 3, tag & 7
            if wt == 0:
                v, i = varint(b, i)
            elif wt == 2:
                n, i = varint(b, i); v = b[i:i + n]; i += n
            elif wt == 1:
                v = struct.unpack("<d", b[i:i + 8])[0]; i += 8
            elif wt == 5:
                v = b[i:i + 4]; i += 4
            else:
                raise ValueError(f"wire type {wt}")
            yield fn, wt, v
    out = []
    for fn, wt, site in fields(raw):
        if fn != 1:
            continue
        sid, name, lat, lon, imgs = None, "", None, None, []
        for f2, w2, v in fields(site):
            if f2 == 1: sid = v
            elif f2 == 2: name = dec(v)
            elif f2 == 3: imgs.append(v)
            elif f2 == 8: lon = v
            elif f2 == 9: lat = v
        if lat is None or lon is None:
            continue
        for img in imgs:
            iid, caption, url = None, "", ""
            for f2, w2, v in fields(img):
                if f2 == 1: iid = v
                elif f2 == 2: caption = dec(v)
                elif f2 == 3: url = dec(v)
            if url:
                out.append(cam(f"wydot-{sid}-{iid}", caption or name or "WYDOT camera",
                               name or "Wyoming", "WY", "US", lat, lon, url,
                               "WYDOT 511", "WYDOT"))
    return out

# ---------- source registry ----------
def arc(base, prefix, state, country, operator, sid, **fields):
    return (prefix, lambda: arcgis(base, prefix, state, country, operator, sid, fields))

SOURCES = [
    ("usgs_hivis", lambda: river_cameras(get_json,cam)), ("nps_grsm",lambda: smokies(cam)),
    ("caltrans", caltrans), ("nycdot", nycdot), ("tfl", tfl), ("fin", finland),
    # US ArcGIS state DOTs
    arc("https://data.wsdot.wa.gov/arcgis/rest/services/TravelInformation/TravelInfoCamerasWeather/FeatureServer/0",
        "wsdot", "WA", "US", "WSDOT", "WSDOT", name="CameraTitle", url="ImageURL", id="OBJECTID"),
    arc("https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/TripCheck_Cameras/FeatureServer/0",
        "odot", "OR", "US", "ODOT TripCheck", "ODOT_OR", name="attributes_title",
        url="attributes_filename", id="attributes_cameraId"),
    arc("https://services1.arcgis.com/2iUE8l8JKrP2tygQ/arcgis/rest/services/Georgia511Cameras_Detailed_/FeatureServer/0",
        "gdot", "GA", "US", "GDOT 511 Georgia", "GDOT", name=["View_Description", "Location", "Name"],
        url="View_Url", id="View_Id"),
    arc("https://services.arcgis.com/NuWFvHYDMVmmxMeM/arcgis/rest/services/NCDOT_Cameras/FeatureServer/0",
        "ncdot", "NC", "US", "NCDOT TIMS", "NCDOT", name="Description", city="County",
        url="ImageUrl", id="CameraId"),
    arc("https://services2.arcgis.com/aIrBD8yn1TDTEXoz/arcgis/rest/services/TrafficCamerasTM_Public/FeatureServer/0",
        "idot", "IL", "US", "IDOT Gateway", "IDOT", name="CameraLocation", url="SnapShot", id="OBJECTID"),
    arc("https://services.arcgis.com/8lRhdTsQyJpO52F1/arcgis/rest/services/Traffic_Cameras_View/FeatureServer/0",
        "iadot", "IA", "US", "Iowa DOT", "IADOT", name="Desc_", url="ImageURL", id="OBJECTID"),
    arc("https://services.arcgis.com/268FQVIBhnf3Eunr/arcgis/rest/services/SensorCameraViewLayer_prod/FeatureServer/0",
        "okdot", "OK", "US", "Oklahoma DOT", "OKDOT", name="locationName", url="path", id="id"),
    arc("https://services.arcgis.com/6I1ysurtNWNxkuwd/arcgis/rest/services/HawaiiTrafficCameras/FeatureServer/0",
        "hawaii", "HI", "US", "Honolulu / Hawaii DOT", "HAWAII", name="Camera_Description",
        url="URL", id="OBJECTID", city="Honolulu"),
    arc("https://services1.arcgis.com/Mg7DLdfYcSWIaDnu/ArcGIS/rest/services/Traffic_Camera_Locations_Public_view/FeatureServer/0",
        "lexington", "KY", "US", "Lexington KY", "LEXINGTON", name="location", url="still_url",
        id="OBJECTID", city="Lexington"),
    arc("https://services8.arcgis.com/X84q166Srnyl4JMV/arcgis/rest/services/ALERTCalifornia_Camera_Feed/FeatureServer/0",
        "alertca", "CA", "US", "ALERTCalifornia (UC San Diego)", "ALERTCA", name="cameraName",
        city="county", url="imageURL", id="OBJECTID"),
    # Canada ArcGIS
    arc("https://services.arcgis.com/wjcPoefzjpzCgffS/arcgis/rest/services/Alberta511/FeatureServer/0",
        "alberta", "AB, Canada", "CA", "Alberta 511", "ALBERTA511", name="Location", url="Url", id="Id"),
    arc("https://services.arcgis.com/wjcPoefzjpzCgffS/arcgis/rest/services/Ontario_511/FeatureServer/2",
        "ontario", "ON, Canada", "CA", "Ontario 511 (MTO)", "ONTARIO511",
        name=["Location", "Description"], url="Url", id=["Id", "OBJECTID"]),
    # Castle Rock CARS states
    ("codot", lambda: cars("co", "codot", "CO", "US", "CDOT COtrip", "CDOT")),
    ("mndot", lambda: cars("mn", "mndot", "MN", "US", "MnDOT 511", "MNDOT")),
    ("massdot", lambda: cars("ma", "massdot", "MA", "US", "MassDOT Mass511", "MASSDOT")),
    ("indot", lambda: cars("in", "indot", "IN", "US", "INDOT TrafficWise", "INDOT")),
    ("kdot", lambda: cars("ks", "kdot", "KS", "US", "KDOT KanDrive", "KDOT")),
    ("nedot", lambda: cars("ne", "nedot", "NE", "US", "Nebraska DOT 511", "NEDOT")),
    ("ireland", lambda: cars("ire", "ireland", "Ireland", "IE", "TII Ireland", "TII_IE")),
    # CASTLE 511 mapIcons states/provinces (no names in feed; state-level tag)
    ("fl511", lambda: castle("fl511.com", "fl511", "FL", "US", "FDOT FL511", "FL511")),
    ("pa511", lambda: castle("www.511pa.com", "pa511", "PA", "US", "PennDOT 511PA", "PA511")),
    ("az511", lambda: castle("www.az511.gov", "az511", "AZ", "US", "ADOT AZ511", "AZ511")),
    ("nv511", lambda: castle("www.nvroads.com", "nv511", "NV", "US", "NDOT NVRoads", "NV511")),
    ("la511", lambda: castle("511la.org", "la511", "LA", "US", "Louisiana DOTD 511", "LA511")),
    ("id511", lambda: castle("511.idaho.gov", "id511", "ID", "US", "Idaho 511", "ID511")),
    ("ut511", lambda: castle("udottraffic.utah.gov", "ut511", "UT", "US", "UDOT Traffic", "UDOT")),
    ("ct511", lambda: castle("cttravelsmart.org", "ct511", "CT", "US", "CTDOT Travel Smart", "CT511")),
    ("ne511", lambda: castle("newengland511.org", "ne511", "New England", "US", "New England 511 (ME/VT/NH)", "NE511")),
    ("ak511", lambda: castle("511.alaska.gov", "ak511", "AK", "US", "Alaska DOT 511", "AK511")),
    ("ns511", lambda: castle("511.novascotia.ca", "ns511", "NS, Canada", "CA", "Nova Scotia 511", "NS511")),
    ("nl511", lambda: castle("www.511nl.ca", "nl511", "NL, Canada", "CA", "Newfoundland 511", "NL511")),
    ("mb511", lambda: castle("www.manitoba511.ca", "mb511", "MB, Canada", "CA", "Manitoba 511", "MB511")),
    ("sk511", lambda: castle("hotline.gov.sk.ca", "sk511", "SK, Canada", "CA", "Saskatchewan Highway Hotline", "SK511")),
    ("yt511", lambda: castle("511yukon.ca", "yt511", "YT, Canada", "CA", "Yukon 511", "YT511")),
    ("nb511", lambda: castle("511.gnb.ca", "nb511", "NB, Canada", "CA", "New Brunswick 511", "NB511")),
    # custom
    ("vdot", virginia), ("mdot", michigan), ("ardot", arkansas),
    ("austin", austin), ("transtar", houston), ("qld", queensland),
    ("drivebc", drivebc), ("nzta", nzta), ("hktd", hongkong),
    ("sglta", singapore), ("iceland", iceland), ("norway", norway),
    ("toronto", toronto),
    # missing states 2026-12-28
    ("algo", alabama), ("mdchart", maryland), ("msdot", mississippi),
    ("mtdot", lambda: iteris_geojson(
        "https://mt.cdn.iteris-atis.com/geojson/icons/metadata/icons.rwis.geojson",
        "mtdot", "MT", "MDT 511MT", "MTDOT")),
    ("sddot", lambda: iteris_geojson(
        "https://sd.cdn.iteris-atis.com/geojson/icons/metadata/icons.cameras.geojson",
        "sddot", "SD", "SDDOT SD511", "SDDOT", drop_unavailable=True)),
    ("nmroads", new_mexico), ("nddot", north_dakota),
    ("scdot", south_carolina), ("wydot", wyoming),
    arc("https://dotgis.risegis.us/hosting/rest/services/VueWorks/TMC_ITS_Assets/MapServer/2",
        "ridot", "RI", "US", "RIDOT", "RIDOT", name="Description",
        url="CCVEWebURL", id="EquipmentID",
        filter=lambda p: str(p.get("Enabled")).lower() in ("1", "true", "yes")),
]
# Tried/skipped 2026-12-27: WI 511 images placeholder-only; MD CHART/MO/TX ArcGIS
# HLS-only no stills; OHGO/TDOT/WSDOT-REST key-required; DE Autobahn webcam list
# empty; NL NDW no camera dataset; ON/AB/MB/SK 511 api key (mapIcons/ArcGIS used);
# NSW images placeholder HTML; QC WFS video-page only; ES DGT/SE key/POST;
# JP/KR/FR no open feed; VicRoads/SA/ASFINAG bot-walled.
# Missing states 2026-12-28: NJ Turnstile-gated/HLS; OH OHGO key (keyless map
# endpoint returns only KY border cams); TN TDOT key/approval; WI placeholder
# stills + key API; DE/MO/WV HLS-only no stills; DC locations only, no imagery.
# ME/NH/VT covered inside NE511 (372). ALGO terms: hotlink only, no recording.

def main():
    force = "--force" in sys.argv
    if not force and (CACHE/"coverage.json").exists() and OUT.exists() and time.time() - OUT.stat().st_mtime < 12 * 3600:
        print("cameras catalog fresh (<12h), skipping rebuild")
        return
    CACHE.mkdir(parents=True, exist_ok=True)
    def collect(pair):
        name,fn = pair
        path = CACHE/(name+".json")
        try:
            rows=fn()
            if not rows: raise ValueError("empty camera catalog")
            tmp=path.with_suffix(".tmp")
            tmp.write_text(json.dumps(rows))
            tmp.replace(path)
            return rows, {"status":"fetched", "count":len(rows)}
        except Exception as ex:
            rows=[]
            age=None
            try:
                age=int(time.time()-path.stat().st_mtime)
                if age<7*86400 and (name!="usgs_hivis" or age<43200): rows=json.loads(path.read_text())
            except (OSError,ValueError): pass
            return rows, {"status":"cached" if rows else "unavailable", "age_seconds":age, "count":len(rows), "reason":type(ex).__name__}
    with ThreadPoolExecutor(max_workers=7) as pool:
        results=list(pool.map(collect,SOURCES))
    status={key:r[1] for (key,_),r in zip(SOURCES,results)}
    paths=[pathlib.Path(__file__).resolve().parent/p/"assets/places.bin" for p in ("redesigned/site","site")]
    cams, quality=clean_cameras([c for rows,_ in results for c in rows], next((p for p in paths if p.exists()),None))
    if not cams: sys.exit("no cameras fetched — keeping existing catalog")
    if OUT.exists() and len(cams)<0.80*len(json.loads(OUT.read_text())):
        sys.exit("camera count dropped over 20%, keeping prior catalog and requesting retry")
    tmp=OUT.with_suffix(".tmp")
    tmp.write_text(json.dumps(cams,ensure_ascii=False,separators=(",",":")))
    tmp.replace(OUT)
    status_doc={"generated":int(time.time()),"count":len(cams),"sources":status,"quality":quality}
    (CACHE/"coverage.json").write_text(json.dumps(status_doc))
    print("camera views",len(cams),quality,status)

if __name__ == "__main__":
    main()
