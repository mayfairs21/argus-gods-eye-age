#!/usr/bin/env python3
"""Build static Pages split: UI + read-only data snapshots from local ARGUS backend."""
from snapshot import export
import json, os, shutil, urllib.request, pathlib
SRC = pathlib.Path.home()/"workspace/argus/project-argus/static"
OUT = pathlib.Path.home()/"workspace/argus/pages"
BASE = "http://127.0.0.1:8087"
def get(path):
    with urllib.request.urlopen(BASE+path, timeout=120) as r:
        return json.loads(r.read())
if OUT.exists(): shutil.rmtree(OUT)
shutil.copytree(SRC, OUT)
(OUT/"dev_globe.html").unlink(missing_ok=True)
data = OUT/"data"; data.mkdir()
snaps = {
 "client-config": "/api/client-config",
 "settings": "/api/settings",
 "collectors": "/api/collectors",
 "stats": "/api/stats",
}
for name, path in snaps.items():
    d = get(path)
    (data/f"{name}.json").write_text(json.dumps(d, separators=(",",":")))
    print(name, (data/f"{name}.json").stat().st_size)
export(data)
# vault: publish empty shell, never key status
(data/"vault.json").write_text(json.dumps({"items":[],"summary":{}}))
# cameras: lite snapshot of public DOT feeds; PIP loads stream_url directly
# expanded public-agency catalog built by build_cameras.py (source_id/state/place included)
_camfile = pathlib.Path.home()/".local/share/osint_tester/cache/all_open_cameras.json"
try:
    _all = json.loads(_camfile.read_text())
except Exception:
    raise RuntimeError("Camera catalog unavailable")
lite = [{k: c.get(k) for k in ("id","name","city","state","place","country","lat","lon","source_id","stream_url","operator")}
        for c in _all if c.get("stream_url")]
(data/"cameras.json").write_text(json.dumps(
    {"count": len(lite), "total_matching": len(lite), "cameras": lite}, separators=(",",":")))
print("cameras", len(lite), (data/"cameras.json").stat().st_size)
# extra free no-signup streams (build_streams.py, fail-soft cache)
import subprocess, sys
subprocess.run([sys.executable, str(pathlib.Path.home()/"workspace/argus/build_streams.py")], timeout=600, check=True)
streams = json.loads((pathlib.Path.home()/"workspace/argus/streams-events.json").read_text())
(data/"streams.json").write_text(json.dumps(streams, separators=(",",":")))
for snap in ("events-geo", "events-recent"):
    fp = data/f"{snap}.json"; d = json.loads(fp.read_text())
    have = {e.get("id") for e in d.get("events", [])}
    add = []
    for e in streams["events"]:
        # Duplicate provider IDs can denote different TFR points or observations.
        k = str(e["id"])
        if k in have:
            k += "@" + str(e.get("lat")) + "," + str(e.get("lon"))
            if k in have: k += "-" + str(len(add))
            while k in have: k += "_"
        have.add(k)
        add.append(dict(e,id=k,_age_stream=True))
    if snap=="events-recent":
        streams["events"]=add
        (data/"streams.json").write_text(json.dumps(streams,separators=(",",":")))
    d["events"] = add + d.get("events", [])
    d["count"] = len(d["events"])
    fp.write_text(json.dumps(d, separators=(",",":")))
    print(snap, "stream events injected", len(add), fp.stat().st_size)
# patch core.js api() to read snapshots
core = OUT/"js/core.js"; s = core.read_text()
old = "  ARGUS.api = async function api(path, opts = {}) {\n    let url = path;"
new = """  ARGUS.api = async function api(path, opts = {}) {
    // Static split: backend stays on Stardust's machine; Pages serves snapshots.
    const SNAP = {'/api/client-config':'data/client-config.json','/api/settings':'data/settings.json','/api/vault':'data/vault.json','/api/collectors':'data/collectors.json','/api/stats':'data/stats.json'};
    if (path === '/api/events') {
      const geo = opts.query && String(opts.query.geo_only) === '1';
      const r = await fetch(geo ? 'data/events-geo.json' : 'data/events-recent.json');
      if (!r.ok) throw new Error('snapshot missing');
      return r.json();
    }
    if (SNAP[path] && !opts.body) {
      const r = await fetch(SNAP[path]);
      if (!r.ok) throw new Error('snapshot missing');
      return r.json();
    }
    if (path.startsWith('/api/')) throw new Error('live backend feature — snapshot mode');
    let url = path;"""
