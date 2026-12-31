'use strict'
// Local maps use Web Mercator. The state, county and place data are bundled
// so map outlines and navigation remain usable when an image service is down.
let level = 3,
  world = 2048,
  centerY = 0.5,
  style = read('style', 'atlas')
const merc = (a) =>
  (1 -
    Math.asinh(Math.tan(clamp(a, -85.05112878, 85.05112878) * R)) / Math.PI) /
  2
const unmerc = (y) => Math.atan(Math.sinh((0.5 - y) * TAU)) / R
const layersUS = {
  states: false,
  counties: false,
  places: false,
  names: false,
}
const catalogs = {},
  requests = {},
  errors = new Set()
const road = $('#streets'),
  rain = $('#precip'),
  styleMenu = $('#mapstyle')
if (
  !['atlas', 'night', 'street', 'air', 'east', 'west', 'ir', 'viirs', 'aqua'].includes(
    style,
  )
)
  style = 'night'
styleMenu.value = style
styleMenu.onchange = () => {
  style = styleMenu.value
  write('style', style)
  draw()
}
const hasUS = () => lat > 15 && lat < 72 && lon > -170 && lon < -60
function prepareBounds(name) {
  if (requests[name]) return requests[name]
  errors.delete(name)
  return (requests[name] = fetch('assets/' + name + '.bin')
    .then((r) => {
      if (!r.ok) throw Error(name)
      return r.arrayBuffer()
    })
    .then((b) => {
      const list = JSON.parse(
        new TextDecoder().decode(fflate.gunzipSync(new Uint8Array(b))),
      )
      for (const e of list) {
        const [title, state, x, y, box, rings] = e
        e.key = (title + ', ' + state).toLowerCase()
        for (let a of rings) for (let i = 2; i < a.length; i++) a[i] += a[i - 2]
      }
      catalogs[name] = list
      if ($('#query')?.value) $('#query').oninput()
      if (width) draw()
    })
    .catch(() => {
      if (catalogs[name]) return
      delete requests[name]
      errors.add(name)
      notice('Unable to load ' + name + '. Reopen Boundaries to retry.')
    }))
}
function preparePlaceSearch() {
  prepareBounds('states')
  prepareBounds('counties')
}
function findBounds(q) {
  let hits = []
  let clean = q.replaceAll(',', '').replace(/\s+/g, ' ').trim()
  for (let name of ['states', 'counties'])
    for (let e of catalogs[name] || []) {
      if (
        !e.key.replace(',', '').startsWith(clean) &&
        !(name === 'states' && e[1].toLowerCase() === clean)
      )
        continue
      let [title, state, x, y, b] = e
      let span = Math.max(
        (b[2] - b[0]) / 360,
        Math.abs(merc(b[3]) - merc(b[1])),
      )
      let z = clamp(
        Math.floor(
          Math.log2(
            (Math.max(200, Math.min(room, height * 0.65)) * 0.87) /
              (256 * span),
          ),
        ),
        3,
        13,
      )
      hits.push([title + ', ' + state, y, x, '', z])
      if (hits.length >= 6) return hits
    }
  return hits
}
function boundsCaption() {
  $('#boundsCount').textContent =
    ['states', 'counties', 'places', 'names'].filter((n) => layersUS[n]).length + ' on'
}
function boundaryOptions() {
  preparePlaceSearch()
  show(
    'Boundaries',
    '<p>U.S. Census outlines appear as you zoom in. Use search to jump to a county or state.</p><div id="boundSw">' +
      [
        ['states', 'States & territories', 'From regional views', '#60e0ff'],
        ['counties', 'Counties & equivalents', 'From zoom 6', '#ffdb86'],
        ['places', 'Cities, towns & census places', 'From zoom 10', '#caa2ff'],
        ['names', 'Boundary labels', 'Names and area readout', '#e5edff'],
      ]
        .map(
          ([k, name, note, color]) =>
            '<button class="opt" data-us="' +
            k +
            '" role="switch" aria-checked="' +
            layersUS[k] +
            '" style="--c:' +
            color +
            '">' +
            svg(k === 'names' ? 'MapPin' : 'Map') +
            '<span>' +
            name +
            '<small>' +
            note +
            '</small></span><span class="toggle"></span></button>',
        )
        .join('') +
      '</div><h3 class="section">Quick views</h3><div class="bar">' +
      btn('usa', 'Map', 'United States') +
      btn('sumner', 'MapPin', 'Sumner County') +
      btn('gallatin', 'MapPin', 'Gallatin') +
      '</div><p class="note">2025 Census cartographic boundaries are generalized for display. Street maps may show additional borders. Use local surveys for property lines.</p>',
  )
  $$('[data-us]').forEach(
    (b) =>
      (b.onclick = () => {
        let k = b.dataset.us
        layersUS[k] = !layersUS[k]
        b.setAttribute('aria-checked', layersUS[k])
        write('usLayers', layersUS)
        boundsCaption()
        if (k !== 'names' && layersUS[k]) prepareBounds(k)
        draw()
      }),
  )
  for (let [id, la, lo, z, name] of [
    ['usa', 39, -98, 4, 'United States'],
    ['sumner', 36.47, -86.46, 9, 'Sumner County, TN'],
    ['gallatin', 36.388, -86.447, 13, 'Gallatin, TN'],
  ])
    $('#' + id).onclick = () => {
      closePanel()
      fly(la, lo, z, name)
    }
}
$('#bounds').onclick = boundaryOptions
boundsCaption()
function inside(e, a, b) {
  let [l, d, r, u] = e[4]
  if (b < l || b > r || a < d || a > u) return false
  let odd = false,
    x = b * 1e5,
    y = a * 1e5
  for (let p of e[5])
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      if (
        p[i + 1] > y !== p[j + 1] > y &&
        x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]
      )
        odd = !odd
    }
  return odd
}
let localPolys = [],
  here = ''
