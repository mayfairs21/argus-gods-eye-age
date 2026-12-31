'use strict'
const $ = (s) => document.querySelector(s),
  $$ = (s) => Array.from(document.querySelectorAll(s)),
  set = (q, h) => ($(q).innerHTML = h)
const svg = (k) =>
  '<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true">' +
  icons[k] +
  '</svg>'
$$('[data-i]').forEach((el) => (el.outerHTML = svg(el.dataset.i)))
$$('button[title]').forEach((b) => b.setAttribute('aria-label', b.title))
const esc = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
const pretty = (s) =>
    String(s)
      .replaceAll('_', ' ')
      .replace(/\b\w/g, (x) => x.toUpperCase())
      .replace(
        /\b(Usgs|Faa|Tfr|Tn|Tdot|Gps|Nws|Bgp|Czib|Gnss|Ais|Sec|Nasa|Firms|Adsb|Aoi)\b/g,
        (x) => x.toUpperCase(),
      ),
  num = (n) => (n || 0).toLocaleString('en-US'),
  iso = (t) => new Date(t * 1000).toISOString(),
  hh = (t) => iso(t).slice(11, 16),
  date = (t) =>
    new Date(t * 1000).toLocaleDateString('en-GB', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
  coord = (a, b) =>
    Math.abs(a).toFixed(2) +
    '° ' +
    (a < 0 ? 'S' : 'N') +
    '  ·  ' +
    Math.abs(b).toFixed(2) +
    '° ' +
    (b < 0 ? 'W' : 'E')
const get = async (p) => {
    const r = await fetch(p)
    if (!r.ok) throw Error(p)
    return r.json()
  },
  data = (n) => get('data/' + n + '.json')
const read = (k, f) => {
    try {
      return JSON.parse(localStorage.getItem('omniscope-' + k) ?? localStorage.getItem('argus-' + k)) ?? f
    } catch {
      return f
    }
  },
  write = (k, v) => {
    try {
      localStorage.setItem('omniscope-' + k, JSON.stringify(v))
    } catch {
      notice('Storage unavailable. Changes last until you reload.')
    }
  }
// Use the timestamp of the observation itself for daylight saving, even in replay.
const gallatinFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZoneName: 'short',
})
function gallatin(t) {
  const d = Object.fromEntries(
    gallatinFormat.formatToParts(t * 1000).map((p) => [p.type, p.value]),
  )
  const day = d.year + '-' + d.month + '-' + d.day
  return {
    time: d.hour + ':' + d.minute,
    seconds: d.second,
    zone: d.timeZoneName,
    day,
    other: day !== iso(t).slice(0, 10),
  }
}
function both(t, full = false, secs = false) {
  const g = gallatin(t)
  const local =
    g.time +
    (secs ? ':' + g.seconds : '') +
    ' ' +
    g.zone +
    (g.other ? ' (' + g.day.slice(5) + ')' : '')
  return (
    (full ? date(t) + ' · ' : '') +
    iso(t).slice(11, secs ? 19 : 16) +
    ' UTC / ' +
    local
  )
}
function sourceTime(v) {
  if (typeof v !== 'string') return value(v)
  const match = v.match(
    /^(\d{4}-\d\d-\d\d)T(\d\d):?(\d\d)(:\d\d(?:\.\d+)?)?(Z|\+00:00)$/,
  )
  if (!match) return v
  const stamp =
    Date.parse(
      match[1] + 'T' + match[2] + ':' + match[3] + (match[4] || '') + 'Z',
    ) / 1000
  return isFinite(stamp) ? both(stamp, true, !!match[4]) : v
}
function pairMarkup(t) {
  const g = gallatin(t)
  return (
    '<time title="' +
    esc(both(t, true)) +
    '">' +
    hh(t) +
    ' UTC<span class="ct">' +
    g.time +
    ' ' +
    g.zone +
    (g.other ? ' · ' + g.day.slice(5) : '') +
    '</span></time>'
  )
}
const clock = () => {
  const t = Date.now() / 1000,
    g = gallatin(t)
  $('#clock').textContent = iso(t).slice(11, 19)
  $('#central').textContent = g.time + ':' + g.seconds
  $('#zoneId').textContent = g.zone
  $('#utc').title = 'Gallatin, Tennessee · ' + both(t, true, true)
  $('#utc').classList.toggle('prior', g.other)
}
clock()
setInterval(clock, 1000)
let types = [
  [
    'Aircraft',
    'Plane',
    '#42d6ff',
    'aircraft aircraft_mil airspace_closure faa_tfr',
  ],
  [
    'Maritime',
    'Ship',
    '#2ee6bf',
    'maritime_warning vessel maritime_event maritime_anomaly sanctioned_vessel chokepoint_status',
  ],
  ['Satellites & Footprints', 'Satellite', '#bb95ff', 'satellite'],
  ['Wildfires', 'Flame', '#ff944d', 'wildfire strategic_thermal'],
  ['Earthquakes', 'Activity', '#ff5b78', 'earthquake tn_earthquake'],
  [
    'Weather',
    'CloudLightning',
    '#6aaaff',
    'weather_alert tn_nws_alert weather space_weather',
  ],
  [
    'Signals',
    'Radio',
    '#ffcf58',
    'bgp_routing cell_tower cable_landing submarine_cable',
  ],
  ['Other events', 'TriangleAlert', '#ff7dab', ''],
  ['Intl. military & tensions','Crosshair','#ff8459','international_military'],
  ['Crime','ShieldAlert','#cf9bff','crime'],
  ['Protests & civil unrest','Flag','#f1c570','protest'],
  ['Needs review','Search','#94a6bb','needs_review'],
  ['Internet incidents','Globe','#5fddfc','internet_outage bgp_anomaly'],
  ['GPS interference','Radio','#e879f9','gps_jamming'],
  ['Flood & natural hazards','Waves','#6bd7ea','flood volcano natural_event'],
  ['Health reports','HeartPulse','#a3e635','outbreak health_news travel_notice'],
].map(([name, icon, c, keys], i) => ({
  name,
  icon,
  c,
  keys: keys.split(' '),
  on: false,
}))
const satIdx = () => types.findIndex((t) => t.keys.includes('satellite'))
let events = [],
  cats = [],
  sats = [],
  cams = [],
  cellTowers = [],
  cellOn = false,
  outages = [],
  powerOn = false,
  AGE = {},
  sources = [],
  areas = [],
  stats,
  until = 0,
  now = 0,
  span = 6,
  portion = 1,
  visible = [], intelRows = [],
  byType = [],
  saved = new Set(read('saved', [])),
  disabled = new Set(),
  minimum = 0,
  feedType = 'high',
  feedLayer = -1,
  playing = false,
  speed = 1,
  timer,
  feedSize = 40
const prefs = {
  atmosphere: true,
  reverseDragY: false,
  borders: true,
  orbits: true,
  labels: true,
  glow: true,
  ...read('prefs', {}),
  cables: false,
}
const regions = new Intl.DisplayNames('en', { type: 'region' }),
  country = (e) => (/^[A-Z]{2}$/.test(e.country) ? regions.of(e.country) : '')
const clean = (e) =>
  e.title.replace(/^[^A-Za-z0-9]+/u, '').replaceAll('  ', ' ')