assert old in s
core.write_text(s.replace(old, new))
# disable SSE stream
app = OUT/"js/app.js"; a = app.read_text()
a = a.replace("es = new EventSource('/api/stream');", "es = null; /* snapshot mode: no live stream */ if (false) es = new EventSource('/api/stream');")
app.write_text(a)
# patch globe: cameras snapshot + direct-image PIP + client-side place search
globe = OUT/"js/canvas3d_globe.js"; g = globe.read_text()
def rep(old, new):
    global g
    assert old in g, old[:80]
    g = g.replace(old, new, 1)
rep("fetch('/api/cameras?source=LIVE_STREAMS_ALL&limit=10000')",
    "fetch('data/cameras.json') /* snapshot mode: public DOT camera catalog */")
rep("""        const imgUrl = useMjpeg
          ? `/api/cameras/${encodeURIComponent(c.id)}/stream.mjpg?t=${Date.now()}`
          : `/api/cameras/${encodeURIComponent(c.id)}/live.jpg?t=${Date.now()}`;""",
    """        const imgUrl = c.stream_url
          ? c.stream_url + (c.stream_url.includes('?') ? '&' : '?') + 't=' + Date.now()
          : `/api/cameras/${encodeURIComponent(c.id)}/live.jpg?t=${Date.now()}`;""")
rep("const nextUrl = `/api/cameras/${encodeURIComponent(state.activePipCam.id)}/live.jpg?t=${Date.now()}`;",
    "const _su = state.activePipCam.stream_url; const nextUrl = _su ? _su + (_su.includes('?') ? '&' : '?') + 't=' + Date.now() : `/api/cameras/${encodeURIComponent(state.activePipCam.id)}/live.jpg?t=${Date.now()}`;")
# place search: upstream calls /api/geocode (backend only has /api/tools/geocode);
# snapshot mode has no backend at all — query Nominatim and adapt to {results:[{lat,lon}]}
rep("fetch(`/api/geocode?q=${encodeURIComponent(cmd)}`)",
    "fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(cmd)}`)"
    ".then((r) => (r.ok ? r.json() : []))"
    ".then((arr) => ({ results: (arr || []).map((x) => ({ lat: +x.lat, lon: +x.lon, name: x.display_name })) }))")
# original chain then did .then((r) => (r.ok ? r.json() : null)) on the adapted
# object -> r.ok undefined -> geoRes null -> never flies. Drop that step.
rep(".then((r) => (r.ok ? r.json() : null))\n        .then((geoRes)", ".then((geoRes)")
rep("""    { id: 'social_media', label: '▤ OSINT MEDIA & DISCOURSE', color: '#b388ff' },""",
    """    { id: 'social_media', label: '▤ OSINT MEDIA & DISCOURSE', color: '#b388ff' },
    { id: 'tn_roads', label: '🛣️ TN TDOT INCIDENTS & CLOSURES', color: '#f59e0b' },
    { id: 'tn_weather', label: '⛈️ TN NWS ALERTS', color: '#38bdf8' },
    { id: 'tn_water', label: '🌊 TN STREAM GAUGES & QUAKES', color: '#2dd4bf' },
    { id: 'faa_tfr', label: '🚫 FAA FLIGHT RESTRICTIONS (TFR)', color: '#ef4444' },
    { id: 'space_weather', label: '☀️ SPACE WEATHER (NOAA SWPC)', color: '#fde047' },
    { id: 'trains_buses', label: '🚆 AMTRAK + WEGO BUSES', color: '#4ade80' },
    { id: 'radiation_live', label: '☢️ SAFECAST RADIATION', color: '#a3e635' },
    { id: 'wiki_edits', label: '✎ WIKIPEDIA EDIT SPIKES', color: '#e2e8f0' },
    { id: 'sec_filings', label: '📄 SEC 8-K FILINGS', color: '#94a3b8' },
    { id: 'tides', label: '🌙 NOAA TIDE GAUGES', color: '#60a5fa' },""")
