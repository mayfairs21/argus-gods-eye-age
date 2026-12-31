'use strict'
const archiveTypes = types,
  publicTypes = [
    ['Satellites & Footprints', 'Satellite', '#bb95ff', 'satellite'],
    ['Fire reports', 'Flame', '#ff984e', 'prescribed_fire fire_report'],
    [
      'Natural hazards',
      'Mountain',
      '#d998ff',
      'natural_event sea_ice volcano',
    ],
    [
      'River gauges',
      'Waves',
      '#2ee6bf',
      'river_usgswater river_temp river_waterp river_discharge marine_alert',
    ],
    ['Earthquakes','Activity','#ff5b78','earthquake'],
    ['Storm tracks','CloudLightning','#ccacff','storm_track'],
    ['Weather alerts','TriangleAlert','#ffbd68','weather_alert'],
  ].map(([name, icon, c, keys]) => ({
    name,
    icon,
    c,
    keys: keys.split(' '),
    on: false,
  }))
const gaugesLive=publicTypes.find(t=>t.keys.includes('river_usgswater'))
Object.assign(tags, {
  river_usgswater: 'Gauge height',
  river_temp: 'Water temperature',
  river_waterp: 'Precipitation',
  river_discharge: 'Streamflow',
  storm_track: 'Storm position',
  fire_report: 'Fire report',
  sea_ice: 'Sea ice',
})
let liveMode = false,
  archiveTime = 0,
  archiveList = [],
  geoData = { counties: {}, stations: {} },
  ready = false,
  auroraOn = false
const eventStyle = (e) => e.historical ? HIST.layers[e.k] : (e.feed ? publicTypes : archiveTypes)[e.k]
const blocked = new Set(read('mutedFeeds', [])),
  enabled = (k) => !blocked.has(k)
const allKeys = Object.keys(definitions),
  state = Object.fromEntries(
    allKeys.map((k) => [k, { stamp: 0, due: 0, failed: '', busy: false }]),
  )
const keysFor = (group) => allKeys.filter((k) => definitions[k][2] === group)
const product = (k) => (enabled(k) ? state[k].data : null)
const linkOut = (url, label) =>
  /^https:\/\//i.test(url || '')
    ? '<a class="outLink" target="_blank" rel="noopener noreferrer" href="' +
      esc(url) +
      '">' +
      esc(label) +
      svg('ExternalLink') +
      '</a>'
    : ''
function savePublicItems() {
  write(
    'savedPublic',
    [...saved].map((id) => idmap.get(id)).filter((e) => e?.historical || e?.feed || e?.extra || e?.monitorLayer || e?.overlay || e?.category==='power_outage')
      .map(({geom,q,...item})=>item),
  )
}
const activeGroups = new Set(['map', 'local', 'space', 'brief', 'coast'])
const reqQueue = []
let workers = 0,
  commitTimer = 0,
  redrawTimerHub = 0