function headline(e) {
  if (e.historical || e.feed || e.extra) return e.title
  if (e.category === 'sanctioned_vessel')
    return 'Profile flag · ' + (e.props?.vessel || clean(e))
  let p = e.props || {},
    s = clean(e)
  switch (e.category) {
    case 'wildfire':
      return p.frp!=null?'Heat detection · ' + Math.round(p.frp) + ' MW radiative power':s
    case 'earthquake':
      return s.replace(/^M\s*([\d.]+) - /, 'M$1 earthquake · ')
    case 'maritime_warning':
      return s.split(': ').at(-1)
    case 'multi_int_alert':
      return (
        p.layer_count +
        ' overlapping sensor layers · ' +
        p.total_signals +
        ' signals'
      )
    case 'airspace_closure':
      return s
        .replace(/^NOTAM (\/ CZIB )?/, '')
        .replace('Total Civil Closure', 'Civil airspace closure')
    case 'gps_jamming':
      return 'GNSS interference · ' + p.theater
    case 'vessel':
      return s + (p.sog_kt ? ' · ' + p.sog_kt + ' kn' : '')
    default:
      return s
  }
}
function loc(e) {
  if(e.props?.military_geo&&e.place)return e.place
  if(e.props?.geo_version)return e.place+(Number.isFinite(e.lat)?' · area center':'')
  if (e.category === 'tn_tdot_event' && e.props?.county)
    return e.props.county + ' County, TN'
  if (e.feed && e.props?.area?.length > 84) {
    const parts = e.props.area.split('; ')
    return parts.length > 1
      ? parts[0] + ' · +' + (parts.length - 1) + ' areas'
      : e.props.area.slice(0, 81) + '…'
  }
  return (
    e.place ||
    e.city ||
    e.props?.aoi ||
    (e.category === 'vessel' ? '' : country(e)) ||
    (Number.isFinite(e.lat) ? coord(e.lat, e.lon) : 'Area only')
  )
}
const tags = {
  ...ROUTE.labels,
  earthquake: 'Earthquake',
  tn_earthquake: 'Earthquake',
  wildfire: 'Wildfire',
  weather_alert: 'Weather alert',
  gps_jamming: 'Signal disruption',
  airspace_closure: 'Airspace',
  maritime_warning: 'Maritime alert',
  multi_int_alert: 'Multi-sensor alert',
  vessel: 'Maritime',
  aircraft: 'Aircraft',
  tn_nws_alert: 'Weather alert',
  aircraft_mil: 'Military aircraft',
  camera: 'Public camera',
  satellite: 'Satellite',
  sanctioned_vessel: 'Unverified profile',
  wanted_biometric: 'FBI notice',
  radiation_sensor_live: 'Radiation record',
  tn_tdot_event: 'TDOT SmartWay',
}
function item(e) {
  let t = eventStyle(e) || { icon: 'Video', c: '#48e1fa' }
  return (
    '<button class="item" data-id="' +
    esc(e.id) +
    '" style="--c:' +
    t.c +
    '"><span class="tile">' +
    svg(t.icon) +
    '</span><div><div class="meta"><span>' +
    esc(tags[e.category] || pretty(e.category)) +
    '</span>' +
    (e.ts ? pairMarkup(e.ts) : '') +
    '</div><span class="title">' +
    esc(headline(e)) +
    '</span><span class="sub">' +
    svg('MapPin') +
    esc(
      (topicMode || e.extra || e.feed) && e.ts && date(e.ts) !== date(until)
        ? date(e.ts) + ' · ' + loc(e)
        : loc(e),
    ) +
    (saved.has(e.id) ? svg('BookmarkCheck') : '') +
    '</span></div></button>'
  )
}
let idmap = new Map()
function bindEvent(e) {
  if(e.category==='outbreak'||e.category==='health_news') HEALTH.apply(e)
  if(!e.feed&&!e.historical)ROUTE.apply(e)
  const family = e.feed ? publicTypes : archiveTypes
  e.k = family.findIndex((t) => t.keys.includes(e.category))
  if (e.k < 0) e.k = e.feed ? family.length - 1 : 7
  e.q = [
    e.title,
    e.category,
    e.source,
    e.country,
    country(e),
    e.city, e.place, e.state, e.operator,
    e.props?.aoi,
    ROUTE.labels[e.category], e.props?.routing_reason,
    e.props?.area,
    e.props?.station,
    e.props?.issuer,
  ]
    .join(' ')
    .toLowerCase()
  idmap.set(e.id, e)
  return e
}
const modal = $('#modal')
function closePanel() {
  modal.close()
  set('#body', '')
}
function show(title, html, wide = false) {
  pause()
  set('#dialogTitle', esc(title))
  modal.classList.toggle('wide', wide)
  set('#body', html)
  if (!modal.open) modal.showModal()
  $('#body').scrollTop = 0
}
$('#close').onclick = closePanel
modal.addEventListener('close', () => {
  if (!modal.open) set('#body', '')
})
modal.onclick = (e) => {
  if (e.target === modal) {
    let r = modal.getBoundingClientRect()
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      closePanel()
  }
}
let toastTimer
function notice(s) {
  let n = $('#toast')
  n.textContent = s
  n.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (n.hidden = true), 2900)
}
const empty = (s) => '<div class="empty">' + s + '</div>',
  sw = (v, label, attr) =>
    '<button class="opt" role="switch" aria-checked="' +
    v +
    '" ' +
    attr +
    '><span>' +
    esc(label) +
    '</span><span class="toggle"></span></button>',
  row = (label, v) =>
    '<div class="row"><span>' +
    esc(label) +
    '</span><strong>' +
    esc(v) +
    '</strong></div>',
  btn = (id, ico, label, c = '') =>
    '<button class="btn ' +
    c +
    '" id="' +
    id +
    '">' +
    svg(ico) +
    label +
    '</button>'
let pool = [],
  counts = [],
  selected = null,
  zone = null