function boundaries(c, fast) {
  localPolys = []
  here = ''
  const z = flat ? level : Math.log2((TAU * radius * zoom) / 256)
  if (z < 3.3 || (!flat && Math.abs(wrap(lon + 100)) > 130 && lat < 30)) return
  const dx = flat ? (Math.max(cx, width - cx) * 360) / world : 180
  const low = flat ? unmerc(centerY + (height - cy) / world) : -90,
    high = flat ? unmerc(centerY - cy / world) : 90
  if (flat && (low > 73 || high < -15)) return
  let labs = []
  c.save()
  for (const [key, min, col, w] of [
    ['places', 10, '#d6aaff', 1.7],
    ['counties', 6, '#ffda89', 1.25],
    ['states', 3.3, '#79e6ff', 2.15],
  ]) {
    if (!layersUS[key] || z < min) continue
    if (!catalogs[key]) {
      if (!errors.has(key)) prepareBounds(key)
      continue
    }
    c.beginPath()
    for (let e of catalogs[key]) {
      let [label, st, b, a, [west, south, east, north], rings] = e
      if (
        north < low ||
        south > high ||
        Math.abs(wrap((east + west) / 2 - lon)) > dx + (east - west) / 2
      )
        continue
      if (flat) {
        localPolys.push(e)
        if (!here && layersUS.names && inside(e, lat, lon))
          here = label + ', ' + st
      }
      const skip = fast ? 4 : z < 5 ? 6 : z < 7 ? 3 : 1
      for (const line of rings) {
        let prev = null,
          lx,
          ly
        for (let j = 0; j < line.length; j += 2) {
          if (j % (skip * 2) && j !== line.length - 2) continue
          let [x, y, v] = proj(line[j + 1] / 1e5, line[j] / 1e5)
          if (v < 0) {
            prev = null
            continue
          }
          if (prev === null || Math.abs(x - prev) > world * 0.46) c.moveTo(x, y)
          else if (
            Math.abs(x - lx) + Math.abs(y - ly) > 0.65 ||
            j === line.length - 2
          )
            c.lineTo(x, y)
          else continue
          prev = x
          lx = x
          ly = y
        }
      }
      if (
        fast ||
        !layersUS.names ||
        !flat ||
        z < (key === 'states' ? 4 : key === 'counties' ? 7 : 11) ||
        (key === 'states' && z >= 7)
      )
        continue
      let [x, y] = proj(a, b)
      if (
        x < 10 ||
        x > width - 10 ||
        y < 15 ||
        y > height - 15 ||
        labs.some((p) => Math.abs(x - p.x) < 116 && Math.abs(y - p.y) < 39)
      )
        continue
      labs.push({
        x,
        y,
        text:
          key === 'places'
            ? label.replace(/ (city|town|CDP|village)$/, '')
            : label.toUpperCase(),
        col,
      })
    }
    c.lineJoin = 'round'
    c.lineWidth = w + 1.8
    c.strokeStyle = '#000a19bb'
    c.stroke()
    c.lineWidth = w
    c.strokeStyle = col
    if (key === 'counties') c.setLineDash([6, 3])
    c.stroke()
    c.setLineDash([])
  }
  c.font = '600 12px Inter'
  c.lineWidth = 3.5
  c.textAlign = 'center'
  c.strokeStyle = '#051122e6'
  for (let { x, y, col, text } of labs) {
    c.fillStyle = col
    c.strokeText(text, x, y)
    c.fillText(text, x, y)
  }
  c.restore()
}
function geographic(a, b) {
  const n = flat && level > 13 ? 5 : flat ? 4 : 2
  return (
    Math.abs(a).toFixed(n) +
    '° ' +
    (a < 0 ? 'S' : 'N') +
    ' · ' +
    Math.abs(b).toFixed(n) +
    '° ' +
    (b < 0 ? 'W' : 'E')
  )
}
function readPosition(a, b) {
  let name =
    flat && layersUS.names ? localPolys.find((e) => inside(e, a, b)) : null
  $('#coords').textContent = geographic(a, b)
  $('#areaName').textContent = name ? name[0] + ', ' + name[1] : ''
}
const cache = new Map()
let paintID,
  loadDelay,
  allowTiles = true