rep("""    const cat = String(ev.category || '').toLowerCase();""",
    """    const cat = String(ev.category || '').toLowerCase();
    if (cat === 'tn_tdot_event') return 'tn_roads';
    if (cat === 'tn_nws_alert') return 'tn_weather';
    if (cat === 'tn_stream_gauge' || cat === 'tn_earthquake') return 'tn_water';
    if (cat === 'faa_tfr') return 'faa_tfr';
    if (cat === 'space_weather') return 'space_weather';
    if (cat === 'amtrak_train' || cat === 'wego_bus') return 'trains_buses';
    if (cat === 'radiation_sensor_live') return 'radiation_live';
    if (cat === 'wikipedia_spike') return 'wiki_edits';
    if (cat === 'sec_filing') return 'sec_filings';
    if (cat === 'tide_gauge') return 'tides';""")
globe.write_text(g)
# top "Search Google Maps & Earth" bar calls /api/tools/geocode (snapshot: dead).
# Route it to Nominatim, adapted to [{lat,lon,name}] the handler accepts.
wp = OUT/"js/workspace_pages.js"; w = wp.read_text()
old = "const res = await fetch(`/api/tools/geocode?q=${encodeURIComponent(q)}&limit=1`).then((r) => (r.ok ? r.json() : []));"
assert old in w, "gmaps geocode anchor"
w = w.replace(old, "const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`).then((r) => (r.ok ? r.json() : [])).then((arr) => (arr || []).map((x) => ({ lat: +x.lat, lon: +x.lon, name: x.display_name })));", 1)
wp.write_text(w)
print("patched workspace_pages geocode")
ui = OUT/"js/ui.js"; u = ui.read_text()
old = "A.api('/api/tools/geocode', { query: { q }, timeout: 8000 }).catch(() => []),"
assert old in u, "ui geocode anchor"
u = u.replace(old, "fetch('https://nominatim.openstreetmap.org/search?format=json&limit=5&q=' + encodeURIComponent(q)).then((r) => (r.ok ? r.json() : [])).then((arr) => (arr || []).map((x) => ({ lat: +x.lat, lon: +x.lon, name: x.display_name, bbox: x.boundingbox ? [+x.boundingbox[2], +x.boundingbox[0], +x.boundingbox[3], +x.boundingbox[1]] : null }))).catch(() => []),", 1)
ui.write_text(u)
print("patched ui geocode")