function scheduleFeed(k, force = false) {
  const s = state[k]
  if (
    !enabled(k) ||
    s.busy ||
    !ready ||
    (!force && s.due > instant()) ||
    (force && s.last > instant() - 30)
  )
    return
  s.busy = true
  reqQueue.push(k)
  pump()
}
async function fetchOneJSON(url) {
  const controller = new AbortController(),
    timeout = setTimeout(() => controller.abort(), 22000)
  try {
    const r = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })
    if (!r.ok) throw Error('HTTP ' + r.status)
    return await r.json()
  } finally {
    clearTimeout(timeout)
  }
}
function pump() {
  while (workers < 5 && reqQueue.length) {
    const k = reqQueue.shift()
    workers++
    pull(k).finally(() => {
      workers--
      pump()
    })
  }
}
async function pull(k) {
  const s = state[k]
  try {
    if (!enabled(k)) return
    s.last = instant()
    const d = await fetchJSON(getURL(k)),
      parsed = normalize(k, d, geoData)
    if (!Array.isArray(parsed) && !Array.isArray(parsed?.points))
      throw Error('Invalid format')
    if (definitions[k][2] === 'map' || k === 'sumner')
      parsed.forEach((e) => (e.fetched = instant()))
    s.data = Array.isArray(parsed) && (definitions[k][2]==='map' || k==='sumner') ? distinctReports(parsed) : parsed
    s.failed = ''
    s.attempts = 0
    s.stamp = instant()
    s.due = s.stamp + definitions[k][1] * 60
  } catch (e) {
    s.failed = e.message?.startsWith('HTTP')
      ? e.message
      : e.name === 'AbortError'
        ? 'Timed out'
        : 'Unavailable'
    s.attempts = (s.attempts || 0) + 1
    s.due = instant() + Math.min(3600, 90 * 2 ** s.attempts)
    // Do not let an outdated alert or failed product masquerade as current.
    delete s.data
  } finally {
    s.busy = false
    updateHealth()
    if (definitions[k][2] === 'map' && !commitTimer)
      commitTimer = setTimeout(() => {
        commitTimer = 0
        commitPublic()
      }, 300)
    if (k === 'aurora' && auroraOn) drawPoints()
    updateOpenPane(k)
  }
}
function updateHealth() {
  MON.schedule()
  status812()
  const a = allKeys.filter(enabled),
    ok = a.filter((k) => product(k)),
    busy = a.some((k) => state[k].busy)
  AGE4.status()
  const b = $('#health')
  b.textContent = (busy ? 'Syncing ' : 'Feeds ') + ok.length + '/' + a.length
  b.classList.toggle('warn', !busy && a.length !== ok.length)
  b.title =
    'Open feed center · ' +
    ok.length +
    ' products received, including empty results'
}
function pollPublic(force = false) {
  if (!ready || document.hidden || !navigator.onLine) return
  for (const k of allKeys)
    if (activeGroups.has(definitions[k][2])) scheduleFeed(k, force)
  updateHealth()
}
function commitPublic() {
  if(!ready||playing||portion!==1||topicMode||HIST.active)return
  if(!liveMode&&!waiting812)return
  const now812=Math.floor(instant())
  const current=keysFor('map').flatMap(k=>product(k)||[]).filter(e=>
    e?.category && Number.isFinite(e.ts) && (!e.props?.expires || stampUTC(e.props.expires)>now812)
    && (!e.category.startsWith('river_') || e.ts>now812-86400))
  const recent=current.some(e=>e.ts<=now812 && e.ts>=now812-86400)
  if(!liveMode){
    if(recent&&waiting812){waiting812=false;changeMode(true,true)}
    else status812()
    return
  }
  if(!recent && archiveList.length){
    waiting812=true
    changeMode(false,true)
    return
  }
  until = Math.floor(instant())
  for (const e of events) if (e.feed && !saved.has(e.id)) idmap.delete(e.id)
  events = current.map(bindEvent)
    .sort((a, b) => b.ts - a.ts)
  if (selected?.feed)
    selected = events.find((e) => e.id === selected.id) || null
  cats = [...new Map(events.map((e) => [e.category, e.k]))].sort()
  refresh()
}
function changeMode(on, temporary = false) {
  if(!temporary||on)waiting812=false
  MON.reset()
  HIST.leave()
  if (!ready) return
  topicMode = null
  document.body.classList.remove('topicMap')
  set('#topicBar', '')
  pause()
  liveMode = on
  document.body.classList.toggle('publicMode', on)
  $('#liveMode').setAttribute('aria-pressed', on)
  $('#archiveMode').setAttribute('aria-pressed', !on)
  $('#stamp').title = on
    ? 'Return to current reports'
    : 'Return to snapshot time'
  $('#stamp').setAttribute('aria-label', $('#stamp').title)
  if (!temporary) write('liveMode', on)
  selected = null
  portion = 1
  zone = null
  minimum = 0
  disabled.clear()
  feedLayer = -1
  types = on ? publicTypes : archiveTypes
  span = on ? 24 : 6
  $$('[data-range]').forEach((b) =>
    b.classList.toggle('chosen', Number(b.dataset.range) === span),
  )
  if (on) {commitPublic();if(!liveMode)return}
  else {
    events = archiveList
    until = archiveTime
    cats = [...new Map(events.map((e) => [e.category, e.k]))].sort()
    refresh()
  }
  AGE4.status()
  feedMode('high')
}
function startPublicFeeds() {
  archiveList = events
  archiveTime = until
  starter812()
  ready = true
  for (const e of read('savedPublic', [])){
    if(!e||!saved.has(e.id)||e.category==='airport_weather'||e.extra==='airports')continue
    if(e.feed)e.k=publicTypes.findIndex(t=>t.keys.includes(e.category))
    if(e.historical||e.feed||e.monitorLayer||e.overlay||e.category==='power_outage')idmap.set(e.id,e)
    else if(e.extra==='conflicts'){
      ROUTE.apply(e)
      e.extra='latest-'+e.category
      bindEvent(e)
    }else if(e.extra&&topics[e.extra])bindEvent(e)
  }
  changeMode(read('liveMode', true),true)
  Promise.race([get('assets/geocodes.json'),new Promise((_,reject)=>setTimeout(()=>reject(Error('Timeout')),6000))])
    .then((d) => (geoData = d))
    .catch(() => notice('County references unavailable'))
    .finally(() => pollPublic())
  setInterval(() => {
    if (!document.hidden) {
      pollPublic()
      commitPublic()
      if (flat && imagery[style]) paintTiles()
    }
  }, 60000)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      pollPublic()
      commitPublic()
    }
  })
}
$('#liveMode').onclick = () => {changeMode(true);pollPublic(true)}
$('#archiveMode').onclick = () => changeMode(false)
$('#stamp').addEventListener('click', () => commitPublic())
const imagery = {
  viirs: ['VIIRS_NOAA20_CorrectedReflectance_TrueColor', 9, 'VIIRS'],
  aqua: ['MODIS_Aqua_CorrectedReflectance_TrueColor', 9, 'Aqua'],
  east: ['GOES-East_ABI_GeoColor', 7, 'East'],
  west: ['GOES-West_ABI_GeoColor', 7, 'West'],
  ir: ['GOES-East_ABI_Band13_Clean_Infrared', 6, 'East IR'],
}
const frameDate = (key) => HIST.active ? (imagery[key][1]===9?iso(now).slice(0,10):iso(Math.floor(now/600)*600).slice(0,19)+'Z') :
  imagery[key][1] === 9
    ? iso(instant() - 86400).slice(0, 10)
    : iso(Math.floor(instant() / 600) * 600 - 7200).slice(0, 19) + 'Z'