function paintSoon() {
  if (!paintID)
    paintID = requestAnimationFrame(() => {
      paintID = 0
      if (flat) paintTiles()
    })
}
function requestTile(src) {
  let entry = cache.get(src)
  if (entry && entry.fail && Date.now() - entry.fail > 60000) {
    cache.delete(src)
    entry = null
  }
  if (entry) {
    cache.delete(src)
    cache.set(src, entry)
    return entry
  }
  if (!allowTiles) return {}
  let im = new Image()
  entry = { im }
  cache.set(src, entry)
  im.decoding = 'async'
  im.referrerPolicy = 'strict-origin-when-cross-origin'
  im.onload = () => {
    entry.ok = true
    paintSoon()
  }
  im.onerror = () => {
    entry.fail = Date.now()
    paintSoon()
  }
  im.src = src
  if (cache.size > 290) cache.delete(cache.keys().next().value)
  return entry
}
function tileURL(type, z, x, y) {
  if(type==='osm')return 'https://tile.openstreetmap.org/'+z+'/'+x+'/'+y+'.png'
  if (imagery[type]) return earthTile(type, z, x, y)
  if (type === 'air')
    return (
      'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/' +
      z +
      '/' +
      y +
      '/' +
      x
    )
  if (type === 'wx') return weatherTile(frames[chosen], z, x, y)
  return (
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/' +
    z +
    '/' +
    y +
    '/' +
    x
  )
}
let fallbackMap = false
function paintLayer(canvas, type) {
  const c = canvas.getContext('2d')
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, width, height)
  c.save()
  c.beginPath()
  c.rect(cx - world / 2, 0, world, height)
  c.clip()
  const z = clamp(
      Math.round(level) - (type === 'wx' ? 1 : 0),
      0,
      imagery[type]?.[1] ??
        (type === 'wx'
          ? wxMode === 'world'
            ? 7
            : 8
          : type === 'air'
            ? 17
            : type==='osm' ? 19 : 16),
    ),
    n = 2 ** z,
    tile = world / n
  let sx = cx - (lon / 360 + 0.5) * world,
    sy = cy - centerY * world
  let fail = 0,
    pending = 0,
    ok = 0
  for (
    let i = Math.max(0, Math.floor(-sy / tile));
    i < Math.min(n, (height - sy) / tile);
    i++
  )
    for (
      let j = Math.max(
        Math.floor(-sx / tile),
        Math.floor((cx - world / 2 - sx) / tile),
      );
      j < Math.min((cx + world / 2 - sx) / tile, (width - sx) / tile);
      j++
    ) {
      // Wrap around the antimeridian without duplicating labels at low zoom.
      let X = ((j % n) + n) % n,
        left = sx + j * tile,
        top = sy + i * tile
      if (type === 'wx') wxVisible.push([z, X, i])
      const entry = requestTile(tileURL(type, z, X, i))
      const l = Math.round(left * dpr) / dpr,
        t = Math.round(top * dpr) / dpr,
        w = Math.round((left + tile) * dpr) / dpr - l,
        h = Math.round((top + tile) * dpr) / dpr - t
      if (entry.ok) {
        c.drawImage(entry.im, l, t, w, h)
        ok++
        continue
      }
      if (entry.fail && type==='osm') {
        // A provider error should not leave a hole if Esri still has streets.
        const sc=2**Math.max(0,z-16)
        const alt=requestTile(tileURL('street',Math.min(16,z),Math.floor(X/sc),Math.floor(i/sc)))
        if(alt.ok){
          const part=alt.im.naturalWidth/sc
          c.drawImage(alt.im,(X%sc)*part,(i%sc)*part,part,part,l,t,w,h)
          ok++;fail++;continue
        }
        if(!alt.fail)pending++
      }
      if (entry.fail) fail++
      else pending++
      if (type === 'wx') continue
      for (let s = 1; s <= Math.min(z, 5); s++) {
        let divisor = 2 ** s,
          old = cache.get(
            tileURL(
              type,
              z - s,
              Math.floor(X / divisor),
              Math.floor(i / divisor),
            ),
          )
        if (!old?.ok) continue
        let part = old.im.naturalWidth / divisor
        c.drawImage(
          old.im,
          (X % divisor) * part,
          (i % divisor) * part,
          part,
          part,
          l,
          t,
          w,
          h,
        )
        break
      }
    }
  c.restore()
  return { ok, fail, pending }
}
function paintTiles() {
  if (!flat) return
  const vector = style==='atlas' && level<12 && AGE4.atlas()
  $('#atlas').hidden = !vector
  road.hidden=!!vector
  const streets = level>=17 || level>=15 && !imagery[style] && (style!=='air'||!hasUS())
  const aerial = style === 'air' && hasUS() && level >= 5
  let state = vector ? {ok:1} : paintLayer(
    road,
    streets ? 'osm' : imagery[style] ? style : aerial ? 'air' : 'street',
  )
  road.classList.toggle('night', style === 'night' || (style==='atlas' && level>=12))
  const info = $('#mapNotice')
  let msg = state.fail
    ? state.ok
      ? 'Some tiles unavailable · Retry'
      : 'Map tiles unavailable · Retry'
    : streets ? '' : style === 'air' && !aerial
      ? 'US aerial available at closer U.S. scales'
      : style === 'air' && level > 17
        ? 'Aerial imagery at maximum detail'
        : ''
  info.hidden = !msg
  info.textContent = msg
  let fb = !state.ok && !state.pending && state.fail > 0
  if (fb !== fallbackMap) {
    fallbackMap = fb
    requestAnimationFrame(() => drawPoints())
  }
  set(
    '#credit',
    streets ? '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>'+(state.fail?' · Esri fallback':'') : vector ? 'Natural Earth · MapLibre GL JS' : imagery[style]
      ? imageCredit()
      : aerial
        ? '<a href="https://www.usgs.gov/programs/national-geospatial-program/national-map" target="_blank" rel="noopener">USDA · USGS The National Map</a>'
        : '<a href="https://www.esri.com/en-us/legal/terms/data-attributions" target="_blank" rel="noopener">US Census TIGER · Esri · HERE · Garmin · © OpenStreetMap contributors</a>',
  )
  if (radarOn && frames.length) {
    wxVisible = []
    const a = paintLayer(rain, 'wx')
    renderRadarStatus(a)
  }
}
$('#mapNotice').onclick = () => {
  for (let [key, t] of cache) if (t.fail) cache.delete(key)
  paintTiles()
}
function drawLocal(c, fast) {
  lat = clamp(lat, -85.05112, 85.05112)
  centerY = merc(lat)
  world = 256 * 2 ** level
  for (let cn of [road, rain])
    if (cn.width !== earth.width || cn.height !== earth.height) {
      cn.width = earth.width
      cn.height = earth.height
    }
  allowTiles = !fast
  clearTimeout(loadDelay)
  if (fast)
    loadDelay = setTimeout(() => {
      allowTiles = true
      paintSoon()
    }, 130)
  paintTiles()
  boundaries(c, fast)
  readPosition(lat, lon)
  let meters = (40075016.69 * Math.cos(lat * R)) / world,
    mag = 10 ** Math.floor(Math.log10(96 * meters))
  let d = [5, 2, 1].map((v) => v * mag).find((v) => v <= 96 * meters) || mag
  $('#barScale').style.width = d / meters + 'px'
  $('#barScale').textContent = d >= 1000 ? d / 1000 + ' km' : d + ' m'
  $('#mapstyle').title = 'Basemap · Zoom ' + level.toFixed(1)
  $('#zoomLabel').textContent = 'Z' + Math.round(level)
}
function mapMode(on) {
  flat = on
  if(!on) $('#atlas').hidden=true
  if(on) AGE4.rotate(false)
  document.body.classList.toggle('local', on)
  for (let el of [road, $('#footMap'), styleMenu]) el.hidden = !on
  $$('[data-view]').forEach((b) =>
    b.classList.toggle('chosen', b.dataset.view === (on ? '2' : '3')),
  )
  if (!on && radarOn) toggleRadar(false)
  if (!on) {
    $('#mapNotice').hidden = true
    $('#areaName').textContent = ''
  }
}
function localMove(a, b, z) {
  lat = clamp(a, -85.05112, 85.05112)
  lon = wrap(b)
  level = clamp(z, 1, 19)
  world = 256 * 2 ** level
  centerY = merc(lat)
  zoom = world / (TAU * radius)
}
// Convert Mercator pixels to the same center scale used on entry.
// The two thresholds prevent trackpad jitter at the projection boundary.
const enterGlobeScale = 2.2, leaveMapScale = 1.78
function globeScale(z,a){
  return 256 * 2 ** z * Math.max(.25,Math.cos(a*R)) / (TAU * Math.max(1,radius))
}
function returnToGlobe(scale,a,b){
  if(flat)mapMode(false)
  lat=clamp(a,-89,89); lon=wrap(b)
  zoom=clamp(scale,.65,leaveMapScale)
  $('#region').textContent='Global view'
  $('#tip').hidden=true
}
function mapZoom(f, x = cx, y = cy) {
  if(flat && f<1){
    const scale=globeScale(level,lat)*f
    if(scale<=leaveMapScale || level+Math.log2(f)<=1)return returnToGlobe(scale,lat,lon)
  }
  let anchor = inverse(x, y) || [lat, lon]
  if (!flat) {
    const z = Math.log2(
      (TAU * radius * zoom * f) / 256 / Math.max(0.25, Math.cos(lat * R)),
    )
    mapMode(true)
    level = z
    $('#region').textContent='Map view'
  } else level += Math.log2(f)
  level = clamp(level, 1, 19)
  world = 256 * 2 ** level
  localMove(
    unmerc(merc(anchor[0]) - (y - cy) / world),
    anchor[1] - ((x - cx) * 360) / world,
    level,
  )
}
let radarOn = false,
  frames = [],
  chosen = 0,
  anim = null,
  poll = null,
  fetchRadar = null,
  radarFailed = false,
  followLatest = true
