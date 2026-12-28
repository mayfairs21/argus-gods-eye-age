'use strict'
const earth = $('#earth'),
  sky = $('#space'),
  ctx = earth.getContext('2d'),
  R = Math.PI / 180,
  TAU = Math.PI * 2,
  clamp = (x, l, h) => Math.min(h, Math.max(l, x)),
  wrap = (x) => ((((x + 180) % 360) + 360) % 360) - 180
let width,
  height,
  cx,
  cy,
  radius,
  dpr,
  zoom = 1,
  flat = false,
  lon = -96,
  lat = 34,
  cs,
  sn,
  pixels,
  tw,
  th,
  borders = [],
  cables = [],
  redrawTimer,
  hit = [],
  pins = [],
  drag = false,
  rotating = false
const cities = [
  ['London', 51.51, -0.12],
  ['New York', 40.71, -74],
  ['Cairo', 30.04, 31.24],
  ['Tokyo', 35.68, 139.69],
  ['Lisbon', 38.72, -9.14],
  ['Cape Town', -33.92, 18.42],
  ['Lagos', 6.52, 3.38],
  ['Nairobi', -1.29, 36.82],
  ['Moscow', 55.75, 37.62],
  ['Dubai', 25.2, 55.27],
  ['Mumbai', 19.07, 72.87],
  ['New Delhi', 28.61, 77.2],
  ['Paris', 48.86, 2.35],
  ['Beijing', 39.9, 116.41],
  ['Sao Paulo', -23.55, -46.64],
  ['Mexico City', 19.43, -99.13],
  ['Los Angeles', 34.05, -118.24],
  ['Chicago', 41.88, -87.63],
  ['Gallatin, TN', 36.39, -86.45],
  ['Nashville', 36.16, -86.78],
  ['San Francisco', 37.77, -122.42],
  ['Toronto', 43.65, -79.38],
  ['Washington', 38.9, -77.04],
  ['Singapore', 1.35, 103.82],
  ['Sydney', -33.87, 151.21],
  ['Seoul', 37.57, 126.98],
  ['Melbourne', -37.81, 144.96],
  ['Jakarta', -6.2, 106.82],
  ['Madrid', 40.42, -3.7],
  ['Berlin', 52.52, 13.4],
  ['Rome', 41.9, 12.5],
  ['Istanbul', 41, 28.97],
  ['Kyiv', 50.45, 30.52],
  ['Riyadh', 24.71, 46.68],
  ['Dakar', 14.72, -17.47],
  ['Buenos Aires', -34.6, -58.38],
  ['Lima', -12.05, -77.04],
  ['Honolulu', 21.31, -157.86],
  ['Reykjavik', 64.14, -21.94],
  ['Tehran', 35.69, 51.39],
  ['Bangkok', 13.76, 100.5],
  ['Bogota', 4.71, -74.07],
  ['Vancouver', 49.28, -123.12],
  ['Karachi', 24.86, 67.01],
  ['Addis Ababa', 9.03, 38.74],
]
const img = async (src) => {
  let a = new Image()
  a.src = 'assets/' + src
  await a.decode()
  return a
}
async function texture() {
  let [night, topo, lines] = await Promise.all([
    img('earth-night.jpg'),
    img('earth-topology.png'),
    get('assets/borders.json'),
  ])
  borders = lines
  let c = document.createElement('canvas')
  c.width = tw = night.width
  c.height = th = night.height
  let g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(night, 0, 0)
  let p = g.getImageData(0, 0, tw, th).data
  g.drawImage(topo, 0, 0, tw, th)
  let q = g.getImageData(0, 0, tw, th).data
  for (let i = 0; i < p.length; i += 4) {
    let a = p[i],
      b = p[i + 1],
      d = p[i + 2],
      alt = q[i],
      slope =
        (alt - q[Math.max(i - 4, 0)]) * 0.75 +
        (alt - q[Math.max(0, i - 4 * tw)]) * 0.48,
      light = Math.min(255, Math.max(0, a - 15, a - d * 0.63) * 1.85),
      m = alt > 1 ? Math.min(1, alt * 0.37) : 0,
      land = m * (17 + alt * 0.18 + slope * 1.3) + b * 0.52
    p[i] = 3 + land * 0.47 + light * 1.25
    p[i + 1] = 10 + land * 1.03 + light * 0.83
    p[i + 2] = 22 + land * 1.36 + d * 0.32 + light * 0.45
  }
  pixels = p
  draw()
}
function stars() {
  const c = sky.getContext('2d')
  let seed = 214
  function rng() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.fillStyle = '#02060e'
  c.fillRect(0, 0, width, height)
  for (let [x, y, r, col] of [
    [0.47, 0.53, 0.62, '#0a2546'],
    [0.75, 0.22, 0.42, '#0b1a32'],
    [0.12, 0.68, 0.4, '#08182b'],
  ]) {
    let g = c.createRadialGradient(
      width * x,
      height * y,
      0,
      width * x,
      height * y,
      width * r,
    )
    g.addColorStop(0, col)
    g.addColorStop(1, 'transparent')
    c.fillStyle = g
    c.fillRect(0, 0, width, height)
  }
  for (let n = 0; n < (width * height) / 335; n++) {
    let x = rng() * width,
      y = rng() * height,
      a = rng() ** 4
    c.beginPath()
    c.arc(x, y, 0.24 + rng() ** 3 * 0.85, 0, TAU)
    c.fillStyle = 'rgba(181,215,255,' + (0.18 + a * 0.77) + ')'
    c.fill()
    if (a > 0.95) {
      let g = c.createRadialGradient(x, y, 0, x, y, 4)
      g.addColorStop(0, '#6aaaff99')
      g.addColorStop(1, '#3d80ff00')
      c.fillStyle = g
      c.fillRect(x - 4, y - 4, 8, 8)
    }
  }
}
let room
function fitMap() {
  return Math.min(0.95, (room * 0.239) / radius)
}
function resize() {
  width = earth.clientWidth
  height = earth.clientHeight
  dpr = Math.min(2, devicePixelRatio)
  for (let c of [sky, earth]) {
    c.width = Math.round(width * dpr)
    c.height = Math.round(height * dpr)
  }
  const left =
      compact() || $('#left').hidden
        ? 0
        : $('#left').getBoundingClientRect().right,
    right =
      compact() || $('#right').hidden
        ? width
        : $('#right').getBoundingClientRect().left
  const top = $('#view').offsetTop + $('#view').offsetHeight,
    base =
      (document.body.classList.contains('immersive')
        ? height
        : $('#timeline').offsetTop) - (width <= 720 ? 54 : 12)
  cx = (left + right) / 2
  cy = (base + top) / 2
  room = right - left
  document.documentElement.style.setProperty('--cx', cx + 'px')
  radius = Math.min((base - top) * 0.467, room * 0.455)
  stars()
  draw()
  histogram()
}
function proj(a, b, k = 1) {
  if (flat)
    return [
      cx + (world * wrap(b - lon)) / 360,
      cy + world * (merc(a) - centerY),
      Math.abs(a) > 85.05113 ? -1 : 1,
    ]
  let v = a * R,
    u = (b - lon) * R,
    cv = Math.cos(v),
    sv = Math.sin(v),
    x = cv * Math.sin(u),
    y = cv * Math.cos(u),
    z = sn * sv + cs * y,
    r = radius * zoom * k
  return [cx + r * x, cy - r * (cs * sv - sn * y), z]
}
function inverse(x, y) {
  if (flat)
    return [
      unmerc(clamp(centerY + (y - cy) / world, 0, 1)),
      wrap(lon + ((x - cx) * 360) / world),
    ]
  x = (x - cx) / (radius * zoom)
  y = (cy - y) / (radius * zoom)
  let q = 1 - x * x - y * y
  if (q < 0) return null
  let z = Math.sqrt(q)
  return [
    Math.asin(clamp(y * cs + z * sn, -1, 1)) / R,
    wrap(lon + Math.atan2(x, z * cs - y * sn) / R),
  ]
}
let base = document.createElement('canvas')
function draw(fast = false) {
  if (!width) return
  cs = Math.cos(lat * R)
  sn = Math.sin(lat * R)
  let r = radius * zoom,
    scale = fast
      ? Math.min(0.65, 400 / (2 * r))
      : Math.min(2, Math.max(dpr, 1.45))
  if (fast) scale = Math.max(scale, 0.45)
  base.width = earth.width
  base.height = earth.height
  let c = base.getContext('2d')
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (flat) {
    zoom = world / (TAU * radius)
    drawLocal(c, fast)
    if (prefs.cables) paths(cables, '#ffcb56af', 1.4)
    drawPoints(fast)
    return
  }
  if (!flat) {
    let halo = c.createRadialGradient(cx, cy, r * 0.96, cx, cy, r * 1.31)
    for (let [v, col] of [
      [0, '#45c8ff'],
      [0.12, '#228effab'],
      [0.19, '#0966dd65'],
      [0.43, '#1752ac2b'],
      [1, '#003d9400'],
    ])
      halo.addColorStop(v, col)
    c.fillStyle = halo
    c.fillRect(0, 0, width, height)
  }
  if (!pixels) return
  let x0 = Math.max(0, Math.floor(cx - r * (flat ? 2 : 1)) - 1),
    x1 = Math.min(width, Math.ceil(cx + r * (flat ? 2 : 1)) + 1),
    y0 = flat ? 0 : Math.max(0, Math.floor(cy - r) - 1),
    y1 = flat ? height : Math.min(height, Math.ceil(cy + r) + 1)
  let tex = document.createElement('canvas'),
    w = (tex.width = Math.ceil((x1 - x0) * scale)),
    h = (tex.height = Math.ceil((y1 - y0) * scale)),
    g = tex.getContext('2d'),
    id = g.createImageData(w, h),
    o = id.data
  for (let j = 0; j < h; j++) {
    let y = (cy - y0 - (j + 0.5) / scale) / r,
      s = 1 - y * y
    for (let i = 0; i < w; i++) {
      const x = (x0 + (i + 0.5) / scale - cx) / r
      if (s < x * x && !flat) continue
      let z = flat ? 1 : Math.sqrt(s - x * x),
        v = flat ? lat + y * 90 : Math.asin(y * cs + z * sn) / R,
        u = flat ? lon + x * 90 : lon + Math.atan2(x, z * cs - y * sn) / R
      if (Math.abs(v) > 90 || (flat && Math.abs(x) > 2)) continue
      let a =
          4 *
          (Math.min(th - 1, Math.floor(((90 - v) * th) / 180)) * tw +
            Math.floor((((u + 540) % 360) * tw) / 360)),
        b = (j * w + i) * 4
      let rim = 1 - z,
        shine = flat ? 0 : Math.max(0, 0.48 + y * 0.44 - x * 0.23),
        blue = rim * rim * (48 + shine * 125),
        edge = rim ** 10 * (72 + shine * 135),
        lum = flat ? 1 : 0.76 + 0.52 * shine + 0.2 * z
      o[b] = pixels[a] * lum + blue * 0.1 + edge * 0.65
      o[b + 1] = pixels[a + 1] * lum + blue * 0.5 + edge
      o[b + 2] = pixels[a + 2] * lum + blue + edge
      o[b + 3] = 255
    }
  }
  g.putImageData(id, 0, 0)
  c.drawImage(tex, x0, y0, w / scale, h / scale)
  function paths(lines, color, lineWidth) {
    c.beginPath()
    c.lineWidth = lineWidth
    c.strokeStyle = color
    for (let line of lines) {
      let last = null
      for (let i = 0; i < line.length; i += fast ? 5 : 1) {
        let [b, a] = line[i],
          [x, y, z] = proj(a, b)
        if (z < 0) {
          last = null
          continue
        }
        if (last === null || Math.abs(x - last) > r) c.moveTo(x, y)
        else c.lineTo(x, y)
        last = x
      }
    }
    c.stroke()
  }
  boundaries(c, fast)
  if (prefs.borders) paths(borders, '#82c8fa66', zoom > 2 ? 0.85 : 0.62)
  if (prefs.cables) paths(cables, '#ffcf5666', 0.8)
  if (!flat) {
    c.beginPath()
    c.arc(cx, cy, r, 0, TAU)
    c.strokeStyle = '#83d8ffef'
    c.lineWidth = 1.35
    c.shadowColor = '#029aff'
    c.shadowBlur = 9
    c.stroke()
    c.shadowBlur = 0
  }
  $('#coords').textContent = coord(lat, lon)
  drawPoints(fast)
}
function satellitePos(e, t) {
  if (e._pos && Math.abs(t - e._posT) < 2) return e._pos
  try {
    let d = new Date(t * 1000),
      pv = satellite.propagate(e.rec, d)
    if (!pv.position) return null
    let g = satellite.eciToGeodetic(pv.position, satellite.gstime(d))
    if (!isFinite(g.latitude) || g.height < 0) return null
    e._pos = [g.latitude / R, g.longitude / R, g.height]
    e._posT = t
    return e._pos
  } catch {
    return null
  }
}
function projectSat(e, t) {
  let p = satellitePos(e, t)
  if (!p) return null
  e.lat = p[0]
  e.lon = p[1]
  e.alt = p[2]
  let [x, y, z] = proj(e.lat, e.lon, 1 + 0.3 * (1 - Math.exp(-e.alt / 2200)))
  if (z < 0 && Math.hypot(x - cx, y - cy) < radius * zoom) return null
  return [x, y, z]
}
function drawPoints(fast = false) {
  if (!width || !pixels) return
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, earth.width, earth.height)
  ctx.drawImage(base, 0, 0)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  let r = radius * zoom
  hit = []
  pins = []
  drawAurora(fast)
  if (liveMode) drawTracks()
  let used = new Set(),
    gap = clamp(radius * 0.27, 54, 94),
    dotGap = clamp(9 / Math.sqrt(zoom), 3, 9)
  let on = (x, y) => x > 0 && x < width && y > 0 && y < height
  function dot(x, y, e, k, rad = 1.8) {
    let key = Math.round(x / dotGap) * 10000 + Math.round(y / dotGap)
    if (used.has(key)) return
    used.add(key)
    let col = types[k].c
    ctx.fillStyle = col + '26'
    ctx.beginPath()
    ctx.arc(x, y, rad * 2.25, 0, TAU)
    ctx.fill()
    ctx.fillStyle = col + 'e6'
    ctx.beginPath()
    ctx.arc(x, y, rad, 0, TAU)
    ctx.fill()
    hit.push({ x, y, e })
  }
  const add = (x, y, e, sat = false, force = false) => {
    if (
      !force &&
      (pins.some((p) => Math.hypot(p.x - x, p.y - y) < gap) || !on(x, y))
    )
      return false
    pins.push({ x, y, e, sat })
    return true
  }
  if (
    selected?.geom?.type === 'Polygon' ||
    selected?.geom?.type === 'MultiPolygon'
  ) {
    let polygons =
      selected.geom.type === 'Polygon'
        ? [selected.geom.coordinates]
        : selected.geom.coordinates
    ctx.fillStyle = '#43d5ff22'
    ctx.strokeStyle = '#78eaff'
    ctx.lineWidth = 1.6
    for (let polygon of polygons)
      for (let path of polygon) {
        ctx.beginPath()
        let last = null
        for (let [b, a] of path) {
          let [x, y, z] = proj(a, b)
          if (z <= 0) {
            last = null
            continue
          }
          if (last == null || Math.abs(x - last) > r) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
          last = x
        }
        ctx.fill()
        ctx.stroke()
      }
  }
  if (selected && selected.category !== 'satellite') {
    const [x, y, z] = proj(selected.lat, selected.lon)
    if (z > 0) add(x, y, selected, false, true)
  }
  let order = [0, 1, 3, 4, 5, 6, 7].filter(
      (k) => k < types.length && k !== satIdx(),
    ),
    active = order.filter((k) => types[k]?.on && byType[k]?.length)
  let options = {}
  for (let k of active) {
    let list = byType[k],
      points = []
    for (let i = 0; i < list.length; i++) {
      let e = list[i]
      if (!Number.isFinite(e.lat) || !Number.isFinite(e.lon)) continue
      let [x, y, z] = proj(e.lat, e.lon)
      if (z < 0.035 || !on(x, y)) continue
      if (
        !topicMode &&
        !liveMode &&
        !flat &&
        k === 1 &&
        zoom < 2 &&
        list.length > 3000 &&
        i % 6
      )
        continue
      if (
        !topicMode &&
        !flat &&
        k === 6 &&
        zoom < 2 &&
        list.length > 1000 &&
        i % 5
      )
        continue
      const prior=used.size
      dot(x, y, e, k, k === 1 ? 1.5 : 1.9)
      if(e.part!=null && used.size===prior) continue
      if (z > 0.23 && (!fast || points.length < 50)) points.push({ x, y, e, z })
    }
    options[k] = points
  }
  {
    let limit = clamp(Math.round(radius / 21), 7, 20)
    for (let pass = 0; pass < limit; pass++) {
      for (let k of [0, 3, 4, 1, 5, 7, 6].filter((k) => k < types.length)) {
        if (pins.length >= limit || !options[k]?.length) continue
        if (pass >= 2 && [3, 7, 5].includes(k) && active.length > 3) continue
        let winner = null,
          score = -Infinity
        for (let p of options[k]) {
          let d = Math.min(
            gap * 2,
            ...pins.map((b) => Math.hypot(b.x - p.x, b.y - p.y)),
          )
          if (d < gap || p.y < 30 || p.y > height - 80) continue
          let rank =
            (d / gap) * 3 +
            p.e.severity * 0.23 +
            p.z * 0.9 +
            (k === 0 && p.e.category.startsWith('aircraft') ? 2 : 0)
          if (rank > score) {
            score = rank
            winner = p
          }
        }
        if (winner) add(winner.x, winner.y, winner.e)
        else options[k] = []
      }
    }
  }
  if (window.drawExtraLayers) drawExtraLayers(ctx, proj, on, hit)
  if (powerOn && outages.length) {
    for (let e of outages) {
      let [x, y, z] = proj(e.lat, e.lon)
      if (z < 0.035 || !on(x, y)) continue
      let rad = clamp(1.5 + Math.log10(e.props.customers_out + 1) * 1.6, 2, 8)
      ctx.fillStyle = '#ffd60a33'
      ctx.beginPath()
      ctx.arc(x, y, rad * 2.2, 0, TAU)
      ctx.fill()
      ctx.fillStyle = '#ffd60ae6'
      ctx.beginPath()
      ctx.arc(x, y, rad, 0, TAU)
      ctx.fill()
      hit.push({ x, y, e })
    }
  }
  if (cellOn && cellTowers.length) {
    ctx.fillStyle = '#ffcf58cc'
    for (let e of cellTowers) {
      if (!Number.isFinite(e.lat) || !Number.isFinite(e.lon)) continue
      let [x, y, z] = proj(e.lat, e.lon)
      if (z < 0.035 || !on(x, y)) continue
      ctx.beginPath()
      ctx.arc(x, y, 1.6, 0, TAU)
      ctx.fill()
      hit.push({ x, y, e })
    }
  }
  if (!topicMode && types[satIdx()]?.on && sats.length) {
    let orbs = [],
      picks = [],
      ss =
        selected?.category === 'satellite'
          ? [selected, ...sats.filter((e) => e !== selected)]
          : sats
    for (let i = 0; i < ss.length; i++) {
      let e = ss[i],
        p = projectSat(e, now)
      if (!p) continue
      let [x, y, z] = p,
        dist = Math.hypot(x - cx, y - cy) / r
      if (!on(x, y)) continue
      if (
        e === selected ||
        ((flat || zoom > 1.5 || (dist > 1.046 && dist < 1.3)) && e.alt < 2500)
      )
        orbs.push({ x, y, e })
      // Original ARGUS satellite view: every satellite as a colored
      // cross at compressed altitude + faint ground-track footprint.
      let col =
        {
          stations: '#7CFC00',
          military: '#ff4d6d',
          resource: '#ffd60a',
          gnss: '#00e5ff',
          weather: '#4da3ff',
          science: '#ff9f1c',
          geo: '#e0aaff',
          starlink: '#f1fa8c',
        }[e.group] || '#bb95ff'
      let [gx, gy, gz] = proj(e.lat, e.lon)
      if (gz > 0.05) {
        ctx.strokeStyle = col + '33'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(gx, gy, clamp(900 / Math.max(e.alt, 300), 2, 7), 0, TAU)
        ctx.stroke()
      }
      ctx.strokeStyle = col
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(x - 3, y)
      ctx.lineTo(x + 3, y)
      ctx.moveTo(x, y - 3)
      ctx.lineTo(x, y + 3)
      ctx.stroke()
      hit.push({ x, y, e })
    }
    for (let p of orbs) {
      if (picks.length >= (flat ? 2 : 4)) break
      if (
        p.e !== selected &&
        picks.some(
          (a) => Math.hypot(a.x - p.x, a.y - p.y) < Math.max(100, r * 1.1),
        )
      )
        continue
      if (!add(p.x, p.y, p.e, true, p.e === selected)) continue
      picks.push(p)
      if (!prefs.orbits) continue
      ctx.beginPath()
      let prev = null,
        period = (TAU / p.e.rec.no) * 60
      for (let j = -150; j <= 150; j++) {
        let a = satellitePos(p.e, now + (j * period) / 300)
        if (!a) {
          prev = null
          continue
        }
        let [x, y, z] = proj(a[0], a[1], 1 + 0.3 * (1 - Math.exp(-a[2] / 2200)))
        if (z < 0 && Math.hypot(x - cx, y - cy) < r) {
          prev = null
          continue
        }
        if (prev === null || Math.abs(x - prev) > r) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
        prev = x
      }
      ctx.lineWidth = 1
      ctx.strokeStyle = p.e === selected ? '#dec2ff' : '#b899ff80'
      ctx.stroke()
    }
  }
  if (zone) {
    ctx.beginPath()
    let delta = zone.km / 6371,
      l = zone.lat * R,
      prev = null
    for (let i = 0; i <= 128; i++) {
      let a = (TAU * i) / 128,
        v = Math.asin(
          Math.sin(l) * Math.cos(delta) +
            Math.cos(l) * Math.sin(delta) * Math.cos(a),
        ),
        b =
          zone.lon +
          Math.atan2(
            Math.sin(a) * Math.sin(delta) * Math.cos(l),
            Math.cos(delta) - Math.sin(l) * Math.sin(v),
          ) /
            R
      let [x, y, z] = proj(v / R, b)
      if (z < 0) {
        prev = null
        continue
      }
      if (prev === null || Math.abs(x - prev) > r) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
      prev = x
    }
    ctx.strokeStyle = '#7feaff'
    ctx.lineWidth = 1.4
    ctx.setLineDash([5, 4])
    ctx.stroke()
    ctx.setLineDash([])
  }
  if (prefs.labels && (!flat || style === 'air' || fallbackMap)) {
    let labs = []
    ctx.font = '500 11px Mono'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#d7e8ffd9'
    ctx.shadowColor = '#030715'
    ctx.shadowBlur = 4
    for (let [name, a, b] of zoom > 3
      ? [
          ...cities,
          ...cityList
            .filter(
              (c) =>
                Math.abs(c[1] - lat) < Math.max(1, 85 / zoom) &&
                Math.abs(wrap(c[2] - lon)) < Math.max(1, 130 / zoom),
            )
            .slice(0, 130)
            .map((c) => [c[0].split(',')[0], c[1], c[2]]),
        ]
      : cities) {
      let [x, y, z] = proj(a, b)
      if (
        !on(x, y) ||
        z < 0.42 ||
        pins.some((p) => Math.abs(p.x - x) < 47 && Math.abs(p.y - y) < 24) ||
        labs.some((p) => Math.hypot(p.x - x, p.y - y) < 90)
      )
        continue
      ctx.fillText(name.toUpperCase(), x, y)
      labs.push({ x, y })
    }
    ctx.shadowBlur = 0
  }
  $('#markers').classList.toggle('quiet', !prefs.glow)
  set(
    '#markers',
    pins
      .map(
        ({ x, y, e, sat }, i) =>
          '<button aria-label="' +
          esc(e.title) +
          '" data-id="' +
          esc(e.id) +
          '" class="pin ' +
          (sat ? 'sat' : e.severity >= 6 || e.category === 'earthquake' ? 'alert' : '') +
          '" style="left:' +
          x +
          'px;top:' +
          y +
          'px;--delay:-' +
          i * 0.3 +
          's;--c:' +
          (types[e.k]?.c || '#fff') +
          '">' +
          svg(types[e.k]?.icon || 'Video') +
          '</button>',
      )
      .join(''),
  )
}
function fly(a, b, z = 1, name = 'Global view', e = null) {
  selected = e
  $('#region').textContent = name
  $('#tip').hidden = true
  if (compact()) {
    collapse('Left', true)
    collapse('Right', true)
  }
  if (z > 2) {
    mapMode(true)
    localMove(a, b, z)
  } else {
    mapMode(false)
    lon = b
    lat = a
    zoom = z
  }
  draw()
}
function zoomBy(f, x = cx, y = cy) {
  if (flat || zoom * f >= 2.2) {
    mapZoom(f, x, y)
  } else {
    let target = inverse(x, y)
    zoom = clamp(zoom * f, 0.65, 2.2)
    if (target && f > 1) {
      let X = (x - cx) / (radius * zoom),
        Y = (cy - y) / (radius * zoom),
        Z = Math.sqrt(Math.max(0, 1 - X * X - Y * Y))
      let v = clamp(
        Math.asin(
          clamp(
            Math.sin(target[0] * R) / Math.max(0.0001, Math.hypot(Z, Y)),
            -1,
            1,
          ),
        ) - Math.atan2(Y, Z),
        -89 * R,
        89 * R,
      )
      lat = v / R
      lon = wrap(
        target[1] - Math.atan2(X, Z * Math.cos(v) - Y * Math.sin(v)) / R,
      )
    }
  }
  draw(true)
  clearTimeout(redrawTimer)
  redrawTimer = setTimeout(() => draw(), 115)
}
function reset() {
  fly(34, -96, 1)
}
$('#home').onclick = reset
$$('[data-view]').forEach(
  (b) =>
    (b.onclick = () => {
      const next = b.dataset.view === '2'
      if (next === flat) return
      if (next) {
        mapMode(true)
        if (zoom <= 1.1) {
          localMove(14, 0, Math.log2(room / 256))
          $('#region').textContent = 'Global view'
        } else
          localMove(
            lat,
            lon,
            Math.log2(
              (TAU * radius * zoom) / 256 / Math.max(0.25, Math.cos(lat * R)),
            ),
          )
      } else {
        mapMode(false)
        zoom = 1
      }
      draw()
    }),
)
$$('[data-tool]').forEach(
  (b) =>
    (b.onclick = () =>
      ({
        plus: () => zoomBy(flat ? 2 : 1.55),
        minus: () => zoomBy(flat ? 0.5 : 1 / 1.55),
        reset,
        focus: focusMode,
      })[b.dataset.tool]()),
)
// Positive screen Y moves the image down. Mercator Y increases southward,
// so the camera moves by the negative of the requested screen displacement.
const dragY = (pixels) => (prefs.reverseDragY ? -pixels : pixels)
let pointers = new Map(),
  start = {},
  dist = () => {
    let [a, b] = [...pointers.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
earth.onpointerdown = (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  earth.setPointerCapture(e.pointerId)
  drag = true
  rotating = false
  start = { x: e.clientX, y: e.clientY, lat, lon, z: zoom, level, flat, world }
  $('#tip').hidden = true
  if (pointers.size === 2) {
    start.d = Math.max(1, dist())
    const [u, v] = [...pointers.values()]
    start.mid = [
      (u.x + v.x) / 2,
      (u.y + v.y) / 2 - earth.getBoundingClientRect().top,
    ]
    start.anchor = inverse(...start.mid) || [lat, lon]
  }
}
function hover(x, y, e) {
  let tip = $('#tip')
  tip.hidden = !e
  if (!e) return
  tip.textContent = headline(e)
  tip.style.left = clamp(x + 16, 4, innerWidth - tip.offsetWidth - 6) + 'px'
  tip.style.top = clamp(y + 14, 5, innerHeight - tip.offsetHeight - 6) + 'px'
}
$('#markers').onpointerover = (e) => {
  let b = e.target.closest('button')
  if (b) hover(e.clientX, e.clientY, idmap.get(b.dataset.id))
}
$('#markers').onpointerout = earth.onpointerleave = () =>
  ($('#tip').hidden = true)
function closest(x, y) {
  return hit.find((p) => (x - p.x) ** 2 + (y - p.y) ** 2 < 36)?.e
}
let frame
earth.onpointermove = (e) => {
  const x = e.offsetX,
    y = e.offsetY
  if (!drag) {
    let ll = inverse(x, y)
    readPosition(...(ll || [lat, lon]))
    let p = closest(x, y)
    earth.style.cursor = p ? 'pointer' : 'grab'
    hover(e.clientX, e.clientY, p)
    return
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 2) {
    let f = dist() / start.d
    if (start.flat || start.z * f >= 2.2) {
      mapMode(true)
      let next = clamp(
        (start.flat
          ? start.level
          : Math.log2(
              (TAU * radius * start.z) /
                256 /
                Math.max(0.25, Math.cos(start.lat * R)),
            )) + Math.log2(f),
        1,
        19,
      )
      let [u, v] = [...pointers.values()],
        x = (u.x + v.x) / 2,
        y = (u.y + v.y) / 2 - earth.getBoundingClientRect().top
      // Reverse only midpoint translation, keeping the pinch anchor fixed.
      y = start.mid[1] + dragY(y - start.mid[1])
      let size = 256 * 2 ** next
      localMove(
        unmerc(merc(start.anchor[0]) - (y - cy) / size),
        start.anchor[1] - ((x - cx) * 360) / size,
        next,
      )
    } else {
      mapMode(false)
      zoom = clamp(start.z * f, 0.65, 2.2)
    }
    rotating = true
  } else {
    let dx = e.clientX - start.x,
      dy = dragY(e.clientY - start.y)
    if (Math.abs(dx) + Math.abs(dy) < 4) return
    rotating = true
    if (flat) {
      localMove(
        unmerc(merc(start.lat) - dy / start.world),
        start.lon - (dx * 360) / start.world,
        level,
      )
    } else {
      let factor = 65 / (radius * zoom)
      lon = wrap(start.lon - dx * factor)
      lat = clamp(start.lat + dy * factor, -89, 89)
    }
  }
  $('#region').textContent = flat ? 'Map view' : 'Global view'
  if (!frame)
    frame = requestAnimationFrame(() => {
      frame = null
      draw(drag)
    })
}
earth.onpointerup = earth.onpointercancel = (e) => {
  pointers.delete(e.pointerId)
  if (pointers.size) {
    let a = [...pointers.values()][0]
    start = { x: a.x, y: a.y, lat, lon, z: zoom, level, flat, world }
    return
  }
  drag = false
  if (rotating) draw()
  else {
    let p = closest(e.offsetX, e.offsetY)
    if (p) detail(p)
  }
}
function wheel(e) {
  e.preventDefault()
  let f = Math.exp(
    -clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1), -220, 220) *
      (flat ? 0.0042 : 0.0026),
  )
  zoomBy(f, e.clientX, e.clientY - earth.getBoundingClientRect().top)
}
earth.onwheel = wheel
$('#markers').onwheel = wheel
earth.ondblclick = (e) => zoomBy(2, e.offsetX, e.offsetY)
document.addEventListener('keydown', (e) => {
  if (modal.open || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key === '/') {
    e.preventDefault()
    searchBox()
  }
  if (e.key.toLowerCase() === 'f') focusMode()
  if (e.key === '+' || e.key === '=') zoomBy(1.25)
  if (e.key === '-') zoomBy(0.8)
  if (e.target.matches('select,input')) return
  if (e.key.startsWith('Arrow')) {
    if (flat) {
      e.preventDefault()
      localMove(
        unmerc(
          centerY + ({ ArrowDown: 100, ArrowUp: -100 }[e.key] || 0) / world,
        ),
        lon +
          (({ ArrowRight: 100, ArrowLeft: -100 }[e.key] || 0) * 360) / world,
        level,
      )
      draw()
      return
    }
    e.preventDefault()
    lon = wrap(lon + ({ ArrowRight: 10, ArrowLeft: -10 }[e.key] || 0) / zoom)
    lat = clamp(
      lat + ({ ArrowUp: 10, ArrowDown: -10 }[e.key] || 0) / zoom,
      -89,
      89,
    )
    draw()
  }
})
let narrow = compact()
window.onresize = () => {
  if (narrow !== compact()) {
    document.body.classList.remove('immersive')
    narrow = compact()
    collapse('Left', narrow)
    collapse('Right', narrow)
  }
  resize()
}
if (narrow) {
  collapse('Left', true)
  collapse('Right', true)
}
resize()
async function init() {
  let [
    geo,
    rec,
    streams,
    tle,
    ca,
    co,
    st,
    settings,
    lines,
    scenes,
    alertPoints,
  ] = await Promise.all(
    [
      'events-geo',
      'events-recent',
      'streams',
      'tle',
      'cameras',
      'collectors',
      'stats',
      'settings',
      'geojson-submarine_cable',
      'geojson-imagery_scene',
      'geojson-weather_alert',
    ].map((k) =>
      (k==='events-geo' ? data('stats').then(d=>d.complete_export ? {events:[]} : data(k)) : data(k)).catch((error) => {
        // Reject missing parts instead of silently displaying an incomplete layer.
        throw error
      }),
    ),
  )
  stats = st
  until = Math.max(st.generated, streams.generated)
  now = until
  sources = co
  cables = lines.features.flatMap((f) =>
    f.geometry.type === 'MultiLineString'
      ? f.geometry.coordinates
      : [f.geometry.coordinates],
  )
  areas = [
    ...settings.aois.map((a) => [a.name, a.lat, a.lon]),
    ['Suez Canal', 30.85, 32.32],
    ['Panama Canal', 9.02, -79.62],
    ['Gallatin, TN', 36.388, -86.447, '', 13],
    ['Sumner County, TN', 36.47, -86.46, '', 9],
    ['Tennessee', 35.8, -86.5],
    ...cities.filter((a) => a[0] !== 'Gallatin, TN'),
  ]
  events = mergeArchive(
    st.complete_export ? rec.events : [...geo.events, ...rec.events, ...streams.events],
    scenes,
    alertPoints,
  )
    .map(bindEvent)
    .sort((a, b) => b.ts - a.ts)
  cats = [...new Map(events.map((e) => [e.category, e.k])).entries()].sort()
  cellTowers = events.filter((e) => e.category === 'cell_tower')
  $('#cellCount').textContent = num(cellTowers.length)
  cams = ca.cameras.map((e) =>
    bindEvent({
      ...e,
      id: 'cam-' + e.id,
      title: e.name,
      place: e.place || (e.state ? e.city + ', ' + e.state : e.city + ', ' + ({ CALTRANS: 'CA', NYCDOT: 'NY', TFL_JAMCAMS: 'UK', FINTRAFFIC: 'Finland' }[e.source_id] || e.country)),
      category: 'camera',
      source: e.source_id,
      k: 8,
    }),
  )
  cams.forEach((e) => (e.k = 8))
  AGE.aircraft = events.filter((e) => e.category.startsWith('aircraft'))
  AGE.ships = events.filter((e) => e.category.includes('vessel'))
  AGE.cameras = cams
  for (let k of ['aircraft', 'ships', 'cameras']) {
    let el = $('#cnt-' + k)
    if (el) el.textContent = num(AGE[k].length)
  }
  for (let [group, list] of Object.entries(tle.groups))
    for (let s of list) {
      let e = bindEvent({
        ...s,
        id: 'sat-' + group + s.norad,
        group,
        source: group,
        title: s.name,
        category: 'satellite',
        rec: satellite.twoline2satrec(s.l1, s.l2),
      })
      sats.push(e)
      projectSat(e, now)
    }
  startPublicFeeds()
  draw()
}
Promise.all([texture(), init()])
  .then(() => ($('#loader').hidden = true))
  .catch((err) => {
    console.error(err)
    set(
      '#loader',
      'Unable to load archive. <button onclick="location.reload()">Retry</button>',
    )
  })