function earthTile(key, z, x, y) {
  const [layer, n] = imagery[key]
  return (
    'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/' +
    layer +
    '/default/' +
    frameDate(key) +
    '/GoogleMapsCompatible_Level' +
    n +
    '/' +
    z +
    '/' +
    y +
    '/' +
    x +
    (n === 9 ? '.jpeg' : '.png')
  )
}
function imageCredit() {
  const stamp = frameDate(style)
  return (
    linkOut(
      'https://worldview.earthdata.nasa.gov/',
      'NASA GIBS · ' + imagery[style][2],
    ) +
    ' ' +
    (stamp.length === 10 ? stamp : both(stampUTC(stamp), true))
  )
}
function drawAurora(fast) {
  const d = product('aurora'),
    key = $('#auroraKey')
  key.hidden = !(auroraOn && d && liveMode && portion === 1)
  if (key.hidden) return
  key.textContent = 'Aurora · ' + both(d.time, true)
  if (fast) return
  ctx.save()
  const sizes = flat
    ? Math.max(1, world / 360)
    : Math.max(1, (radius * zoom * Math.PI) / 180)
  for (const [lon0, a, v] of d.points) {
    const [x, y, z] = proj(a, lon0 > 180 ? lon0 - 360 : lon0)
    if (z < 0.04 || x < 0 || x > width || y < 0 || y > height) continue
    ctx.fillStyle = v < 15 ? '#33faca' : v < 35 ? '#aaff50' : '#ff7a63'
    ctx.globalAlpha = Math.min(0.78, 0.06 + v / 70)
    const sz = Math.min(18, sizes * (flat ? 1 : 0.55))
    ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz)
  }
  ctx.restore()
}

const panes = {
  local: 'Gallatin',
  space: 'Space weather',
  streams: 'Data streams',
  coast: 'Coast',
  brief: 'Bulletins',
  tech: 'Tech',
  economy: 'Economy',
  world: 'World',
  us: 'US',
  sources: 'Sources',
}
let hubTab = 'local',
  bulletinTopic = '',
  bulletinText = '',
  stationId = read('tidalStation', '8518750'),
  lastSea = null
function openHub(tab = 'local') {
  if(tab==='streams')return STREAMS.open()
  hubTab = tab
  show(
    'Omniscope  /  Live feeds',
    window.liveFeedTabs('text') + '<div id="hubTabs">' +
      Object.entries(panes)
        .map(
          ([k, v]) =>
            '<button data-hub="' +
            k +
            '" aria-pressed="' +
            (k === tab) +
            '">' +
            v +
            '</button>',
        )
        .join('') +
      '</div><section id="publicPane"></section>',
    true,
  )
  window.wireLiveFeedTabs()
  $$('[data-hub]').forEach((b) => (b.onclick = () => openHub(b.dataset.hub)))
  refreshPane()
}
function updateOpenPane(k) {
  if (!$('#publicPane')) return
  if (hubTab === 'sources') {
    paintSources()
    return
  }
  if (hubTab === 'brief') {
    paintBulletins()
    return
  }
  if (
    definitions[k][2] !== hubTab &&
    !(hubTab === 'local' && definitions[k][2] === 'map')
  )
    return
  clearTimeout(redrawTimerHub)
  redrawTimerHub = setTimeout(() => {
    if ($('#publicPane') && !['brief', 'sources'].includes(hubTab))
      refreshPane()
  }, 180)
}
const unavailable = (k) =>
  !enabled(k)
    ? 'Paused'
    : state[k].failed ||
      (state[k].busy || !state[k].stamp ? 'Connecting…' : 'No reports')
const markTime = (ts) =>
  Number.isFinite(ts) ? '<small>' + esc(both(ts, true)) + '</small>' : ''
function miniChart(data, color = '#4adbc8') {
  const pts = data.map((x) => x.v).filter(Number.isFinite)
  if (pts.length < 2) return ''
  let min = Math.min(...pts),
    max = Math.max(...pts)
  const path = pts
    .map(
      (v, i) =>
        (i ? 'L' : 'M') +
        ((i * 300) / (pts.length - 1)).toFixed(2) +
        ' ' +
        (39 - ((v - min) * 35) / (max - min || 1)).toFixed(2),
    )
    .join(' ')
  return (
    '<svg class="spark" viewBox="0 0 300 44" preserveAspectRatio="none" aria-hidden="true"><path d="' +
    path +
    ' L300 44 L0 44 Z" fill="' +
    color +
    '" opacity=".11"/><path fill="none" stroke="' +
    color +
    '" stroke-width="1.8" vector-effect="non-scaling-stroke" d="' +
    path +
    '"/></svg>'
  )
}
const tileMetric = (label, val, stamp = '', body = '') =>
  '<article class="reading"><span>' +
  esc(label) +
  '</span><strong>' +
  esc(val) +
  '</strong>' +
  body +
  stamp +
  '</article>'
const mapAction = (key, icon, label) =>
  '<button class="btn" data-jump="' +
  key +
  '">' +
  svg(icon) +
  label +
  '</button>'