let wxMode = 'past',
  wxLoading = false,
  wxWarm = [],
  wxTimeout = 0,
  wxLastPaint = 0,
  wxVisible = [],
  wxScrub = 0
const wxHours = { past: 2, future: 6, total: 24, world: 2 }
const wxOptions = {
  past: [2, 6, 24, 72],
  future: [3, 6, 12, 'Run'],
  total: [1, 24, 48, 72],
  world: [],
}
const iem = 'https://mesonet.agron.iastate.edu'
const wxStamp = (t) => iso(t).slice(0, 16).replace(/[-T:]/g, '')
function weatherTile(f, z, x, y) {
  if (f.global) return f.global + '/512/' + z + '/' + x + '/' + y + '/2/1_1.png'
  return (
    iem +
    '/cache/tile.py/1.0.0/' +
    f.layer +
    '/' +
    z +
    '/' +
    x +
    '/' +
    y +
    '.png'
  )
}
function weatherSeries(mode, hours, data, clock) {
  if (mode === 'world') {
    if (!/^https:\/\/[a-z0-9.-]+\.rainviewer\.com$/i.test(data.host))
      throw Error('Provider')
    return data.radar.past
      .filter(
        (f) =>
          Number.isFinite(f.time) && /^\/v2\/radar\/[a-z0-9_-]+$/i.test(f.path),
      )
      .map((f) => ({ time: f.time, global: data.host + f.path }))
      .sort((a, b) => a.time - b.time)
  }
  if (mode === 'future') {
    const init = Date.parse(data.model_init_utc) / 1000,
      end = Date.parse(data.model_forecast_utc) / 1000
    if (
      !Number.isFinite(init) ||
      !Number.isFinite(end) ||
      init > clock ||
      end <= clock ||
      clock - init > 6 * 3600
    )
      throw Error('Stale run')
    const result = []
    for (let m = 15; m <= Math.min(1080, +data.forecast_minute); m += 15) {
      const time = init + m * 60
      if (
        time <= clock ||
        time > end ||
        (hours !== 'Run' && time > clock + hours * 3600)
      )
        continue
      result.push({
        time,
        init,
        layer:
          'hrrr::REFD-F' + String(m).padStart(4, '0') + '-' + wxStamp(init),
      })
    }
    return result
  }
  if (mode === 'total') {
    // Allow time for production and archival of the hourly estimate.
    const end = Math.floor((clock - 1200) / 3600) * 3600
    return Array.from({ length: 25 }, (_, i) => {
      const time = end - (24 - i) * 3600
      return { time, layer: 'mrms::p' + hours + 'h-' + wxStamp(time) }
    })
  }
  const end = Date.parse(data.meta.valid) / 1000
  if (!Number.isFinite(end) || end > clock + 300 || end % 300)
    throw Error('Invalid timestamp')
  const step = { 2: 300, 6: 600, 24: 1800, 72: 3600 }[hours]
  return Array.from({ length: (hours * 3600) / step + 1 }, (_, i) => {
    const time = end - hours * 3600 + i * step
    return { time, layer: 'ridge::USCOMP-N0Q-' + wxStamp(time) }
  })
}
function wxMenu() {
  const mode = wxMode,
    h = wxHours[mode]
  const credit = $('#wxCredit'),
    world = mode === 'world'
  $('#radarBar').dataset.product = mode
  $$('[data-wx]').forEach((b) =>
    b.setAttribute('aria-pressed', b.dataset.wx === mode),
  )
  set(
    '#wxRanges',
    wxOptions[mode]
      .map(
        (v) =>
          '<button data-hours="' +
          v +
          '" aria-pressed="' +
          (v === h) +
          '">' +
          (v === 'Run' ? 'Full run' : v + 'h') +
          '</button>',
      )
      .join(''),
  )
  $('#wxRanges').hidden = world
  $$('[data-hours]').forEach(
    (b) =>
      (b.onclick = () => {
        wxHours[mode] = Number(b.dataset.hours) || 'Run'
        switchWeather(mode)
      }),
  )
  credit.href = world
    ? 'https://www.rainviewer.com/'
    : iem + (mode === 'future' ? '/GIS/model.phtml' : '/ogc/')
  credit.textContent = world
    ? 'Weather data by RainViewer'
    : { past: 'NEXRAD', future: 'NOAA HRRR', total: 'MRMS' }[mode] +
      ' · Iowa Environmental Mesonet'
  $('#wxExplain').textContent =
    {
      past: 'Observed U.S. composite radar. Choose 2, 6, 24 or 72 hours of history. Longer windows sample fewer frames.',
      future:
        'Simulated reflectivity over the contiguous U.S. The full run ends 18 hours after model initialization. Forecasts can change with each update.',
      total:
        'Estimated precipitation over the preceding ' +
        h +
        ' hours. Each step shifts the end of the accumulation by one hour. Gray can indicate missing data.',
      world:
        'RainViewer provides recent observations in regions with radar coverage. The number of frames varies.',
    }[mode] +
    ' The radar clock is independent of the event timeline. Blank tiles may indicate missing coverage.'
  const legend = $('#wxLegend')
  legend.hidden = mode !== 'total'
  if (mode === 'total')
    legend.src = iem + '/images/mrms_q3_p' + (h === 1 ? 1 : 24) + 'h.png'
  const endBtn = $('#latest')
  endBtn.textContent = mode === 'future' ? 'First' : 'Latest'
  endBtn.title =
    mode === 'future' ? 'First forecast frame' : 'Latest available frame'
  endBtn.setAttribute('aria-label', endBtn.title)
}
function renderRadarStatus(state) {
  const frame = frames[chosen]
  if (!frame) return
  const t = frame.time
  const ago = instant() - t
  const label = {
    past: HIST.active ? 'Replay · requested' : chosen === frames.length - 1 ? 'Observed' : 'History',
    future: 'Forecast',
    total: wxHours.total + 'h ending',
    world: 'Observed',
  }[wxMode]
  const stale =
    !HIST.active && wxMode !== 'future' &&
    wxMode !== 'total' &&
    chosen === frames.length - 1 &&
    ago > 1800
  const stamp = both(t, true)
  $('#radarText').textContent = label + ' · ' + stamp
  $('#radarStep').setAttribute('aria-valuetext', label + ' ' + stamp)
  const hint =
    wxMode === 'future'
      ? 'HRRR run · ' + both(frame.init, true)
      : wxMode === 'total'
        ? 'Rolling totals · 1h steps'
        : frames.length > 1
          ? Math.round((frames[1].time - frames[0].time) / 60) +
            ' min steps · ' +
            (chosen + 1) +
            ' / ' +
            frames.length
          : 'Latest frame'
  const issue = state.fail
    ? state.ok
      ? 'Partial coverage'
      : 'Tiles unavailable'
    : state.pending
      ? 'Loading…'
      : radarFailed
        ? 'Update failed'
        : stale
          ? 'Delayed'
          : wxMode !== 'world' &&
              (lon < -130 || lon > -60 || lat < 21 || lat > 52)
            ? 'Check U.S. coverage'
            : ''
  $('#wxNote').textContent = issue ? issue + ' · ' + hint : hint
  $('#wxNote').classList.toggle('warn', !!state.fail || stale || radarFailed)
  $('#wxPrev').disabled = chosen === 0
  $('#wxNext').disabled = chosen === frames.length - 1
  wxLoading = !!state.pending
}
function stopRadarLoop() {
  clearInterval(anim)
  anim = null
  wxWarm = []
  set('#loop', svg('Play'))
  $('#loop').title = 'Play radar'
  $('#loop').setAttribute('aria-label', 'Play radar')
}
function chooseFrame(i) {
  if (!frames.length) return
  chosen = clamp(i, 0, frames.length - 1)
  $('#radarStep').value = chosen
  followLatest =
    wxMode === 'future' ? chosen === 0 : chosen === frames.length - 1
  wxWarm = []
  wxLastPaint = performance.now()
  paintTiles()
}
function switchWeather(mode) {
  stopRadarLoop()
  clearTimeout(wxScrub)
  fetchRadar?.abort()
  fetchRadar = null
  wxMode = mode
  frames = []
  followLatest = true
  radarFailed = false
  $('#radarControls').hidden = true
  rain.getContext('2d').clearRect(0, 0, rain.width, rain.height)
  $('#radarText').textContent = 'Connecting…'
  $('#wxNote').textContent = ''
  wxMenu()
  updateRadar()
}
async function updateRadar() {
  if(HIST.active && radarOn){HIST.sync(true);return}
  if (!radarOn || document.hidden || fetchRadar) return
  const ctl = (fetchRadar = new AbortController())
  const timeout = setTimeout(() => ctl.abort(), 15000)
  try {
    const url = {
      past: iem + '/data/gis/images/4326/USCOMP/n0q_0.json',
      future: iem + '/data/gis/images/4326/hrrr/refd_1080.json',
      world: 'https://api.rainviewer.com/public/weather-maps.json',
    }[wxMode]
    let data
    if (url) {
      const res = await fetch(url, {
        signal: ctl.signal,
        cache: 'no-cache',
        credentials: 'omit',
      })
      if (!res.ok) throw Error('Weather data')
      data = await res.json()
    }
    if (!radarOn || fetchRadar !== ctl) return
    const next = weatherSeries(wxMode, wxHours[wxMode], data, instant())
    if (!next.length) throw Error('No coverage')
    const old = frames[chosen]?.time
    frames = next
    radarFailed = false
    $('#radarControls').hidden = false
    $('#radarStep').max = next.length - 1
    const target =
      followLatest || !old
        ? wxMode === 'future'
          ? 0
          : next.length - 1
        : next.reduce(
            (i, f, j) =>
              Math.abs(f.time - old) < Math.abs(next[i].time - old) ? j : i,
            0,
          )
    chooseFrame(target)
  } catch {
    if (!radarOn || ctl !== fetchRadar) return
    radarFailed = true
    if (frames.length) paintTiles()
    else {
      $('#radarText').textContent = 'Source unavailable'
      $('#wxNote').textContent = 'Select a different tab or tap above to retry.'
      $('#wxNote').classList.add('warn')
    }
  } finally {
    clearTimeout(timeout)
    if (ctl === fetchRadar) fetchRadar = null
  }
}
function toggleRadar(v) {
  radarOn = v
  clearTimeout(wxScrub)
  $('#radarTime').setAttribute('aria-expanded', 'false')
  clearInterval(poll)
  stopRadarLoop()
  $('#rain').setAttribute('aria-checked', v)
  rain.hidden = $('#radarBar').hidden = !v
  $('#weatherInfo').hidden = true
  if (!v) {
    fetchRadar?.abort()
    fetchRadar = null
    frames = []
    return
  }
  if (!flat) {
    let globe =
      zoom < 1.3 &&
      $('#region').textContent === 'Global view' &&
      Math.abs(lon + 96) < 0.1 &&
      Math.abs(lat - 34) < 0.1
    mapMode(true)
    localMove(
      globe ? 39 : lat,
      globe ? -96 : lon,
      globe
        ? Math.max(3, Math.min(5, Math.log2(room / 44)))
        : Math.max(
            4,
            Math.log2((TAU * radius * zoom) / 256 / Math.cos(lat * R)),
          ),
    )
    if (globe) $('#region').textContent = 'United States'
  }
  if (compact()) collapse('Left', true)
  switchWeather(
    HIST.active ? 'past' : lon >= -130 && lon <= -60 && lat >= 21 && lat <= 52 ? 'past' : 'world',
  )
  draw()
  poll = setInterval(updateRadar, 300000)
}
$('#radarExit').onclick = () => toggleRadar(false)
$('#rain').onclick = () => toggleRadar(!radarOn)
$('#radarTime').onclick = () => {
  $('#weatherInfo').hidden = !$('#weatherInfo').hidden
  $('#radarTime').setAttribute('aria-expanded', !$('#weatherInfo').hidden)
  if (radarFailed) updateRadar()
}
$('#retryRadar').onclick = () => {
  for (const [k, v] of cache) if (v.fail) cache.delete(k)
  updateRadar()
}
$('#opacity').oninput = (e) => (rain.style.opacity = e.target.value / 100)
$$('[data-wx]').forEach((b) => (b.onclick = () => switchWeather(b.dataset.wx)))
function manualFrame(i) {
  stopRadarLoop()
  clearTimeout(wxScrub)
  chooseFrame(i)
}
$('#latest').onclick = () =>
  manualFrame(wxMode === 'future' ? 0 : frames.length - 1)