function refresh(rebuild = true) {
  if (rebuild) {
    const start = until - span * 3600
    pool = events.filter(
      (e) =>
        (topicMode||e.category!=='datacenter') && (!liveMode || MON.accept(e)) &&
        (topicMode || (e.ts >= start && e.ts <= until)) &&
        e.severity >= minimum &&
        !disabled.has(e.category) &&
        (!zone || (Number.isFinite(e.lat) && distance(e, zone) <= zone.km)),
    )
  }
  $('#custom').innerHTML =
    svg('SlidersHorizontal') +
    (zone
      ? 'Within ' + zone.km + ' km'
      : minimum || disabled.size
        ? 'Edit active filters'
        : 'Layer settings')
  now = until - (1 - portion) * 3600 * span
  if(HIST.active)HIST.sync()
  counts = types.map(() => 0)
  byType = types.map(() => [])
  visible = []
  intelRows = []
  if(types===publicTypes)gaugesLive.on=!!extraOn.gauges
  for (const e of pool)
    if (topicMode || (e.ts <= now && (!HIST.active || HIST.inTrail(e)))) {
      if (counts[e.k] == null) continue
      intelRows.push(e)
      counts[e.k]++
      if (types[e.k]?.on) {
        byType[e.k].push(e)
        visible.push(e)
      }
    }
  if (satIdx() >= 0) counts[satIdx()] = sats.length
  if (rebuild || !$('#geography [data-layer]'))
    set(
      '#layers',
      types
        .map((t, i) =>
          '<button class="layer" data-layer="' +
              i +
              '" style="--c:' +
              t.c +
              '" role="switch" aria-checked="' +
              t.on +
              '" title="' +
              (i === satIdx() ? 'Satellites & ground-track footprints (CelesTrak NORAD TLEs)' : t.name) +
              '">' +
              svg(t.icon) +
              t.name +
              '<small>' +
              num(counts[i]) +
              '</small><span class="toggle"></span></button>',
        )
        .join(''),
    )
  else
    $$('#geography [data-layer] small').forEach(
      (el) => (el.textContent = num(counts[el.parentElement.dataset.layer])),
    )
  window.LAYER68?.sync()
  AGE4.reindex()
  renderFeed()
  histogram()
  if (!flat && AGE4.light==='Solar' && AGE4.solarDue()) draw()
  else drawPoints()
}
function highlights(list) {
  let groups = new Map()
  for (let e of list) {
    if (!groups.has(e.category)) groups.set(e.category, [])
    groups.get(e.category).push(e)
  }
  let priority = [
    'earthquake',
    'weather_alert',
    'marine_alert',
    'storm_track',
    'fire_report',
    'maritime_warning',
    'wildfire',
    'airspace_closure',
    'multi_int_alert',
    'gps_jamming',
    'maritime_anomaly',
    'international_military', 'crime', 'protest',
    'aircraft_mil',
    'tn_nws_alert',
    'maritime_event',
    'internet_outage',
    'news',
    'vessel',
    'aircraft',
  ]
  let buckets = [...new Set([...priority, ...groups.keys()])]
    .filter((k) => groups.has(k))
    .map((k) => groups.get(k).sort((a, b) => b.severity - a.severity))
  let result = []
  for (let j = 0; result.length < Math.min(feedSize + 1, list.length); j++)
    for (let g of buckets) if (g[j]) result.push(g[j])
  return result
}
function renderFeed() {
  let a =
    feedType === 'saved'
      ? [...saved]
          .reverse()
          .map((id) => idmap.get(id))
          .filter(Boolean)
      : intelRows
  if (feedLayer !== -1) a = a.filter((e) => e.k === feedLayer)
  if (feedType === 'high') a = highlights(a)
  set(
    '#feed',
    a.length
      ? a.slice(0, feedSize).map(item).join('') +
          (a.length > feedSize
            ? '<button class="btn" style="margin:12px auto" id="more">Load more</button>'
            : '')
      : empty(
          feedType === 'saved'
            ? 'Open an event and select Save to keep it here.'
            : liveMode &&
                !events.length &&
                (!ready || keysFor('map').some((k) => state[k].busy))
              ? 'Connecting to public feeds…'
              : liveMode && !events.length
                ? 'No live records loaded. Check Live feeds or select Archive.'
                : 'No matching events. Try a longer time window or change your filters.',
        ),
  )
  if ($('#more'))
    $('#more').onclick = () => {
      feedSize += 40
      renderFeed()
    }
  $('#filters').style.color = feedLayer === -1 ? '' : 'var(--cyan)'
}
function feedMode(k) {
  feedType = k
  feedSize = 40
  $$('[data-feed]').forEach((b) =>
    b.classList.toggle('current', b.dataset.feed === k),
  )
  renderFeed()
  $('#feed').scrollTop = 0
}
$('#filters').onclick = () => {
  show(
    'Filter intel feed',
    '<p>Choose a layer to narrow the feed. Time and severity filters apply independently of map visibility.</p>' +
      [-1, ...types.keys()].filter((i) => i !== satIdx())
        .map(
          (i) =>
            '<button class="opt" data-fl="' +
            i +
            '">' +
            (i < 0 ? 'All layers' : types[i].name) +
            (feedLayer === i ? svg('Check') : '') +
            '</button>',
        )
        .join(''),
  )
  $$('[data-fl]').forEach(
    (b) =>
      (b.onclick = () => {
        feedLayer = +b.dataset.fl
        closePanel()
        refresh()
        feedMode(feedType)
      }),
  )
}
function histogram() {
  if (topicMode) return
  let c = $('#hist'),
    w = c.clientWidth,
    h = c.clientHeight
  if (!w || !until) return
  let n = Math.max(24, Math.floor(w / 5)),
    bins = Array(n).fill(0),
    t = until - span * 3600
  for (let e of pool)
    if (types[e.k])
      bins[Math.min(n - 1, Math.floor(((e.ts - t) / (3600 * span)) * n))]++
  c.width = w * 2
  c.height = h * 2
  let ctx = c.getContext('2d')
  ctx.scale(2, 2)
  let max = Math.log1p(Math.max(1, ...bins)),
    g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#66eaff')
  g.addColorStop(1, '#127aa7')
  bins.forEach((v, i) => {
    let y = 3 + ((h - 3) * Math.log1p(v)) / max
    ctx.fillStyle = i / n > portion ? '#304259' : v ? g : '#214359'
    ctx.fillRect((i * w) / n, h - y, (w / n) * 0.62, y)
  })
  let m = w > 730 ? 6 : w > 470 ? 4 : w > 286 ? 2 : 1
  set(
    '#times',
    Array.from({ length: m + 1 }, (_, i) => {
      let d = t + (i * span * 3600) / m
      const g = gallatin(d)
      return (
        '<span>' +
        (span > 24 ? iso(d).slice(5, 10) : hh(d)) +
        ' UTC<span class="ct">' +
        (span > 24 ? g.day.slice(5) : g.time) +
        ' ' +
        g.zone +
        '</span></span>'
      )
    }).join(''),
  )
  $('#needle').style.left = portion * 100 + '%'
  $('#scrub').value = Math.round(portion * 1000)
  set(
    '#stamp',
    svg('History') +
      '<span>' +
      (HIST.active ? 'History' : portion === 1 ? (liveMode ? 'Live window' : 'Snapshot') : 'Replay') +
      ' · ' +
      date(now) +
      '<br>' +
      both(now) +
      '</span>',
  )
  $('#scrub').setAttribute('aria-valuetext', both(now, true))
}
function pause() {
  clearInterval(timer)
  playing = false
  set('#play', svg('Play'))
  $('#play').title = 'Play time window'
  $('#play').setAttribute('aria-label', 'Play time window')
}
$('#play').onclick = () => {
  if (playing) return pause()
  if(HIST.active&&portion>=1)portion=0
  if (portion >= 1) {
    const first = pool.findLast((e) => types[e.k]?.on)
    portion = first
      ? clamp(1 - (until - first.ts) / (span * 3600) + 0.000001, 0, 0.994)
      : 0
    selected = null
  }
  playing = true
  set('#play', svg('Pause'))
  $('#play').title = 'Pause'
  $('#play').setAttribute('aria-label', 'Pause')
  refresh(false)
  timer = setInterval(() => {
    portion = Math.min(1, portion + 0.00625 * speed)
    refresh(false)
    if (portion >= 1) pause()
  }, 250)
}
$('#speed').onclick = () => {
  speed = speed === 8 ? 1 : speed * 2
  set('#speed', speed + '×')
}
$('#stamp').onclick = () => {
  pause()
  portion = 1
  refresh(false)
}
$('#scrub').oninput = (e) => {
  pause()
  selected = null
  portion = e.target.value / 1000
  refresh(false)
}
$('#graph').onpointermove = (e) => {
  let r = $('#graph').getBoundingClientRect(),
    t = until - (1 - (e.clientX - r.left) / r.width) * 3600 * span
  $('#scrub').title = both(t, true)
}
function collapse(side, fold) {
  $('#' + side.toLowerCase()).hidden = fold
  $('#open' + side).hidden = !fold
  document.body.classList.toggle('no' + side, fold)
  resize()
}
let compact = () => innerWidth <= 900
for (let s of ['Left', 'Right']) {
  $('#fold' + s).onclick = () => collapse(s, true)
  $('#open' + s).onclick = () => {
    if (compact()) collapse(s === 'Left' ? 'Right' : 'Left', true)
    collapse(s, false)
  }
}
function focusMode() {
  if (compact()) {
    collapse('Left', true)
    collapse('Right', true)
    document.body.classList.toggle('immersive')
    set(
      '[data-tool=focus]',
      svg(
        document.body.classList.contains('immersive') ? 'Minimize' : 'Maximize',
      ),
    )
    resize()
    return
  }
  let hide = !($('#left').hidden && $('#right').hidden)
  collapse('Left', hide)
  collapse('Right', hide)
  set('[data-tool=focus]', svg(hide ? 'Minimize' : 'Maximize'))
}
async function downloadBundle(withData, b) {
  const label = b.textContent
  b.disabled = true
  b.textContent = 'Preparing ZIP…'
  try {
    const files = [
      'index.html','globe.html','diplomat.html','DIPLOMAT.txt',...['core.js','ui.js','directory.json','QCRI-LICENSE.txt','style.css','english.json','sources.json','countries.json','archive.json','snapshot.json'].map(x=>'diplomat/'+x),'pulse.html','pulse.js','desk.js','desk.css','sample.json','README-7.4.txt','radio.js','radio.css','area.html','area.css','area-core.js','area-data.js','area-report.js','area.js','planning.html','plan.css','plan-core.js','plan-data.js','plan.js','planning/markets.json','planning/bridges.json','planning/field.json','planning/projects.json','recovery.html','recovery.css','recovery-core.js','recovery-data.js','recovery-map.js','recovery.js','facilities.js','layerPanel.js','layers68.css',
      ...['index.json','Atlas-attribution.txt','Atlas-terms.txt','Global-map-license.txt','CDLA.txt'].map(x=>'assets/facilities/'+x),'reports.js','omniscope.css','routing.js','six.css','six.js','chaos862.js','pilot861.js','monitor.js','health.js','streams.js','assets/risk-map.json','analysis.js','patterns.js','analysis.css','vendor/turf.js','vendor/turf-LICENSE.txt','time.js','time.css','systems.js','engine.js','age4.css','assets/earth-day.jpg','assets/wind.json','assets/land.json',
      'vendor/maplibre.js','vendor/maplibre.css','vendor/deck.min.js','vendor/supercluster.js',
      'vendor/supercluster-LICENSE.txt','vendor/maplibre-gl-LICENSE.txt','vendor/deck-LICENSE.txt','vendor/kdbush-LICENSE.txt',
      'README.txt','atlas-core.js','atlas-map.js','atlas-report.js','streets81.js','atlas.css','forecast.js','satdata.js',
      'app.js','hurricane.js','webcams.js','webcams-data.js','camera-audit.csv','cameraBackup812.js','reportBackup812.js','snapshot.js','coverage.js','layers.js',
      'live.js',
      'intel.js',
      'assets/agency.json',
      'feeds.js',
      'assets/geocodes.json',
      'globe.js',
      'cartography.js',
      'assets/states.bin',
      'assets/counties.bin',
      'assets/places.bin',
      'style.css',
      ...[
        'assets/OmniscopeLogo.webp',
        'assets/borders.json',
        'assets/cities.json',
        'assets/credits.txt',
        'assets/earth-night.jpg',
        'assets/earth-topology.png',
        'assets/fflate-LICENSE.txt',
        'assets/fflate.js',
        'assets/ibm-plex-mono-LICENSE.txt',
        'assets/icons.js',
        'assets/inter-LICENSE.txt',
        'assets/inter.woff2',
        'assets/lucide-LICENSE.txt',
        'assets/mono.woff2',
        'assets/orbitron-LICENSE.txt',
        'assets/orbitron.woff2',
        'assets/satellite.js-LICENSE.txt',
        'assets/satellite.min.js','assets/orbits.gz',
        'assets/three-globe-LICENSE.txt',
      ],
      ...(withData
        ? [
            'data/cameras.json',
            'data/client-config.json',
            'data/collectors.json',
            'data/events-geo.json',
            'data/events-recent.json',
            'data/geojson-cable_landing.json',
            'data/geojson-imagery_scene.json',
            'data/geojson-submarine_cable.json',
            'data/geojson-weather_alert.json',
            'data/settings.json',
            'data/stats.json',
            'data/streams.json',
            'data/tle.json',
            'data/vault.json',
          ]
        : []),
    ]
    if (withData) {
      const manifest=await get('data/files.json')
      const atlasFiles=await get('atlas/files.json')
      files.splice(files.findIndex(p=>p.startsWith('data/')))
      files.push('data/files.json',...manifest.map(name=>'data/'+name))
      files.push('atlas/files.json',...atlasFiles.map(x=>'atlas/'+x))
      files.push(...['chaos-score.json', 'chaos-pairs.csv.gz', 'chaos-latest.bin', 'chaos-2024091000.bin', 'chaos-2024092600.bin', 'chaos-2024122600.bin', 'chaos-2025031400.bin', 'chaos-2025040200.bin', 'chaos-2025040400.bin', 'chaos-2025070300.bin', 'chaos-2025070500.bin', 'replay-2025031400.json', 'replay-2025040200.json', 'replay-2025040400.json', 'replay-2025070300.json', 'replay-2025070500.json','pilot-areas.json','pilot-context.json','pilot-score.json','pilot-latest.json','pilot-ledger.csv.gz','replay-2024091000.json','replay-2024092600.json','replay-2024122600.json'].map(x=>'foresight/'+x))
      const future=await get('foresight/index.json')
      if(future.countyFile)files.push('foresight/'+future.countyFile)
      files.push('foresight/index.json','foresight/crime.json','foresight/state-crime.csv','foresight/services.json','foresight/streams.json','foresight/flood-replay.gz','foresight/road-replay.gz',...future.ledger.map(f=>'foresight/'+f))
      const rec=await get('recovery/index.json')
      files.push(...['index.json','field.json','places.bin',rec.features,...Object.values(rec.power)].map(x=>'recovery/'+x))
      const hindex=await get('history/index.json')
      files.push('history/index.json',...hindex.days.flatMap(d=>d.parts.map(n=>'history/'+n)))
      for (const [key] of usDefs) {
        if(!await fetch("data/us/"+key+".json",{method:"HEAD"}).then(r=>r.ok && r.headers.get("content-type")?.includes("json")).catch(()=>false))continue
        const meta=await get('data/us/'+key+'.json')
        files.push('data/us/'+key+'.json',...[...meta.index,...meta.parts].map(([file])=>'data/us/'+file))
      }
    }
    const archive = {}
    for(let i=0;i<files.length;i+=6)await Promise.all(
      files.slice(i,i+6).map(async (path) => {
        let res = await window.ageRawFetch(path)
        if (!res.ok) throw Error(path)
        archive[path] = [new Uint8Array(await res.arrayBuffer()),{level:path.startsWith('data/us/') ? 0 : 4}]
      }),
    )
    const bytes = fflate.zipSync(archive, { level: 4 })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }))
    a.download = withData ? 'Omniscope-Cloudflare.zip' : 'Omniscope-Theme.zip'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 3000)
    b.textContent = 'ZIP ready'
  } catch {
    b.textContent = 'Download failed. Retry'
  } finally {
    setTimeout(() => {
      b.disabled = false
      b.textContent = label
    }, 2000)
  }
}
function displaySettings() {
  show(
    'Display settings · Omniscope 7.1',
    Object.entries({
      atmosphere: 'Atmospheric glow',
      reverseDragY: 'Reverse vertical dragging',
      borders: 'Country outlines on globe',
      labels: 'City labels on globe and aerial',
      orbits: 'Satellite orbits',
      cables: 'Submarine cable routes',
      glow: 'Pulse alert markers',
    })
      .map(([k, v]) => sw(prefs[k], v, 'data-pref="' + k + '"'))
      .join('') +
      '<p class="section">Times pair UTC with Gallatin, Tennessee (CST or CDT). By default, the globe and map follow your drag. Scroll or pinch in to enter the map. Zoom back out to return to the globe. Press F to hide panels, / to search and Esc to close.</p><div class="note">Clusters count located reports. Points mode samples nearby dots. Density shows relative concentration. Zoom in for more detail. Satellite tracks are calculated from archived orbital elements. The timeline replays records by timestamp, without interpolating vessel or aircraft positions.</div><h3 class="section">Cloudflare export</h3><p class="note">The full site includes this snapshot. Use the theme alone with a fresh Omniscope data folder.</p><div class="bar">' +
      btn('exportSite', 'Download', 'Full site') +
      btn('exportTheme', 'Download', 'Theme only') +
      '</div><a class="btn" href="assets/credits.txt" target="_blank">Map credits</a>',
  )
  $('#exportSite').onclick = (e) => downloadBundle(true, e.currentTarget)
  $('#exportTheme').onclick = (e) => downloadBundle(false, e.currentTarget)
  $$('[data-pref]').forEach(
    (b) =>
      (b.onclick = () => {
        let k = b.dataset.pref
        prefs[k] = !prefs[k]
        b.setAttribute('aria-checked', prefs[k])
        write('prefs', prefs)
        draw()
      }),
  )
}
$('#settings').onclick = displaySettings
function layerSettings() {
  show(
    'Layer settings',
    '<div class="bar">' +
      btn('openBound', 'Map', 'Boundaries') +
      btn('enable', 'Eye', 'All on') +
      btn('disable', 'EyeOff', 'All off') +
      btn('browseSat', 'Satellite', 'Satellite catalog') +
      '</div><label class="row">Minimum severity <input id="minimum" type="range" min="0" max="10" value="' +
      minimum +
      '"><b>' +
      minimum +
      '</b></label><div class="row"><span>Area filter</span><select id="km" aria-label="Radius around map center"><option value="0">Worldwide</option>' +
      [50, 250, 500, 1000]
        .map(
          (d) =>
            '<option value="' +
            d +
            '" ' +
            (zone?.km === d ? 'selected' : '') +
            '>' +
            d +
            ' km</option>',
        )
        .join('') +
      '</select></div><div class="note" id="zoneDesc">' +
      (zone
        ? 'Centered on ' + coord(zone.lat, zone.lon)
        : 'Choose a radius around the current map center. Pan first to change the center.') +
      '</div><p class="note">Choose which records appear within each layer. Satellite positions are independent of severity.</p>' +
      types
        .map((t, i) =>
          i === satIdx()
            ? ''
            : '<h3 class="section" style="color:' +
              t.c +
              '">' +
              t.name +
              '</h3>' +
              cats
                .filter((k) => k[1] === i)
                .map(([k]) =>
                  sw(!disabled.has(k), pretty(k), 'data-cat="' + esc(k) + '"'),
                )
                .join(''),
        )
        .join(''),
  )
  $('#km').onchange = (e) => {
    zone = +e.target.value ? { lat, lon, km: +e.target.value } : null
    $('#zoneDesc').textContent = zone
      ? 'Centered on ' + coord(lat, lon)
      : 'Worldwide'
    refresh()
  }
  $('#openBound').onclick = boundaryOptions
  $('#minimum').oninput = (e) => {
    minimum = +e.target.value
    e.target.nextElementSibling.textContent = minimum
    refresh()
  }
  $('#browseSat').onclick = () => catalog('sat')
  for (let a of ['enable', 'disable'])
    $('#' + a).onclick = () => {
      types.forEach((t) => (t.on = a === 'enable'))
      if(types===publicTypes&&!!extraOn.gauges!==(a==='enable'))$('#lyr-gauges').click()
      disabled.clear()
      minimum = 0
      zone = null
      refresh()
      closePanel()
    }
  $$('[data-cat]').forEach(
    (b) =>
      (b.onclick = () => {
        let k = b.dataset.cat
        if (disabled.has(k)) {
          disabled.delete(k)
          const family=types[cats.find((c) => c[0] === k)[1]]
          if(family===gaugesLive&&!extraOn.gauges)$('#lyr-gauges').click()
          family.on=true
        } else disabled.add(k)
        b.setAttribute('aria-checked', !disabled.has(k))
        refresh()
      }),
  )
}
$('#custom').onclick = layerSettings
$('#cellTowers').onclick = () => {
  cellOn = !cellOn
  $('#cellTowers').setAttribute('aria-checked', cellOn)
  drawPoints()
}
$('#powerOutages').onclick = async () => {
  powerOn = !powerOn
  $('#powerOutages').setAttribute('aria-checked', powerOn)
  if (powerOn && !outages.length) {
    $('#powerCount').textContent = '…'
    try {
      // MassOutage snapshot first (fuller coverage), ODIN fallback
      let snap = await (await fetch('data/power-outages.json')).json()
      if (snap.events?.length) {
        const totals=new Map()
        for(const e of snap.events){
          const fips=String(e.props?.fips||e.id.replace(/^massoutage-/,'' )).padStart(5,'0')
          if(!/^\d{5}$/.test(fips)||!Number.isFinite(e.props.customers_out)||e.props.customers_out<0)continue
          const ts=e.ts||snap.generated
          if(!totals.has(fips)||ts>totals.get(fips).ts)totals.set(fips,{...e,k:7,snapshotTime:true,ts,fips})
        }
        outages = [...totals.values()]
        outages.forEach((e) => idmap.set(e.id, e))
        $('#powerCount').textContent = num(outages.reduce((s,e)=>s+e.props.customers_out,0))
        $('#powerOutages').title =
          'Nationwide power outages by county (MassOutage.com)'
        drawPoints()
        return
      }
      throw new Error('empty snapshot')
    } catch {}
    try {
      let d = await (
        await fetch(
          'https://ornl.opendatasoft.com/api/explore/v2.1/catalog/datasets/odin-real-time-outages-county/exports/geojson?where=metersaffected>=25&select=county,state,metersaffected,cause,name,reportedstarttime',
        )
      ).json()
      outages = (d.features || [])
        .map((f) => {
          let pts = []
          let walk = (a) =>
            Array.isArray(a[0]) ? a.forEach(walk) : pts.push(a)
          walk(f.geometry?.coordinates || [])
          if (!pts.length) return null
          let lon = pts.reduce((s, p) => s + p[0], 0) / pts.length,
            lat = pts.reduce((s, p) => s + p[1], 0) / pts.length,
            p = f.properties
          return {
            id: 'odin-' + p.state + p.county + p.name,
            title:
              p.county +
              ' County, ' +
              p.state +
              ' — ' +
              num(p.metersaffected) +
              ' customers out',
            category: 'power_outage',
            source: 'DOE/ORNL ODIN',
            lat,
            lon,
            severity: Math.min(10, 3 + Math.log10(p.metersaffected + 1) * 2),
            ts: Date.parse(p.reportedstarttime) / 1000 || 0,
            props: {
              utility: (p.name || '').replace(/,\d+$/, ''),
              cause: p.cause || 'Not reported',
              customers_out: p.metersaffected,
            },
            k: 7,
          }
        })
        .filter(Boolean)
      outages.forEach((e) => idmap.set(e.id, e))
      $('#powerCount').textContent = num(outages.length)+' incidents'
    } catch {
      $('#powerCount').textContent = 'err'
    }
  }
  drawPoints()
}
document.addEventListener('click', (e) => {
  let b = e.target.closest('button')
  if (!b) return
  let d = b.dataset
  if (d.id && idmap.has(d.id)) detail(idmap.get(d.id))
  if (d.layer) {
    if (selected?.k === +d.layer) selected = null
    let t = types[d.layer]
    t.on = !t.on
    b.setAttribute('aria-checked', t.on)
    refresh(false)
  }
  if (d.range && !HIST.active) {
    pause()
    selected = null
    span = +d.range
    portion = 1
    $$('[data-range]').forEach((a) => a.classList.toggle('chosen', a === b))
    refresh()
  }
  if (d.feed) feedMode(d.feed)
  if (d.screen) {
    if (d.screen === 'globe') {
      closePanel()
      reset()
    } else if (d.screen === 'analysis') MON.open()
    else if (d.screen === 'history') HIST.open()
    else if (d.screen === 'area') location.href = flat ? 'area.html?lat='+lat+'&lon='+lon+'&z='+level : 'area.html'
    else if (d.screen === 'plan') location.href = 'planning.html'
    else if (d.screen === 'recovery') location.href = 'recovery.html'
    else if (d.screen === 'foresight') Pilot861.open()
    else if (d.screen === 'crimeForecast') SIX.open(6)
    else if (d.screen === 'topics') intelligence()
    else if (['feeds', 'space'].includes(d.screen))
      openHub(d.screen === 'space' ? 'space' : 'local')
    else if (d.screen === 'intel' && topicMode) topicMode.back()
    else catalog(d.screen)
  }
})
function distance(a, b) {
  let p =
    Math.sin(((a.lat - b.lat) * R) / 2) ** 2 +
    Math.cos(a.lat * R) *
      Math.cos(b.lat * R) *
      Math.sin(((a.lon - b.lon) * R) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(Math.min(1, p)))
}
const stat = (n, s) => '<div class="stat"><b>' + num(n) + '</b>' + s + '</div>'
const value = (v) =>
  typeof v === 'object'
    ? JSON.stringify(v)
    : typeof v === 'boolean'
      ? v
        ? 'Yes'
        : 'No'
      : String(v)