const smallHeading = (label) => '<h3 class="section">' + esc(label) + '</h3>'
function localPane() {
  const warnings = product('sumner'),
    daily = product('forecast') || [],
    hourly = (product('hourly') || [])
      .filter((e) => stampUTC(e.endTime) > instant())
      .slice(0, 24)
  const nearest = keysFor('map')
    .filter((k) => k in stationMeasures)
    .flatMap((k) => product(k) || [])
    .map((e) => [distance(e, { lat: 36.3884, lon: -86.4467 }), e])
    .sort((a, b) => a[0] - b[0])
    .slice(0, 6)
  return (
    '<div class="localHero"><div><span>GALLATIN &nbsp; / &nbsp; TENNESSEE</span><strong>' +
    esc(hourly[0]?.shortForecast || daily[0]?.shortForecast || 'Local forecast') +
    '</strong><div>NWS point forecast</div></div><div class="rightNow">' +
    esc(hourly.length ? hourly[0].temperature+'°'+hourly[0].temperatureUnit : '—') +
    '<br>' + esc(hourly[0]?.windSpeed || '') + '</div></div>' +
    '<div class="bar">' +
    mapAction('gallatin', 'MapPin', 'Gallatin') +
    mapAction('radar', 'Radar', 'Local radar') +
    mapAction('region', 'Waves', 'Nearby reports') +
    mapAction('east', 'Satellite', 'GOES East') +
    mapAction('point', 'Crosshair', 'U.S. map forecast') +
    '</div>' +
    '<div class="callout">' +
    svg('TriangleAlert') +
    '<div><b>NWS point alerts · ' +
    (warnings ? warnings.length : unavailable('sumner')) +
    '</b>' +
    markTime(warnings ? state.sumner.stamp : null) +
    (warnings || [])
      .map(
        (e) =>
          '<button class="opt" data-local-id="' +
          esc(e.id) +
          '">' +
          esc(e.title) +
          svg('ChevronRight') +
          '</button>',
      )
      .join('') +
    linkOut(
      'https://forecast.weather.gov/MapClick.php?lat=36.3884&lon=-86.4467',
      'Check official weather',
    ) +
    '</div></div>' +
    smallHeading('Next 24 hours') +
    (hourly.length
      ? '<div class="hours">' +
        hourly
          .map(
            (e) =>
              '<div>' +
              pairMarkup(stampUTC(e.startTime)) +
              '<b>' +
              esc(e.temperature) +
              '°' +
              esc(e.temperatureUnit) +
              '</b><em>' +
              svg('CloudRain') +
              esc(e.probabilityOfPrecipitation?.value ?? '—') +
              '%</em><span>' +
              esc(e.shortForecast) +
              '</span></div>',
          )
          .join('') +
        '</div>'
      : unavailable('hourly')) +
    smallHeading('Seven-day outlook') +
    (daily
      .map(
        (e) =>
          '<details><summary>' +
          esc(e.name) +
          ' · ' +
          esc(e.temperature) +
          '°' +
          esc(e.temperatureUnit) +
          ' · ' +
          esc(e.shortForecast) +
          '</summary><p>' +
          esc(e.detailedForecast) +
          '</p></details>',
      )
      .join('') || unavailable('forecast')) +
    smallHeading('Nearest Tennessee gauges') +
    (nearest
      .map(
        ([km, e]) =>
          '<button class="opt" data-gauge="' +
          esc(e.id) +
          '"><span>' +
          esc(e.title) +
          ' · ' +
          km.toFixed(1) +
          ' km<small>' +
          esc(e.city) +
          '</small></span>' +
          pairMarkup(e.ts) +
          '</button>',
      )
      .join('') || '<p>No recent readings received.</p>') +
    '<p>Gauge height uses each station’s own reference level. This dashboard may be delayed. Use official services for emergency alerts.</p>'
  )
}
function spacePane() {
  const scales = product('space'),
    a = product('aurora'),
    sun = product('sun'),
    kpfc = product('kpfc') || []
  const metrics = [
    ['kp', 'Planetary Kp · 7 days', ''],
    ['sw', 'Solar wind · 24h', ' km/s'],
    ['imf', 'Magnetic Bz · 24h', ' nT'],
    ['xray', 'X-rays · 6h', ' W/m²'],
    ['proton', 'Protons ≥10 MeV · 24h', ' pfu'],
  ]
  return (
    '<div class="bar">' +
    mapAction('aurora', 'Earth', auroraOn ? 'Hide aurora' : 'Map aurora') +
    linkOut('https://www.swpc.noaa.gov/', 'NOAA Space Weather') +
    '</div>' +
    '<div class="aurText"><i></i> Lower to higher aurora model values · ' +
    (a ? both(a.time, true) : unavailable('aurora')) +
    '</div>' +
    '<div class="readingGrid">' +
    (scales
      ?.map((e) => tileMetric(e.label, e.v + ' · ' + e.desc, markTime(e.ts)))
      .join('') || tileMetric('NOAA scales', unavailable('space'))) +
    metrics
      .map(([k, title, u]) => {
        const d = product(k) || [],
          p = d.at(-1)
        return tileMetric(
          title,
          p
            ? (k === 'xray' ? p.v.toExponential(2) : +p.v.toFixed(2)) + u
            : unavailable(k),
          markTime(p?.ts),
          miniChart(d),
        )
      })
      .join('') +
    tileMetric(
      'Next predicted Kp',
      kpfc[0]?.v ?? unavailable('kpfc'),
      markTime(kpfc[0]?.ts),
      miniChart(kpfc, '#bfa1ff'),
    ) +
    '</div>' +
    smallHeading('Solar regions') +
    (sun
      ?.map((r) =>
        row(
          'Region ' + r.region,
          r.number_spots + ' spots · ' + r.location + ' · ' + r.observed_date,
        ),
      )
      .join('') || unavailable('sun')) +
    smallHeading('Recent X-ray flare peaks') +
    (product('flares')
      ?.slice(0, 6)
      .map((x) => row(x.v, both(x.ts, true)))
      .join('') || unavailable('flares')) +
    smallHeading('Space weather bulletins') +
    (product('swpc')
      ?.slice(0, 8)
      .map(
        (x) =>
          '<div class="bullet">' + esc(x.title) + markTime(x.ts) + '</div>',
      )
      .join('') || unavailable('swpc')) +
    '<p>Charts run from oldest to newest, each scaled to its own range. Aurora colors show modeled activity, independent of darkness or cloud cover. This layer follows the latest forecast and hides during replay.</p>'
  )
}
function coastPane() {
  const a = product('tides')
  if (!a?.length) return empty(unavailable('tides'))
  if (!a.some((s) => s.id === stationId)) stationId = a[0].id
  return (
    '<div class="bar"><select id="port" aria-label="Tide station">' +
    a
      .map(
        (s) =>
          '<option value="' +
          s.id +
          '" ' +
          (s.id === stationId ? 'selected' : '') +
          '>' +
          esc(s.name + ' · ' + (s.state || s.id)) +
          '</option>',
      )
      .join('') +
    '</select>' +
    mapAction('coast', 'MapPin', 'Map station') +
    '</div><div id="levelReading"></div><div id="seaExtra"></div><p>NOAA CO-OPS observations are in feet relative to mean lower low water (MLLW). Readings can be preliminary or missing. The trend covers up to three days. Do not use for navigation.</p>'
  )
}
function coastURL(id) {
  return (
    'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?date=recent&station=' +
    encodeURIComponent(id) +
    '&product=water_level&datum=MLLW&time_zone=gmt&units=english&format=json&application=Omniscope'
  )
}
async function seaLevel() {
  const id = stationId,
    node = $('#levelReading')
  if (!node) return
  node.textContent = 'Requesting water levels…'
  coastalSensors(id)
  try {
    if (lastSea?.id !== id || lastSea.at < instant() - 360) {
      const d = await fetchJSON(coastURL(id))
      const series = d.data
        .filter((x) => fluid(x.v))
        .map((x) => ({ ts: stampUTC(x.t), v: +x.v }))
        .filter((x) => Number.isFinite(x.ts))
      if (!series.length) throw Error()
      if (id !== stationId) return
      lastSea = { id, at: instant(), series }
    }
    const a = lastSea.series,
      v = a.at(-1)
    node.innerHTML =
      tileMetric(
        'Water level · MLLW',
        v.v.toFixed(2) + ' ft',
        markTime(v.ts),
        miniChart(a),
      ) +
      row('Lowest reading', Math.min(...a.map((x) => x.v)).toFixed(2) + ' ft') +
      row(
        'Highest reading',
        Math.max(...a.map((x) => x.v)).toFixed(2) + ' ft',
      ) +
      row('Start', both(a[0].ts, true))
  } catch {
    node.textContent = 'No water level returned. Choose another station.'
  }
  node.innerHTML +=
    '<div class="bar">' +
    linkOut(
      'https://tidesandcurrents.noaa.gov/stationhome.html?id=' + id,
      'NOAA station',
    ) +
    '</div>'
}
function briefPane() {
  return (
    '<div id="debt"></div><div class="bar"><input id="bulletinQuery" type="search" aria-label="Search bulletins" placeholder="Search recalls, declarations, documents" value="' +
    esc(bulletinText) +
    '"><select id="topic" aria-label="Bulletin type"><option value="">All bulletins</option>' +
    keysFor('brief')
      .filter((k) => k !== 'debt')
      .map(
        (k) =>
          '<option value="' +
          k +
          '" ' +
          (bulletinTopic === k ? 'selected' : '') +
          '>' +
          esc(definitions[k][0]) +
          '</option>',
      )
      .join('') +
    '</select></div><div id="bulletins"></div>'
  )
}
let bulletLimit = 25
function paintBulletins() {
  if (!$('#bulletins')) return
  const debt = product('debt') || []
  set(
    '#debt',
    tileMetric(
      'U.S. public debt · Treasury',
      debt.length
        ? '$' + (debt[0].v / 1e12).toFixed(3) + ' trillion'
        : unavailable('debt'),
      debt.length
        ? '<small>' +
            debt[0].date +
            ' · ' +
            debt.length +
            ' reporting days</small>'
        : '',
      miniChart(debt.slice().reverse(), '#70b5ff'),
    ),
  )
  const list = keysFor('brief')
    .filter((k) => k !== 'debt' && (!bulletinTopic || bulletinTopic === k))
    .flatMap((k) => (product(k) || []).map((x) => ({ ...x, k })))
    .filter((x) =>
      (x.title + ' ' + x.body)
        .toLowerCase()
        .includes(bulletinText.trim().toLowerCase()),
    )
    .sort((a, b) => b.date.localeCompare(a.date))
  set(
    '#bulletins',
    '<p class="note">' +
      list.length +
      ' matches · Latest published batches. Report dates may differ from event dates. Verify recall details with the issuing agency.</p>' +
      list
        .slice(0, bulletLimit)
        .map(
          (x, i) =>
            '<details class="bullet"><summary><span><small>' +
            esc(x.date + ' · ' + definitions[x.k][0]) +
            '</small>' +
            esc(x.title) +
            '</span></summary><p>' +
            esc(x.body) +
            '</p><div class="bar">' +
            linkOut(x.url, 'Official record') +
            (x.point
              ? '<button class="btn" data-county="' +
                i +
                '">Map county</button>'
              : '') +
            '</div></details>',
        )
        .join('') +
      (list.length > bulletLimit ? btn('bulletMore', 'Plus', 'Show more') : ''),
  )
  if ($('#bulletMore'))
    $('#bulletMore').onclick = () => {
      bulletLimit += 25
      paintBulletins()
    }
  $$('[data-county]').forEach(
    (b) =>
      (b.onclick = () => {
        const [x, y, name] = list[b.dataset.county].point
        closePanel()
        fly(y, x, 9, name)
      }),
  )
}