$('#wxPrev').onclick = () => manualFrame(chosen - 1)
$('#wxNext').onclick = () => manualFrame(chosen + 1)
$('#radarStep').oninput = (e) => {
  stopRadarLoop()
  clearTimeout(wxScrub)
  const i = +e.target.value
  wxScrub = setTimeout(() => chooseFrame(i), 100)
}
$('#loop').onclick = () => {
  if (anim) return stopRadarLoop()
  if (!frames.length) return
  clearTimeout(wxScrub)
  if (chosen === frames.length - 1) chooseFrame(0)
  set('#loop', svg('Pause'))
  $('#loop').title = 'Pause radar'
  $('#loop').setAttribute('aria-label', 'Pause radar')
  wxLastPaint = performance.now()
  anim = setInterval(() => {
    if (document.hidden || !allowTiles || !frames.length) return
    const elapsed = performance.now() - wxLastPaint
    if (wxLoading && elapsed < 8500) return
    const next = (chosen + 1) % frames.length
    if (!wxWarm.length) {
      wxWarm = wxVisible.map(([z, x, y]) =>
        requestTile(weatherTile(frames[next], z, x, y)),
      )
      wxTimeout = performance.now() + 7500
    }
    if (elapsed < +$('#wxSpeed').value + (next === 0 ? 750 : 0)) return
    if (performance.now() < wxTimeout && wxWarm.some((e) => !e.ok && !e.fail))
      return
    chooseFrame(next)
  }, 120)
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && radarOn) updateRadar()
})