function detail(e, back) {
  if(e.fips&&e.category==='power_outage'&&window.Atlas81){National.load('counties').then(d=>{const r=d.find(x=>x[0]===e.fips);Atlas81.county({id:e.fips,name:r?.[1]||e.fips,state:r?.[2]||'US'})});return}
  if(e.atlasClick){$('#tip').hidden=true;return e.atlasClick()}
  if(e.category==='river_gauge'&&e.props?.site&&window.Atlas81){
    const id=e.props.site
    National.load('usgs.bin').then(d=>Atlas81.station({x:e.lon,y:e.lat,id,name:e.title,obs:d[id]?.[2]||{}})).catch(()=>notice('Measurements unavailable'))
    return
  }
  if (e.part != null && !e.props) {
    if (e.pendingFull) return
    e.pendingFull=true
    const previous=$('#body').firstChild
    fullNational(e).then(full=>{
      delete full.pendingFull
      Object.assign(e,full)
      if ($('#body').firstChild===previous) detail(e,back)
    }).catch(()=>notice('Unable to verify the inventory record. Please retry.'))
      .finally(()=>delete e.pendingFull)
    return
  }
  $('#tip').hidden = true
  const cam = e.category === 'camera',
    sat = e.category === 'satellite',
    src = cam ? 'Public camera' : sat ? 'Satellite' : 'Event details'
  if (sat) projectSat(e, now)
  const mapped = Number.isFinite(e.lat) && Number.isFinite(e.lon)
  const broadArea=!cam&&!sat&&REPORTS.broad(e)
  const intro = sat
    ? row('NORAD ID', e.norad) +
      row('Group', pretty(e.group)) +
      row('Height', num(Math.round(e.alt)) + ' km') +
      row('Orbital period', (TAU / e.rec.no).toFixed(1) + ' min') +
      row('Computed for', both(now, true))
    : cam
      ? row('Operator', e.operator) + row('Area', e.place || e.city + ' · ' + country(e))
      : ''
  const attrs = Object.entries(cam||sat?e.props||{}:{}).filter(
    ([k, v]) => v != null && v !== '' && k !== 'source_name',
  )
  const imgURL =
    cam && /^https:\/\//.test(e.stream_url) ? esc(e.stream_url) : ''
  if(!cam&&!sat){
    show('Omniscope · Report',REPORTS.html(e,!!back),true)
    REPORTS.bind(e)
    if(mapped && typeof nearbyPanel==='function'){
      const host=document.createElement('div')
      $('#copyStatus67').after(host)
      nearbyPanel(host,e,()=>detail(e,back),broadArea)
    }
  }else show(
    src,
    (back
      ? '<div class="bar">' +
        btn('back', 'ChevronLeft', 'Back to results') +
        '</div>'
      : '') +
      '<div style="color:' +
      (eventStyle(e)?.c || '#42dcff') +
      ';display:flex;align-items:center;gap:8px;font-size:13px">' +
      svg(eventStyle(e)?.icon || 'Video') +
      esc(tags[e.category] || pretty(e.category)) +
      '</div><p class="lead">' +
      esc(clean(e)) +
      '</p>' +
      (e.webSource ? '<p class="note">USGS periodic imagery · Last reported observation '+esc(e.observed || 'unknown')+' · Image may be stale. <a target="_blank" rel="noreferrer" href="'+esc(e.webSource)+'">USGS station ↗</a></p>' : '') +
      (imgURL
        ? '<img class="cam" id="camImage" referrerpolicy="no-referrer" alt="Camera from ' +
          esc(e.operator) +
          '"><div class="note" id="camMsg">Requesting an image from the operator…</div><div class="bar">' +
          btn('reloadCam', 'RefreshCw', 'Refresh') +
          (back?.nextView?btn('nextView812','ChevronRight','Next camera'):'') +
          '<a class="btn" target="_blank" rel="noreferrer" href="' +
          imgURL +
          '">Open source ' +
          svg('ExternalLink') +
          '</a></div>'
        : '') +
      '<div class="bar">' +
      (mapped ? btn('showMap', 'LocateFixed', 'Show on map', 'primary') : '') +
      btn(
        'bookmark',
        saved.has(e.id) ? 'BookmarkCheck' : 'Bookmark',
        saved.has(e.id) ? 'Saved' : 'Save',
      ) +
      '</div>' +
      intro +
      (mapped ? row('Coordinates', coord(e.lat, e.lon)) : '') +
      (attrs.length
        ? '<details><summary>Source fields</summary>' +
          attrs.map(([k, v]) => row(pretty(k), sourceTime(v))).join('') +
          '</details>'
        : '') +
      (mapped && !broadArea
        ? '<div class="bar">' +
          btn('around', 'Radar', 'Nearby events') +
          btn('nearCam', 'Video', 'Nearby cameras') +
          '<a class="btn" href="https://www.openstreetmap.org/?mlat=' +
          Number(e.lat) +
          '&mlon=' +
          Number(e.lon) +
          '#map=14/' +
          Number(e.lat) +
          '/' +
          Number(e.lon) +
          '" target="_blank" rel="noreferrer">Street map ' +
          svg('ExternalLink') +
          '</a></div>'
        : '') +
      (sat
        ? '<div class="note">Calculated from the archived two-line element set. Orbital paths show one revolution centered on the selected time.</div>'
        : ''),
  )
  if (back) $('#back').onclick = back
  if (imgURL) {
    if(back?.nextView)$('#nextView812').onclick=back.nextView
    const img = $('#camImage'),
      msg = $('#camMsg')
    let waiting
    const checkImage=()=>{
      clearTimeout(waiting)
      waiting=setTimeout(()=>{
        if(img.isConnected && !img.naturalWidth)msg.textContent='Still waiting on the operator. Try Open source or another nearby camera.'
      },10000)
    }
    checkImage()
    img.onerror = () => {
      clearTimeout(waiting)
      img.hidden = true
      msg.textContent =
        'No image returned. Try the operator’s source or another camera.'
    }
    img.onload = () => {
      clearTimeout(waiting)
      img.hidden = false
      msg.textContent =
        'Operator image. Capture time and availability vary by source.'
    }
    $('#reloadCam').onclick = () => {
      msg.textContent = 'Requesting an image from the operator…'
      checkImage()
      let u = new URL(e.stream_url)
      u.searchParams.set('t', Date.now())
      img.src = u.href
    }
    img.src = e.stream_url
  }
  $('#bookmark').onclick = () => {
    idmap.set(e.id,e)
    if (saved.has(e.id)) saved.delete(e.id)
    else saved.add(e.id)
    write('saved', [...saved])
    savePublicItems()
    set(
      '#bookmark',
      saved.has(e.id)
        ? svg('BookmarkCheck') + 'Saved'
        : svg('Bookmark') + 'Save',
    )
    renderFeed()
  }
  if (mapped) {
    $('#showMap').onclick = () => {
      closePanel()
      if(e.category==='power_outage'&&!e.historical&&!e.feed){
        if(!powerOn)$('#powerOutages').click()
        fly(e.lat,e.lon,7,loc(e),e);return
      }
      if(e.monitorLayer||e.overlay){
        const layer=e.monitorLayer||e.overlay
        MONITOR.enable(layer)
        if(!AGE[layer]?.length)loadExtra(layer).then(()=>drawPoints()).catch(()=>notice('Layer unavailable'))
        fly(e.lat,e.lon,broadArea?REPORTS.areaZoom(e):9,loc(e),e)
        return
      }
      if(e.historical){
        if(!HIST.active||!events.includes(e)||e.ts>now||!HIST.inTrail(e))
          HIST.start([e],e.ts-1800,e.ts+1,0,null)
        types[e.k].on=true;refresh();fly(e.lat,e.lon,broadArea?REPORTS.areaZoom(e):8,HIST.label(e.category),e);return
      }
      if (e.extra && topics[e.extra] && !events.includes(e)) {
        openTopicMap(e.extra, [e], () => browse(e.extra), e)
        return
      }
      if (topicMode && !events.includes(e) && !cam && !e.feed) changeMode(false)
      if(cam && !HIST.active && !extraOn.cameras)$('#lyr-cameras').click()
      if (sat && (liveMode || HIST.active)) changeMode(false)
      if (e.feed && !liveMode) changeMode(true)
      if (!e.feed && !sat && !cam && liveMode) changeMode(false)
      if (sat) {
        if (types[satIdx()]) types[satIdx()].on = true
        refresh()
      }
      fly(
        e.lat,
        e.lon,
        broadArea ? REPORTS.areaZoom(e) : sat
          ? 1
          : cam
            ? 16
            : e.category === 'storm_track'
              ? 4
              : e.category === 'marine_alert'
                ? 6
                : 9,
        broadArea ? loc(e) : cam ? e.city : sat ? e.name : country(e) || 'Selected event',
        e,
      )
    }
    if(broadArea)return
    $('#around').onclick = () => catalog('intel', e)
    $('#nearCam').onclick = () => catalog('cams', e)
  }
}
function saveJSON(list) {
  const blob = new Blob(
    [JSON.stringify(list.map(({ q, k, rec, ...item }) => item))],
    { type: 'application/json' },
  )
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'Omniscope-' + iso(until).slice(0, 10) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
window.liveFeedTabs=(active)=>'<div class="camRadioToggle liveFeedTabs" role="tablist" aria-label="Live Feeds">'+
 [['text','Text'],['cameras','Cameras'],['radio','Radio']].map(([k,label])=>'<button data-live-tab="'+k+'" role="tab" aria-selected="'+(k===active)+'"'+(k===active?' class="chosen"':'')+'>'+label+'</button>').join('')+'</div>';
window.wireLiveFeedTabs=()=>{document.querySelectorAll('[data-live-tab]').forEach(b=>b.onclick=()=>{let k=b.dataset.liveTab;if(k==='text')openHub('local');else if(k==='cameras')catalog('cams');else window.OMNI_RADIO.open();});};
function catalog(mode, near, initial = {}) {
  let cam = mode === 'cams',
    sat = mode === 'sat',
    src = mode === 'sources',
    intel = mode === 'intel'
  let list = cam ? cams : sat ? sats : src ? sources : events
  let field = cam ? 'source_id' : sat ? 'group' : src ? 'state' : 'category'
  let groups = [...new Set(list.map((e) => e[field]))].sort(),
    label = cam ? 'operators' : sat ? 'groups' : src ? 'states' : 'categories'
  const ctr = near ? { lat: near.lat, lon: near.lon } : null
  let view = initial.view || 'all',
    offset = initial.offset || 0,
    filtered,
    distances,
    per = 10
  if (near)
    list = list.filter((e) => Number.isFinite(e.lat) && Number.isFinite(e.lon))
  if (near) distances = new Map(list.map((e) => [e.id, distance(e, ctr)]))
  let title = near
    ? cam
      ? 'Nearest cameras'
      : 'Nearest events'
    : cam
      ? 'Live feeds'
      : sat
        ? 'Satellite catalog'
        : src
          ? 'Data sources'
          : liveMode
            ? 'Live intelligence'
            : 'Intelligence archive'
  let top = src
    ? stat(list.length, 'Collectors') +
      stat(list.filter((x) => x.state === 'OK').length, 'Reporting') +
      stat(list.filter((x) => x.state === 'ERROR').length, 'Errors')
    : intel
      ? stat(events.length, liveMode ? 'Live records' : 'Archive records') +
        stat(events.filter((e) => e.severity >= 7).length, 'Severity 7+') +
        stat(cats.length, 'Categories')
      : sat
        ? stat(sats.length, 'Satellites') + stat(sats.filter(e=>e.accessible).length, 'Data-accessible (green)') + stat(groups.length, 'Groups')
        : stat(cams.length, 'Public cameras') +
          stat(groups.length, 'Operators') +
          stat(new Set(cams.map((e) => e.city)).size, 'City labels')
  let description = src
    ? 'Archived collector status at ' +
      both(archiveTime, true) +
      '. A healthy collector can have no matching records in this export.'
    : intel
      ? liveMode
        ? 'Latest downloaded records from enabled map feeds. Some area alerts have no coordinates. Map selection uses your layers, time and filters.'
        : 'All timestamped records from the snapshot, including scheduled notices. Select Map selection to use the current filters and replay time.'
      : cam
        ? 'Select a camera to request an image directly from its operator. Availability varies.'
        : 'Positions at ' +
          both(now, true) +
          ', calculated from orbital elements'+(orbitDate?' archived '+both(orbitDate,true):'')+'. Estimates become less reliable as the elements age.'
  show(
    title,
    (cam ? window.liveFeedTabs('cameras') + '<button class="btn" data-directory>US webcam directory ↗</button>' : '') +
      '<div class="bar">' +
      top +
      '</div><p class="note">' +
      (near
        ? 'Sorted by distance from ' + esc(coord(near.lat, near.lon)) + '. '
        : '') +
      description +
      '</p>' +
      '<div class="bar"><input id="q" type="search" placeholder="' +
      (cam
        ? 'Search by city or road'
        : sat
          ? 'Name or NORAD ID'
          : src
            ? 'Find a collector'
            : 'Search reports, countries, sources') +
      '" aria-label="Search results"><select id="group" aria-label="Filter by group"><option value="">All ' +
      label +
      '</option>' +
      groups
        .map(
          (k) =>
            '<option value="' + esc(k) + '">' + esc(pretty(k)) + '</option>',
        )
        .join('') +
      '</select>' +
      (intel
        ? '<select id="scope" aria-label="Filter events"><option value="all">All records</option><option value="map">Map selection</option><option value="high">Severity 7+</option><option value="news">News &amp; media</option><option value="saved">Saved events</option></select>'
        : '') +
      '</div>' +
      '<div class="bar"><span class="note" id="n" style="margin:0 auto 0 0"></span>' +
      (intel
        ? btn('chart', 'ChartColumn', 'Breakdown') +
          btn('dl', 'Download', 'Export JSON')
        : '') +
      (cam ? btn('wall', 'Grid2x2', 'Camera wall') : '') +
      '</div><div id="out"></div><div class="pager"></div>',
    true,
  )
  if(cam){
    window.wireLiveFeedTabs()
    const wall=$('#wall')
    wall.reloadCatalog=()=>{if($('#wall')===wall)catalog(mode,near,snapshot())}
  }
  if(intel)$('#dl').reloadCatalog=()=>{if($('#dl')?.reloadCatalog)catalog(mode,near,snapshot())}
  $('#group').value = initial.group || ''
  $('#q').value = initial.q || ''
  if (intel && liveMode) $('#scope option[value=news]')?.remove()
  if (intel) $('#scope').value = view
  function snapshot() {
    return { view, offset, group: $('#group').value, q: $('#q').value }
  }
  function paint() {
    let q = $('#q').value.toLowerCase().trim(),
      group = $('#group').value
    if (intel) view = $('#scope').value
    filtered = (view === 'map' ? visible : list).filter(
      (e) =>
        (!group || e[field] === group) &&
        (!near || e.id !== near.id) &&
        (view !== 'high' || e.severity >= 7) &&
        (view !== 'news' || e.domain === 'MEDIA') &&
        (view !== 'saved' || saved.has(e.id)) &&
        (!q ||
          (src
            ? (e.name + ' ' + e.id + ' ' + e.domain).toLowerCase()
            : sat
              ? e.q + ' ' + e.norad
              : e.q
          ).includes(q)),
    )
    if (near) filtered.sort((a, b) => distances.get(a.id) - distances.get(b.id))
    let shown = filtered.slice(offset, offset + per)
    if (sat) shown.forEach((e) => projectSat(e, now))
    set('#n', num(filtered.length) + ' matches')
    if (intel) {
      $('#dl').disabled = $('#chart').disabled = !filtered.length
    }
    if (cam) $('#wall').disabled = !filtered.length
    set(
      '#out',
      shown.length
        ? shown
            .map((e) =>
              src
                ? '<details><summary>' +
                  esc(e.name) +
                  '<span style="color:' +
                  (e.state === 'OK' ? '#2ee6bf' : '#ffbf68') +
                  '">' +
                  esc(pretty(e.state)) +
                  '</span></summary><p>' +
                  esc(e.description) +
                  '</p>' +
                  row(
                    'Last run',
                    e.last_run ? both(e.last_run, true) : 'None',
                  ) +
                  row('Last count', num(e.last_count)) +
                  row('Errors', num(e.errors)) +
                  '</details>'
                : (near
                    ? '<div class="small">' +
                      distances.get(e.id).toFixed(1) +
                      ' km</div>'
                    : '') + item(e),
            )
            .join('')
        : empty('No matches. Try another search or filter.'),
    )
    $$('#out [data-id]').forEach(
      (b) =>
        (b.onclick = (ev) => {
          ev.stopPropagation()
          let s = snapshot()
          detail(
            shown.find((x) => String(x.id) === b.dataset.id),
            () => catalog(mode, near, s),
          )
        }),
    )
    set(
      '.pager',
      btn('prev', 'ChevronLeft', 'Previous') +
        '<span>' +
        (shown.length
          ? num(offset + 1) + '–' + num(offset + shown.length)
          : '0') +
        ' of ' +
        num(filtered.length) +
        '</span>' +
        btn('next', 'ChevronRight', 'Next'),
    )
    $('#prev').disabled = !offset
    $('#next').disabled = offset + per >= filtered.length
    $('#prev').onclick = () => {
      offset -= per
      paint()
      $('#body').scrollTop = 0
    }
    $('#next').onclick = () => {
      offset += per
      paint()
      $('#body').scrollTop = 0
    }
  }
  $('#q').oninput = $('#group').onchange = () => {
    offset = 0
    paint()
  }
  if (intel) {
    $('#scope').onchange = $('#q').oninput
    $('#dl').onclick = () => filtered[0]?.part!=null ? exportNational(filtered,$('#dl')) : saveJSON(filtered)
    $('#chart').onclick = () => {
      let grouped = new Map(),
        s = snapshot()
      for (let e of filtered)
        grouped.set(e.category, (grouped.get(e.category) || 0) + 1)
      let rank = Array.from(grouped).sort((a, b) => b[1] - a[1])
      show(
        'Event breakdown',
        '<div class="bar">' +
          btn('back', 'ChevronLeft', 'Results') +
          '<span class="note">' +
          num(filtered.length) +
          ' records</span></div>' +
          rank
            .map(
              ([k, n]) =>
                '<button class="opt" data-kind="' +
                esc(k) +
                '"><span>' +
                esc(pretty(k)) +
                '</span><span style="width:35%;background:#ffffff0a;border-radius:4px"><b style="display:block;border-radius:4px;background:var(--cyan);height:6px;width:' +
                (n / rank[0][1]) * 100 +
                '%"></b></span>' +
                num(n) +
                '</button>',
            )
            .join(''),
      )
      $('#back').onclick = () => catalog(mode, near, s)
      $$('[data-kind]').forEach(
        (b) =>
          (b.onclick = () =>
            catalog(mode, near, { ...s, offset: 0, group: b.dataset.kind })),
      )
    }
  }
  if (cam)
    $('#wall').onclick = () => {
      let s = snapshot(),
        shown = filtered.slice(offset, offset + 6)
      show(
        'Camera wall',
        '<div class="bar">' +
          btn('back', 'ChevronLeft', 'Results') +
          btn('rewall', 'RefreshCw', 'Refresh images') +
          '</div><div class="wall">' +
          shown
            .map(
              (e) =>
                '<button data-id="' +
                esc(e.id) +
                '"><img referrerpolicy="no-referrer" alt="Image unavailable"><span>' +
                esc((e.place || e.city) + ' · ' + e.name) +
                '</span></button>',
            )
            .join('') +
          '</div><p class="note">Images from the selected operators. Open a camera to see its source.</p>',
        true,
      )
      $('#back').onclick = () => catalog(mode, near, s)
      $('#rewall').onclick = () =>
        $$('.wall img').forEach((im, i) => {
          if (shown[i].stream_url?.startsWith('https://')) {
            let u = new URL(shown[i].stream_url)
            u.searchParams.set('t', Date.now())
            im.src = u.href
          }
        })
      $('#rewall').click()
    }
  paint()
}
let cityList = []
get('assets/cities.json')
  .then((list) => {
    cityList = list
  })
  .catch(() => {})
function searchBox(placeOnly = false) {
  preparePlaceSearch()
  show(
    placeOnly ? 'Quick locations' : 'Search Omniscope',
    '<div class="bar"><input type="search" id="query" aria-label="Search" placeholder="' +
      (placeOnly
        ? 'City, county, state or coordinates'
        : 'Place, coordinates, event, satellite or camera') +
      '"></div><div id="matches"></div>',
  )
  let query = $('#query')
  if(!placeOnly){
    query.parentElement.insertAdjacentHTML('afterend','<div class="a81"><div class="ax"><button id="qWat">Search waterways</button><button id="qGen">Search plants</button></div></div>')
    $('#qWat').onclick=()=>Atlas81.water(query.value)
    $('#qGen').onclick=()=>Atlas81.directory(query.value)
  }
  query.focus()
  query.oninput = () => {
    let q = query.value.trim().toLowerCase(),
      res = areas
        .filter((a) => a[0].toLowerCase().includes(q))
        .slice(0, q ? 6 : 10)
    if (q.length >= 2 && res.length < 6) {
      for (let a of cityList) {
        if (
          !a[0].toLowerCase().startsWith(q) &&
          !a[3].toLowerCase().startsWith(q)
        )
          continue
        if (
          res.some((b) => Math.abs(b[1] - a[1]) + Math.abs(b[2] - a[2]) < 0.15)
        )
          continue
        res.push(a)
        if (res.length >= 6) break
      }
    }
    if (q.length >= 2) {
      const extra = findBounds(q)
      res = [
        ...extra.filter((a) => a[0].toLowerCase().split(',')[0] === q),
        ...res,
        ...extra,
      ]
        .filter((a, i, all) => all.findIndex((b) => b[0] === a[0]) === i)
        .slice(0, 10)
    }
    let ll = q
      .split(',')
      .filter((x) => x.trim())
      .map(Number)
    if (
      q.split(',').length === 2 &&
      ll.length === 2 &&
      Math.abs(ll[0]) <= 90 &&
      Math.abs(ll[1]) <= 180
    )
      res.unshift([coord(...ll), ...ll])
    let html = !q ? '<h3>Quick locations</h3>' : ''
    html += res
      .map(
        ([name, a, b], i) =>
          '<button class="opt" data-area="' +
          i +
          '">' +
          svg('MapPin') +
          '<span style="flex:1">' +
          esc(name) +
          '</span><small>' +
          coord(a, b) +
          '</small></button>',
      )
      .join('')
    if (q && !placeOnly)
      for (let [title, list, mode] of [
        ['Events', events, 'intel'],
        ['Satellites', sats, 'sat'],
        ['Cameras', cams, 'cams'],
      ]) {
        let matches = list.filter(
          (e) => e.q.includes(q) || (e.norad && String(e.norad).includes(q)),
        )
        if (!matches.length) continue
        if (mode === 'sat')
          matches.slice(0, 3).forEach((e) => projectSat(e, now))
        html +=
          '<button class="opt" data-results="' +
          mode +
          '">' +
          title +
          ' · ' +
          num(matches.length) +
          svg('ChevronRight') +
          '</button>' +
          matches.slice(0, 3).map(item).join('')
      }
    set(
      '#matches',
      html ||
        empty('No matches. Try a country, city preset or decimal coordinates.'),
    )
    $$('[data-area]').forEach(
      (b) =>
        (b.onclick = () => {
          let [name, a, l] = res[b.dataset.area]
          closePanel()
          fly(
            a,
            l,
            res[b.dataset.area][4] ||
              (name === 'Tennessee'
                ? 7
                : ll.length === 2 && name === coord(...ll)
                  ? 15
                  : 11),
            name,
          )
        }),
    )
    $$('[data-results]').forEach(
      (b) => (b.onclick = () => catalog(b.dataset.results, null, { q })),
    )
  }
  query.onkeydown = (e) => {
    if (e.key === 'Enter') $('#matches button')?.click()
  }
  query.oninput()
}
$('#search').onclick = () => searchBox()
$('#regions').onclick = () => searchBox(true)
$('#menu').onclick = () =>
  show(
    'Omniscope',
    '<a href="pulse.html" class="opt">Pulse</a><a href="diplomat.html" class="opt">Diplomat</a>' +
    $$('#nav button')
      .map(
        (b) =>
          '<button class="opt" data-screen="' +
          b.dataset.screen +
          '">' +
          b.innerHTML +
          '</button>',
      )
      .join('') +
      '<button class="opt" data-screen="analysis">'+svg('Activity')+'Analysis</button>' +
      '<button class="opt" data-screen="sat">' +
      svg('Satellite') +
      'Satellites</button>',
  )