const newsState = {}
function newsPane(tab, label, blurb) {
  const st = newsState[tab] || (newsState[tab] = { data: null, cat: '' })
  if (!st.data) {
    fetch('data/' + tab + '.json').then(r => r.json()).then(d => { st.data = d; if (hubTab === tab) refreshPane() }).catch(() => { st.data = {items: []}; if (hubTab === tab) refreshPane() })
    return '<p class="note">Loading ' + label + ' news…</p>'
  }
  const cats = [...new Set(st.data.items.map(i => i.category))].sort()
  const list = st.data.items.filter(i => !st.cat || i.category === st.cat)
  return '<p class="note">' + list.length + ' reports · ' + blurb + ' · ' + (st.data.generated ? 'Snapshot ' + both(st.data.generated,true) : 'Snapshot unavailable') + '</p>' +
    '<div class="bar"><select id="newsCat" aria-label="' + label + ' category"><option value="">All categories</option>' +
    cats.map(c => '<option' + (c === st.cat ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select></div>' +
    list.map(i =>
      '<details class="bullet"><summary><span><small>' + esc(i.category + ' · ' + i.source) + (i.ts ? ' · ' + esc(both(i.ts, true)) : '') + '</small>' + esc(i.title) + '</span></summary><div class="bar">' + linkOut(i.url, 'Read at ' + i.source) + '</div></details>'
    ).join('')
}
const techPane = () => newsPane('tech', 'Tech', 'AI, space, science, energy, engineering, biotech, longevity, robotics, computing — sources as on moremoonshots.com/news')
const economyPane = () => newsPane('economy', 'Economy', 'markets, business, central banks and economic data')
const worldPane = () => newsPane('world', 'World', 'international news and humanitarian reports')
const usPane = () => newsPane('us', 'US', 'U.S. national, politics and Tennessee news')

function sourcesPane() {
  return (
    '<div class="bar">' +
    btn('syncNow', 'RefreshCw', 'Refresh feeds') +
    btn('snapshotCollectors', 'Database', 'Archive collectors') +
    btn('showArchive', 'History', liveMode ? 'Open archive' : 'Open live map') +
    '</div><p class="note">The map and panels refresh while Omniscope is visible. Times below show retrieval, not observation. Counts include reports outside the selected window. Empty results can be valid. Pausing a source removes it from live views. Saved items remain.</p><div id="sourceList"></div>' +
    smallHeading('On-demand imagery and stations') +
    '<p>Choose a 2D basemap for yesterday’s global VIIRS or Aqua images, GOES East or West GeoColor, or East infrared. GOES requests run two hours behind with ten-minute steps. Gaps and late tiles are possible. Use Coast for NOAA station observations.</p>' +
    '<div class="bar">' +
    Object.keys(imagery)
      .map((k) => mapAction(k, 'Satellite', imagery[k][2]))
      .join('') +
    '</div>' +
    '<p>Map pins show reported positions or identified county or NWS zone reference points. Unlocated alerts stay in the list. Counts are source records, so two agencies may describe one incident. Omniscope assigns display priority, not official severity. Source fields preserve agency classifications.</p>' +
    '<p>New feeds use public U.S. agency data. NASA EONET and interagency reports can reference other providers. Their linked material may carry separate terms. Prior map and radar services retain their own terms. No agency endorses Omniscope.</p>'
  )
}
function paintSources() {
  if (!$('#sourceList')) return
  set(
    '#sourceList',
    ['map', 'local', 'space', 'coast', 'brief']
      .map(
        (group) =>
          smallHeading(panes[group] || 'Map reports') +
          keysFor(group)
            .map((k) => {
              const s = state[k],
                data = product(k),
                st = !enabled(k)
                  ? 'Paused'
                  : s.busy
                    ? 'Updating'
                    : s.failed ||
                      (data
                        ? 'Received · ' + num(data.length ?? data.points.length)
                        : 'Waiting')
              return (
                '<div class="sourceLine"><div>' +
                linkOut(getURL(k), definitions[k][0]) +
                '<small>' +
                definitions[k][1] +
                ' min · ' +
                (s.stamp
                  ? 'Last success ' + both(s.stamp, true)
                  : 'No download yet') + (s.failed && enabled(k) ? ' · retry ' + both(s.due) : '') +
                '</small></div><span class="' +
                (s.failed ? 'warn' : '') +
                '">' +
                esc(st) +
                '</span><button role="switch" aria-label="' +
                esc(definitions[k][0]) +
                '" aria-checked="' +
                enabled(k) +
                '" data-sourcekey="' +
                k +
                '"><span class="toggle"></span></button></div>'
              )
            })
            .join(''),
      )
      .join(''),
  )
  $$('[data-sourcekey]').forEach(
    (b) =>
      (b.onclick = () => {
        const k = b.dataset.sourcekey
        if (enabled(k)) blocked.add(k)
        else {
          blocked.delete(k)
          if (!state[k].data) {
            state[k].due = 0
            scheduleFeed(k)
          }
        }
        write('mutedFeeds', [...blocked])
        commitPublic()
        updateHealth()
        paintSources()
        $('[data-sourcekey="' + k + '"]')?.focus({ preventScroll: true })
      }),
  )
}
function refreshPane() {
  const top = $('#body').scrollTop,
    hourLeft = $('.hours')?.scrollLeft || 0
  const opened = $$('#publicPane details[open]').map(
    (el) => el.querySelector('summary').textContent,
  )
  set(
    '#publicPane',
    {
      local: localPane,
      space: spacePane,
      coast: coastPane,
      brief: briefPane,
      tech: techPane,
      economy: economyPane,
      world: worldPane,
      us: usPane,
      sources: sourcesPane,
    }[hubTab](),
  )
  $$('#publicPane details').forEach(
    (el) =>
      (el.open = opened.includes(el.querySelector('summary').textContent)),
  )
  $$('#publicPane [data-jump]').forEach(
    (b) => (b.onclick = () => jumpPublic(b.dataset.jump)),
  )
  if (hubTab === 'sources') {
    paintSources()
    $('#snapshotCollectors').onclick = () => catalog('sources')
    $('#showArchive').onclick = () => {
      closePanel()
      changeMode(!liveMode)
    }
    $('#syncNow').onclick = (e) => {
      pollPublic(true)
      paintSources()
      e.currentTarget.textContent = 'Requested · 30s cooldown'
    }
  }
  if (newsState[hubTab] && $('#newsCat'))
    $('#newsCat').onchange = (e) => { newsState[hubTab].cat = e.target.value; refreshPane() }
  if (hubTab === 'local') {
    $$('[data-local-id]').forEach(
      (b) =>
        (b.onclick = () => {
          const e = product('sumner').find((x) => x.id === b.dataset.localId)
          e.k = publicTypes.findIndex((t) => t.keys.includes(e.category))
          e.historical||e.feed?idmap.set(e.id,e):bindEvent(e)
          detail(e, () => openHub('local'))
        }),
    )
    $$('[data-gauge]').forEach(
      (b) =>
        (b.onclick = () => {
          const e = keysFor('map')
            .flatMap((k) => product(k) || [])
            .find((x) => x.id === b.dataset.gauge)
          if (e) {
            e.k = publicTypes.findIndex((t) => t.keys.includes(e.category))
            e.historical||e.feed?idmap.set(e.id,e):bindEvent(e)
            detail(e, () => openHub('local'))
          }
        }),
    )
  }
  if (hubTab === 'coast' && $('#port')) {
    $('#port').onchange = (e) => {
      stationId = e.target.value
      write('tidalStation', stationId)
      seaLevel()
    }
    seaLevel()
  }
  if (hubTab === 'brief') {
    $('#bulletinQuery').oninput = (e) => {
      bulletinText = e.target.value
      bulletLimit = 25
      paintBulletins()
    }
    $('#topic').onchange = (e) => {
      bulletinTopic = e.target.value
      bulletLimit = 25
      paintBulletins()
    }
    paintBulletins()
  }
  $('#body').scrollTop = top
  if ($('.hours')) $('.hours').scrollLeft = hourLeft
}
function jumpPublic(key) {
  closePanel()
  if (key === 'point') return pointForecast()
  if (!imagery[key] && imagery[style]) {
    style = styleMenu.value = 'night'
    write('style', style)
  }
  if (key === 'aurora') {
    if (!product('aurora'))
      return notice('Check the aurora source in Live feeds.')
    if (!liveMode || portion !== 1) changeMode(true)
    auroraOn = !auroraOn
    if (auroraOn) fly(68, -105, 1.25, 'Northern aurora')
    else drawPoints()
  } else if (key === 'coast') {
    const s = product('tides').find((x) => x.id === stationId)
    if (s) fly(+s.lat, +s.lng, 12, s.name)
  } else if (imagery[key]) {
    style = key
    styleMenu.value = key
    write('style', key)
    if (['viirs', 'aqua'].includes(key)) fly(19, 0, 3, imagery[key][2])
    else if (key === 'west') fly(25, -137, 3, 'GOES West')
    else fly(35, -86, 4, 'GOES East')
  } else {
    changeMode(true)
    if (key === 'region') {
      zone = { lat: 36.3884, lon: -86.4467, km: 250 }
      publicTypes.forEach((t) => (t.on = t!==gaugesLive || !!extraOn.gauges))
      refresh()
    }
    fly(
      36.3884,
      -86.4467,
      key === 'region' ? 7 : key === 'radar' ? 9 : 12,
      'Gallatin, TN',
    )
    if (key === 'radar' && !radarOn) toggleRadar(true)
  }
}

// Navigation uses the last observation. The trail contains reported points only.
function drawTracks() {
  ctx.save()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#f3c8ff'
  ctx.setLineDash([5, 4])
  const tracks =
    byType[publicTypes.findIndex((t) => t.keys.includes('storm_track'))]?.filter(
      (e) => e.geom?.type === 'LineString',
    ) || []
  if (selected?.geom?.type === 'LineString' && !tracks.includes(selected))
    tracks.push(selected)
  for (const e of tracks) {
    let last = null
    ctx.beginPath()
    for (const [b, a] of e.geom.coordinates) {
      const [x, y, z] = proj(a, b)
      if (z <= 0) {
        last = null
        continue
      }
      if (
        last == null ||
        Math.abs(x - last) > (flat ? world * 0.5 : radius * zoom)
      )
        ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
      last = x
    }
    ctx.stroke()
  }
  ctx.restore()
}
const seaCache = new Map()
async function coastalSensors(id) {
  const node = $('#seaExtra')
  if (!node) return
  node.textContent = 'Checking tides and sensors…'
  const products = [
    ['water_temperature', 'Water', '°F'],
    ['air_temperature', 'Air', '°F'],
    ['air_pressure', 'Pressure', ' mb'],
    ['wind', 'Wind', ' kn'],
    ['predictions', 'Tides', ' ft'],
  ]
  const cached = seaCache.get(id)
  if (cached?.until > instant()) {
    node.innerHTML = cached.html
    return
  }
  const cards = await Promise.all(
    products.map(async ([key, label, unit]) => {
      const pred = key === 'predictions'
      const u = coastURL(id)
        .replace('water_level', key)
        .replace(
          'date=recent',
          pred ? 'date=today&interval=hilo' : 'date=latest',
        )
        .replace('datum=MLLW&', pred ? 'datum=MLLW&' : '')
      try {
        const r = await fetchJSON(u)
        if (pred && r.predictions?.length)
          return (
            smallHeading('Predicted tides for the day, grouped by UTC date') +
            r.predictions
              .map((v) =>
                row(
                  (v.type === 'H' ? 'High' : 'Low') + ' · ' + v.v + unit,
                  both(stampUTC(v.t), true),
                ),
              )
              .join('')
          )
        const v = r.data?.at(-1),
          n = key === 'wind' ? v?.s : v?.v
        return fluid(n)
          ? row(label + ' · ' + n + unit, both(stampUTC(v.t), true))
          : ''
      } catch {
        return ''
      }
    }),
  )
  if (stationId !== id) return
  node.innerHTML =
    smallHeading('Available sensors and predictions') +
    (cards.join('') || '<p>No further readings returned for this station.</p>')
  seaCache.set(id, { until: instant() + 360, html: node.innerHTML })
}
async function pointForecast() {
  const point = lat.toFixed(4) + ',' + lon.toFixed(4)
  show(
    'Weather at map center',
    '<div id="pointOut">Looking up ' + esc(coord(lat, lon)) + '…</div>',
  )
  const node = $('#pointOut')
  try {
    const p = (await fetchJSON('https://api.weather.gov/points/' + point))
      .properties
    if (!/^https:\/\/api\.weather\.gov\/gridpoints\//.test(p.forecast))
      throw Error()
    const d = (await fetchJSON(p.forecast)).properties
    const place = p.relativeLocation?.properties
    node.innerHTML =
      '<p class="lead">' +
      esc(place ? place.city + ', ' + place.state : point) +
      '</p>' +
      row('Grid point', point) +
      row('Updated', both(stampUTC(d.updateTime || d.generatedAt), true)) +
      d.periods
        .map(
          (e) =>
            '<details><summary>' +
            esc(
              e.name +
                ' · ' +
                e.temperature +
                '°' +
                e.temperatureUnit +
                ' · ' +
                e.shortForecast,
            ) +
            '</summary><p>' +
            esc(e.detailedForecast) +
            '</p></details>',
        )
        .join('') +
      linkOut(p.forecast, 'NWS forecast')
  } catch {
    node.textContent =
      'No National Weather Service forecast returned here. Center the map over land within U.S. coverage and try again.'
  }
}

// Collect every page of active alert, station and ArcGIS queries before updating a layer.
async function fetchJSON(url) {
  const base = new URL(url,location.href)
  let u = base, doc, count=0
  const seen=new Set()
  for (;;) {
    if(seen.has(u.href) || u.origin!==base.origin) throw Error('Invalid pagination')
    seen.add(u.href)
    let page
    const localKey=['localhost','127.0.0.1'].includes(location.hostname) && !doc && allKeys.find(k=>getURL(k)===u.href)
    if(localKey){
      try{page=await fetchOneJSON('/local-feed/'+localKey)}
      catch{page=await fetchOneJSON(u.href)}
    }else page=await fetchOneJSON(u.href)
    if (page.error) throw Error('Provider error')
    if (!doc) doc=page
    if (!Array.isArray(page.features)) return doc
    if (page!==doc) {
      if (!page.features.length || JSON.stringify(page.features[0])===JSON.stringify(doc.features[0])) throw Error('Incomplete response')
      for(const f of page.features) doc.features.push(f)
    }
    count+=page===doc ? doc.features.length : page.features.length
    const next=page.links?.find?.(l=>l.rel==='next')?.href||page.pagination?.next
    if (page.exceededTransferLimit || page.properties?.exceededTransferLimit) {
      u=new URL(base)
      u.searchParams.set('resultOffset',String(count))
    } else if (next && (/waterdata\.usgs\.gov$/.test(base.hostname) || (base.hostname==='api.weather.gov' && base.pathname.includes('/alerts/')))) {
      u=new URL(next,u)
    } else {
      if (Number.isInteger(doc.numberMatched) && doc.features.length!==doc.numberMatched) throw Error('Count mismatch')
      return doc
    }
  }
}