# camera wall / God's Eye modal: snapshot catalog + direct stream images
import re as _re
_CAM_HELPER = """/* snapshot mode: camera catalog + direct-image helper */
if (!window.__snapCamMap) {
  window.__snapCamMap = new Map();
  window.__snapCamsP = fetch('data/cameras.json').then((r) => r.json()).then((d) => {
    (d.cameras || []).forEach((c) => { c.is_live = true; c.country_name = c.country; window.__snapCamMap.set(c.id, c); });
    return d;
  }).catch(() => ({ cameras: [] }));
  window.__camImg = function (id) {
    let key = id; try { key = decodeURIComponent(id); } catch (e) {}
    const c = window.__snapCamMap.get(key);
    if (c && c.stream_url) return c.stream_url + (c.stream_url.includes('?') ? '&' : '?') + 't=' + Date.now();
    return 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
  };
}
"""
def _cam_patch(fname, extra):
    fp = OUT/"js"/fname; t = fp.read_text()
    assert "/api/cameras" in t, fname
    t = _CAM_HELPER + t
    # template-literal image URLs: `/api/cameras/${encodeURIComponent(X)}/live.jpg?t=${...}`
    t = _re.sub(r"`/api/cameras/\$\{encodeURIComponent\(([^)]+)\)\}/(?:live\.jpg|stream\.mjpg|live\.mp4)\?t=\$\{[^}]+\}`",
                r"window.__camImg(\1)", t)
    t = _re.sub(r'"/api/cameras/\$\{encodeURIComponent\(([^)]+)\)\}/(?:live\.jpg|stream\.mjpg|live\.mp4)\?t=\$\{[^}]+\}"',
                r'"${window.__camImg(\1)}"', t)
    # concat image URLs: '/api/cameras/' + X + '/live.jpg?t=' + ...
    t = _re.sub(r"'/api/cameras/' \+ ([A-Za-z0-9_.]+) \+ '/live\.jpg\?t=' \+ [\w.()]+",
                r"window.__camImg(\1)", t)
    t = _re.sub(r'"/api/cameras/" \+ ([A-Za-z0-9_.]+) \+ "/live\.jpg\?t=" \+ [\w.()]+',
                r"window.__camImg(\1)", t)
    # src="/api/cameras/' + id + '/live.jpg?t=' + Date.now() + '"> inside concat
    t = t.replace("src=\"/api/cameras/' + id + '/live.jpg?t=' + Date.now() + '\">",
                  "src=\"' + window.__camImg(id) + '\">")
    t = t.replace("src=\"/api/cameras/' + id + '/live.jpg?t=' + Math.floor(Date.now() / 30000) + '\">",
                  "src=\"' + window.__camImg(id) + '\">")
    t = _re.sub(r"await fetch\('/api/cameras/scan-biometrics', \{.*?\}\)\.then\(\(x\) => x\.json\(\)\)\.catch\(\(\) => null\)",
                "null /* snapshot mode: biometrics unavailable */", t, flags=_re.S)
    for old, new in extra:
        assert old in t, (fname, old[:70])
        t = t.replace(old, new)
    assert "/api/cameras" not in t, (fname, [l for l in t.splitlines() if "/api/cameras" in l][:3])
    fp.write_text(t)
    print(fname, "camera snapshot patch ok")

_cam_patch("workspace_pages.js", [
  ("""      const fetchLimit = Math.max(240, shown + 120);
      const url = `/api/cameras?source=${encodeURIComponent(activeSource)}&q=${encodeURIComponent(query)}&limit=${fetchLimit}&offset=${appendOffset}`;
      const res = await fetch(url).then((r) => r.json()).catch(() => ({ cameras: [], total_matching: 0 }));""",
   r"""      const fetchLimit = Math.max(240, shown + 120);
      const snap = await window.__snapCamsP;
      let pool = (snap.cameras || []).filter((c) => c && c.id);
      if (!['ALL', 'LIVE_STREAMS_ALL'].includes(activeSource)) pool = pool.filter((c) => c.source_id === activeSource);
      if (query) { const q = query.toLowerCase(); const ALIAS = { NYCDOT: 'new york nyc manhattan brooklyn queens bronx', CALTRANS: 'california ca', TFL_JAMCAMS: 'london uk england', FINTRAFFIC: 'finland helsinki' }; pool = pool.filter((c) => (c.name||'').toLowerCase().includes(q) || (c.city||'').toLowerCase().includes(q) || (c.country||'').toLowerCase().includes(q) || (c.operator||'').toLowerCase().includes(q) || (ALIAS[c.source_id]||'').includes(q) || q.split(/\s+/).every((w) => ((c.name||'')+' '+(c.city||'')+' '+(ALIAS[c.source_id]||'')).toLowerCase().includes(w))); }
      const res = { cameras: pool.slice(appendOffset, appendOffset + fetchLimit), total_matching: pool.length };"""),
  ("const full = await fetch(`/api/cameras/${encodeURIComponent(c.id)}`).then((r) => (r.ok ? r.json() : null));",
   "const full = window.__snapCamMap.get(c.id) || null;"),
  ("const u = '/api/cameras/' + encodeURIComponent(card.dataset.cid) + '/live.jpg?t=' + Date.now();",
   "const u = window.__camImg(card.dataset.cid);"),
])
_cam_patch("godseye_ui.js", [
  ("fetch('/api/cameras').then((r) => r.json()).catch(() => ({ cameras: [], cities: [] }))",
   "window.__snapCamsP.then((d) => ({ cameras: d.cameras || [], cities: [] }))"),
  ("fetch('/api/cameras/sightings').then((r) => r.json()).catch(() => ({ recent_sightings: [] }))",
   "Promise.resolve({ recent_sightings: [] }) /* snapshot mode */"),
  ("""          const nearData = await fetch(`/api/cameras?lat=${gv.lat.toFixed(4)}&lon=${gv.lon.toFixed(4)}&radius_km=260`)
            .then((r) => r.json()).catch(() => ({ cameras: allCams }));""",
   """          const nearData = { cameras: allCams.filter((c) => Math.hypot(c.lat - gv.lat, c.lon - gv.lon) < 2.4) };"""),
  ("const res = await fetch(`/api/cameras/shodan-search?q=${encodeURIComponent(shodanApiQuery)}`)",
   "const res = await Promise.resolve(null) /* snapshot mode: no Shodan search */"),
  # scan-biometrics blocks replaced by regex below
])


