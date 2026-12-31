'use strict'
// Extra AGE layers (Tony 2026-12-27): aircraft, ships, cameras, Flock,
// lightning, river gauges, fire perimeters, GPS jamming, ISS passes, brief.
const EXTRA = {
  aircraft: { color: '#42d6ff', rad: 2 },
  ships: { color: '#2ee6bf', rad: 1.6 },
  cameras: { color: '#f472b6', rad: 2.7 },
  flock: { color: '#fb923c', rad: 1.3, file: 'flock' },
  lightning: { color: '#facc15', rad: 2.2, file: 'lightning' },
  gauges: { color: '#38bdf8', rad: 1.6, file: 'gauges' },
  perimeters: { color: '#ff6b35', rad: 4.5, file: 'perimeters', poly: true },
  gpsjam: { color: '#e879f9', rad: 2.6, file: 'gpsjam' },
  frontline: { color: '#ef4444', rad: 3, file: 'frontline', poly: true },
  international_military: { color:'#ff8459',rad:3, routed:true },
  crime: { color:'#cf9bff',rad:3, routed:true },
  protest: { color:'#f1c570',rad:3, routed:true },
  needs_review: { color:'#94a6bb',rad:2.5, routed:true },
  firms: { color: '#fb7185', rad: 2.2, file: 'firms' },
  milair: { color: '#93c5fd', rad: 2.6, file: 'milair' },

  internet: {color:'#5fddfc',rad:4,service:true},
  phone: {color:'#ffad79',rad:5,service:true},
  disease: { color: '#a3e635', rad: 4, file: 'disease' },
}
for (let k of Object.keys(EXTRA)) AGE[k] = AGE[k] || []
const extraOn = {}
let routedLoad
async function loadReports(){
  if(routedLoad)return routedLoad
  routedLoad=(async()=>{
    const groups=Object.fromEntries(Object.keys(ROUTE.labels).map(k=>[k,[]]))
    const seen=new Set()
    const responses=await Promise.allSettled(['conflict','gdelt'].map(data))
    for(const {value:d} of responses){
      if(!d)continue
      for(const row of d.events){
        if(seen.has(row.id))continue
        seen.add(row.id)
        const e=bindEvent({...row,ts:row.ts||d.generated,snapshotTime:!row.ts})
        e.extra='snapshot-'+e.category
        groups[e.category]?.push(e)
        if(seen.size%600===0)await new Promise(resolve=>setTimeout(resolve,0))
      }
    }
    const failures=responses.filter(r=>r.status==='rejected').length
    for(const k in groups){
      AGE[k]=groups[k]
      const el=$('#cnt-'+k)
      el.textContent=failures===2?'err':(k==='international_military'?num(groups[k].filter(e=>Number.isFinite(e.lat)).length)+' / ':'')+num(groups[k].length)+(failures?'*':'')
      el.title=failures?'Incomplete snapshot. Toggle to retry.':'Snapshot · '+ROUTE.labels[k]
    }
    if(failures)routedLoad=null
  })()
  return routedLoad
}
async function loadExtra(k) {
  if(k==='cameras'&&!cams.length){
    if(systems.get('cameras')==='Failed')loadSnapshot(true)
    notice('Camera locations loading…')
    return
  }
  if(EXTRA[k].service)return MONITOR.load()
  if(EXTRA[k].routed)return loadReports()
  let cfg = EXTRA[k]
  if (!cfg.file || AGE[k].length) return
  let el = $('#cnt-' + k)
  if (el) el.textContent = '…'
  try {
    let d = await (await fetch('data/' + cfg.file + '.json')).json()
    AGE[k] = (d.events || d.points || []).map((e) =>
      Array.isArray(e)
        ? {
            id: k + '-' + e[0] + ',' + e[1],
            title: 'Flock Safety ALPR camera',
            category: 'flock_alpr',
            source: 'OpenStreetMap',
            lat: e[0],
            lon: e[1],
            k: 7,
            props: {},snapshotTime:true,overlay:k,
            severity: 3,
            ts: d.generated || now,
          }
        : {
      ...e,
      k: 7,
      props: e.props || {},snapshotTime:!e.ts,overlay:k,
      severity: e.severity ?? 3,
            ts: e.ts || d.generated || now,
          },
    )
    if(k==='disease')for(const e of AGE[k]){HEALTH.apply(e);e.monitorLayer=k}
    AGE[k].forEach((e) => idmap.set(e.id, e))
    if (el) el.textContent = k==='disease'?AGE[k].filter(e=>Number.isFinite(e.lat)).length+'/'+AGE[k].length:num(d.count ?? AGE[k].length)
  } catch {
    if (el) el.textContent = 'err'
  }
}
for (let k of Object.keys(EXTRA)) {
  let b = $('#lyr-' + k)
  if (!b) continue
  b.onclick = async () => {
    extraOn[k] = !extraOn[k]
    b.setAttribute('aria-checked', extraOn[k])
    if(k==='gauges'&&types===publicTypes)refresh(false)
    if (extraOn[k]) await loadExtra(k)
    drawPoints()
  }
}
window.drawExtraLayers = (ctx, proj, on, hit) => {
  for (let [k, cfg] of Object.entries(EXTRA)) {
    if (!extraOn[k] || !AGE[k]?.length) continue
    for (let e of AGE[k]) {
      if (cfg.poly && e.geom) {
        ctx.strokeStyle = cfg.color + 'cc'
        ctx.fillStyle = cfg.color + '2e'
        ctx.lineWidth = 1.2
        for (let ring of e.geom) {
          ctx.beginPath()
          let started = false
          for (let [lon, lat] of ring) {
            let [x, y, z] = proj(lat, lon)
            if (z < 0.02 || !on(x, y)) {
              started = false
              continue
            }
            if (!started) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
            started = true
          }
          ctx.fill()
          ctx.stroke()
        }
      }
      if(cfg.service&&(!MONITOR.active(e)||e.snapshot==="Unavailable"))continue
      if (!Number.isFinite(e.lat) || !Number.isFinite(e.lon)) continue
      let [x, y, z] = proj(e.lat, e.lon)
      if (z < 0.035 || !on(x, y)) continue
      ctx.fillStyle = cfg.color + 'd9'
      ctx.beginPath()
      ctx.arc(x, y, cfg.rad, 0, TAU)
      if(k==='disease'||cfg.service||e.props?.geo_basis?.startsWith('Event wording')){ctx.strokeStyle=cfg.color;ctx.lineWidth=1.8;ctx.stroke()}
      else ctx.fill()
      hit.push({ x, y, e })
    }
  }
}
// --- ISS passes over Gallatin, TN (36.388, -86.447) ---
$('#issPasses').onclick = () => {
  let iss = sats.find((e) => String(e.norad) === '25544') || sats.find((e) => /ISS \(ZARYA\)/.test(e.title))
  if (!iss) return show('ISS passes', '<p>ISS TLE not loaded yet.</p>')
  let obs = {
      latitude: 36.388 * R,
      longitude: -86.447 * R,
      height: 0.15,
    },
    passes = [],
    cur = null,
    t0 = Math.floor(Date.now() / 1000)
  for (let t = t0; t < t0 + 3 * 86400 && passes.length < 8; t += 30) {
    let d = new Date(t * 1000),
      pv = satellite.propagate(iss.rec, d)
    if (!pv.position) continue
    let ecf = satellite.eciToEcf(pv.position, satellite.gstime(d)),
      look = satellite.ecfToLookAngles(obs, ecf),
      el = look.elevation / R
    if (el > 10) {
      if (!cur) cur = { start: t, maxEl: el, az: look.azimuth / R }
      cur.maxEl = Math.max(cur.maxEl, el)
      cur.end = t
    } else if (cur) {
      passes.push(cur)
      cur = null
    }
  }
  if (cur) passes.push(cur)
  let fmt = (t) =>
    new Date(t * 1000).toLocaleString('en-US', {
      timeZone: 'America/Chicago',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
  show(
    'ISS passes — Gallatin, TN',
    '<p>Next passes above 10° elevation (next 3 days), Central time. Brightest near dawn/dusk.</p>' +
      (passes.length
        ? '<ul>' +
          passes
            .map(
              (p) =>
                '<li><b>' +
                fmt(p.start) +
                '</b> – ' +
                fmt(p.end) +
                ' · max elevation ' +
                Math.round(p.maxEl) +
                '°</li>',
            )
            .join('') +
          '</ul>'
        : '<p>No passes above 10° in next 3 days.</p>'),
  )
}
// --- Daily brief ---
$('#dailyBrief').onclick = () => {
  const cutoff = (HIST.active?now:liveMode ? instant() : until) - 86400
  const pool = [...events].filter(e=>e.severity>=5 && e.ts>cutoff && e.ts<=cutoff+86400)
    .sort((a,b)=>b.severity-a.severity || b.ts-a.ts)
  const pick = (list,n)=>briefGroups(list).slice(0,n)
  let global = pick(pool, 10),
    us = pick(
      pool.filter(
        (e) =>
          e.country === 'US' ||
          (e.lat > 18 && e.lat < 72 && e.lon > -170 && e.lon < -60),
      ),
      10,
    )
  let line = (e, i) =>
    i +
    1 +
    '. [' +
    e.severity.toFixed(1) +
    '] ' +
    e.title +
    ' (' +
    e.category + ') · ' + e.source + (e.related>1 ? ' · '+e.related+' reports' : '') + (e.url ? '\n   '+e.url : '')
  let text =
    'OMNISCOPE — DAILY BRIEF\n' +
    (liveMode?'LIVE':'ARCHIVE') + ' · ' + new Date((cutoff+86400)*1000).toLocaleString('en-US', { timeZone: 'America/Chicago' }) +
    ' CT\n\nTOP GLOBAL\n' +
    global.map(line).join('\n') +
    '\n\nTOP US\n' +
    us.map(line).join('\n') +
    (!HIST.active && outages.length && outages[0].fips
      ? '\n\nPOWER OUTAGES: ' +
        num(outages.reduce((s, e) => s + e.props.customers_out, 0)) +
        ' customers out (' +
        outages.length +
        ' counties)'
      : '') +
    '\n\nSeverity is Omniscope display priority.'
  show(
    'Daily brief',
    '<textarea id="briefText" rows="22" style="width:100%">' +
      esc(text) +
      '</textarea><div class="bar"><button id="copyBrief">Copy brief</button></div>',
    true,
  )
  $('#copyBrief').onclick = async () => {
    await navigator.clipboard.writeText($('#briefText').value)
    notice('Brief copied')
  }
}
// All map layers on/off (Tony 2026-12-28)
let allOn = false
$('#allLayers').onclick = async () => {
  allOn = !types.some(t=>t.on) && (HIST.active || !document.querySelector('#lyr-cameras[aria-checked=true],#geography [role=switch][aria-checked=true]'))
  $('#allLayers').setAttribute('aria-checked', allOn)
  types.forEach((t) => (t.on = allOn))
  if(HIST.active){refresh();return}
  $$('#lyr-cameras,#geography .layer[role="switch"]:not([data-layer])').forEach((b) => {
    if (['rain','wind'].includes(b.id)&&allOn)return
    if (b.getAttribute('aria-checked') !== String(allOn)) b.click()
  })
  refresh()
}