# TLE satellites + heavy geojson layers: snapshot from backend, fail-soft to cache
_cache_dir = pathlib.Path.home()/"workspace/argus/snapshot-cache"; _cache_dir.mkdir(exist_ok=True)
def _snap(name, path):
    try:
        d = get(path)
        (_cache_dir/f"{name}.json").write_text(json.dumps(d, separators=(",",":")))
    except Exception as e:
        print(name, "backend fetch failed, using cache:", e)
        d = json.loads((_cache_dir/f"{name}.json").read_text())
    (data/f"{name}.json").write_text(json.dumps(d, separators=(",",":")))
    print(name, (data/f"{name}.json").stat().st_size)
    return d
_tle = _snap("tle", "/api/tle")
print("tle satellites", sum(len(v) for v in _tle.get("groups", {}).values()))
# GeoJSON is derived from the same SQLite transaction as the event lists.
shutil.copyfile(pathlib.Path(__file__).with_name("snapshot.js"),OUT/"snapshot.js")
index=OUT/"index.html"
index.write_text(index.read_text().replace("<head>",'<head><script src="snapshot.js"></script>',1))
def _patch_js(fname, pairs):
    fp = OUT/"js"/fname; t = fp.read_text()
    for old, new in pairs:
        assert old in t, (fname, old[:70])
        t = t.replace(old, new)
    fp.write_text(t); print(fname, "tle/geojson patch ok")
_patch_js("canvas3d_globe.js", [
  ("fetch('/api/geojson/submarine_cable?limit=800')", "fetch('data/geojson-submarine_cable.json')"),
  ("fetch('/api/tle')", "fetch('data/tle.json')"),
])
_patch_js("orbital.js", [
  ("const res = await G.api('/api/tle', { timeout: 25000 });",
   "const res = await fetch('data/tle.json').then((r) => r.json());"),
])
_patch_js("categories.js", [
  ("const res = await A.api('/api/tle');",
   "const res = await fetch('data/tle.json').then((r) => r.json());"),
])
_patch_js("layers.js", [
  ("const fc = await G.api(`/api/geojson/${encodeURIComponent(category)}`, { timeout: 25000 });",
   "const fc = await fetch('data/geojson-' + encodeURIComponent(category) + '.json').then((r) => (r.ok ? r.json() : { features: [] })).catch(() => ({ features: [] }));"),
])

print("built", OUT)
