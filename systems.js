'use strict'
// Keep source identity, distinguishing separate measurement times and places.
function distinctReports(rows){
  const unique=new Map()
  for(const e of rows){
    const k=JSON.stringify([e.id,e.ts,e.lat,e.lon])
    if(!unique.has(k)) unique.set(k,e)
  }
  return [...unique.values()]
}
function briefGroups(rows){
  const normalized=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
  const groups=new Map(),result=[]
  for(const e of rows){
    let place=Number.isFinite(e.lat) && Number.isFinite(e.lon) ? e.lat.toFixed(2)+','+e.lon.toFixed(2) : normalized(e.city||e.props?.area||e.country||e.id)
    const k=[e.category,place,normalized(e.title)].join('|')
    let a=groups.get(k)
    if(a&&Math.abs(e.ts-a.ts)<=3600) a.related++
    else {const item={...e,related:1};groups.set(k,item);result.push(item)}
  }
  return result
}
const systems=new Map()
let preview812=false,waiting812=false
function bundled812(name){
  const encoded=window[name]
  if(!encoded)return null
  try{
    const raw=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(fflate.gunzipSync(raw)))
  }catch(err){console.warn('Packaged copy unavailable',name,err);return null}
}
function starter812(){
  if(archiveList.length)return
  const copy=bundled812('reportBackup812')
  if(!copy?.events?.length)return
  archiveTime=copy.generated
  archiveList=copy.events.map(e=>bindEvent({...e,props:e.props||{},severity:e.severity??1}))
  preview812=true
}
function status812(){
  const el=$('#status812')
  const file=location.protocol==='file:'
  el.hidden=!file&&(HIST.active||topicMode||(!waiting812&&(!preview812||liveMode)))
  if(el.hidden)return
  const working=keysFor('map').some(k=>state[k].busy)
  el.querySelector('span').textContent=file?'Limited mode. Open Start-Omniscope.cmd for full data.':
    (preview812?'Packaged sample':'Dated archive')+(waiting812?(working?' · Connecting to live feeds':' · No current reports'):'')
  $('#retry812').hidden=file
}
$('#retry812').onclick=()=>{
  if(!ready)return
  changeMode(true)
  pollPublic(true)
  if(!navigator.onLine)notice('Offline · retry when connected')
}
$('#camBrowse812').onclick=()=>catalog('cams')
function updateCameraCount812(){
  $('#cnt-cameras').textContent=cams.length?num(cams.length):systems.get('cameras')==='Failed'?'Retry':'Loading…'
}
function installCameras812(rows,backup=false){
  const next=[]
  for(const e of rows){
    if(e?.id==null||!Number.isFinite(e.lat)||!Number.isFinite(e.lon))continue
    next.push(bindEvent({...e,id:'cam-'+e.id,title:e.name||e.city||'Camera',category:'camera',place:e.place||[e.city,e.state].filter(Boolean).join(', ')}))
  }
  if(!next.length)throw Error('Camera coordinates missing')
  try{if(typeof addWebcams==='function')addWebcams(next)}catch(err){console.warn('Supplemental cameras unavailable',err)}
  cams=AGE.cameras=next
  updateCameraCount812()
  systems.set('cameras',num(next.length)+(backup?' sites · packaged fallback':' sites'))
  document.dispatchEvent(new Event('webcamsUpdated'))
  if(typeof refreshWebcams==='function'&&location.protocol!=='file:')refreshWebcams(next)
  if(extraOn.cameras)drawPoints()
}
async function loadCameras812(retry){
  if(retry && modules.cameras && cams.length)return
  
  function restore(){
    if(cams.length)return
    const rows=bundled812('cameraBackup812')
    if(rows?.length){installCameras812(rows,true)}
  }
  const timer=setTimeout(()=>{try{restore()}catch(err){console.warn('Camera backup unavailable',err)}},4500)
  try{
    const d=await moduleData('cameras',x=>Array.isArray(x?.cameras)&&x.cameras.length)
    if(d)installCameras812(d.cameras)
    else restore()
  }catch(err){
    console.warn('Camera load failed',err)
    delete modules.cameras
    restore()
  }finally{
    clearTimeout(timer)
    if(!cams.length)systems.set('cameras','Failed')
    else if(!modules.cameras)systems.set('cameras',num(cams.length)+' sites · packaged fallback')
    updateCameraCount812()
    systemStatus()
  }
}
let snapshotBusy=false
function systemStatus(){
  status812()
  const bad=[...systems.values()].filter(x=>x==='Failed').length
  const el=$('#system')
  const engine=AGE4.gpuReady?'WebGL 2':'Canvas'
  el.textContent=engine+(bad?' · '+bad+' failed':snapshotBusy?' · Sync':' · Status')
  el.classList.toggle('bad',!!bad)
  const origin=$('#origin')
  origin.textContent=HIST.active?'Historical replay · '+num(visible.length)+' shown':topicMode?'Layer selection':liveMode?(navigator.onLine?'Live · '+num(events.length)+' reports':'Offline · last received'):(archiveList.length?'Archive · '+date(archiveTime)+' · '+num(archiveList.length):'Archive unavailable')
  if($('#sysTable')) set('#sysTable',[...systems].map(([key,s])=>'<div><span>'+esc(key)+'</span><b class="'+(s==='Failed'?'bad':'')+'">'+esc(s)+'</b></div>').join(''))
}
function systemPanel(){
  show('System health · Omniscope 8.6.3','<div class="bar">'+btn('retryAge','RefreshCw','Retry failed modules')+btn('feedsAge','Radio','Live source health')+'</div><p class="note">The archive, including camera locations and satellite elements, is a dated snapshot. Live sources refresh separately. Extra map layers use snapshot dates. GFS wind has its own model time.</p><div id="sysTable"></div>')
  $('#retryAge').onclick=()=>{if(snapshotBusy)return notice('Import in progress'); loadSnapshot(true);pollPublic(true)}
  $('#feedsAge').onclick=()=>openHub('sources')
  systemStatus()
}
const modules={}
async function moduleData(key,test){
  if(modules[key])return modules[key]
  systems.set(key,'Loading')
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),90000)
  try{
    const r=await fetch('data/'+key+'.json',{signal:controller.signal})
    if(!r.ok)throw Error('Missing')
    const d=await r.json()
    if(!test(d))throw Error('Invalid data')
    systems.set(key,'Ready')
    return modules[key]=d
  }catch{systems.set(key,'Failed');return null}
  finally{clearTimeout(timeout);systemStatus()}
}
let orbitDate=0
async function orbitCatalog(){
  // The local backup also works on deployments where /data is proxied to a VM.
  const primary=moduleData('tle',x=>!!x?.groups)
  let backup=null
  try{
    const res=await fetch('assets/orbits.gz')
    if(!res.ok)throw Error('Missing orbit backup')
    const bytes=new Uint8Array(await res.arrayBuffer())
    backup=JSON.parse(new TextDecoder().decode(bytes[0]===31?fflate.gunzipSync(bytes):bytes))
    if(!sats.length)loadSatellites(backup)
  }catch(err){console.warn('Orbit backup unavailable',err)}
  const d=await primary
  if(d&&(!sats.length||!d.updated||Number(d.updated)>=orbitDate)){
    if(!sats.length||Number(d.updated)!==orbitDate)loadSatellites(d)
    if(!sats.length&&backup)loadSatellites(backup)
  }
  if(!sats.length||!d)delete modules.tle
  systems.set('tle',sats.length?num(sats.length)+' orbits'+(orbitDate?' · '+date(orbitDate):''):'Failed')
  systemStatus()
}
function loadSatellites(tle){
  if(!tle)return
  orbitDate=Number(tle.updated)||0
  sats=[]
  const norads=new Set()
  for(const [group,arr] of Object.entries(tle.groups)){
    if(!Array.isArray(arr))continue
    for(const s of arr){
      if(!s?.l1||!s.l2||!s.norad||norads.has(s.norad))continue
      try{
        const rec=satellite.twoline2satrec(s.l1,s.l2)
        if(!(rec.no>0))continue
        const e=bindEvent({id:'sat-'+group+s.norad,group,source:group,title:s.name||String(s.norad),category:'satellite',rec,norad:s.norad,accessible:!!s.a})
        sats.push(e);norads.add(s.norad)
      }catch{}
    }
  }
  sats.sort((a,b)=>(b.accessible-a.accessible));systems.set('tle',num(sats.length)+' orbits · '+num(sats.filter(e=>e.accessible).length)+' data-accessible (green)')
  if(ready) refresh(false)
}
async function loadSnapshot(retry=false){
  if(snapshotBusy)return
  for(const k of ['streams','events-geo']) if(systems.get(k)==='Failed')systems.delete(k)
  snapshotBusy=true
  const arr=Array.isArray, withEvents=x=>arr(x?.events),withFeatures=x=>arr(x?.features)
  const run=async(key,test,fn)=>{
    if(retry && modules[key])return
    try{const d=await moduleData(key,test);if(d)await fn(d)}
    catch{delete modules[key];systems.set(key,'Failed')}
    systemStatus()
  }
  const work=[
    orbitCatalog(),
    run('settings',x=>arr(x?.aois),x=>{areas.unshift(...x.aois.filter(a=>a?.name&&Number.isFinite(a.lat)&&Number.isFinite(a.lon)).map(a=>[a.name,a.lat,a.lon]))}),
    run('geojson-submarine_cable',withFeatures,x=>{cables=x.features.flatMap(f=>f.geometry?.type==='MultiLineString'?f.geometry.coordinates:f.geometry?.type==='LineString'?[f.geometry.coordinates]:[]);if(prefs.cables)draw()}),
    run('collectors',arr,x=>sources=x),
    loadCameras812(retry),
    (async()=>{
      const st=await moduleData('stats',x=>Number.isFinite(x?.generated))
      stats=st||{total:0}
      let [rec,geo,streams,scenes,warnings]=await Promise.all([
        moduleData('events-recent',withEvents),
        st?.complete_export?null:moduleData('events-geo',withEvents),
        st?.complete_export?null:moduleData('streams',withEvents),
        moduleData('geojson-imagery_scene',withFeatures),
        moduleData('geojson-weather_alert',withFeatures)
      ])
      if(st?.complete_export&&!rec)streams=await moduleData('streams',withEvents)
      const records=[...(geo?.events||[]),...(rec?.events||[]),...(streams?.events||[])].filter(e=>e?.id!=null&&typeof e.category==='string'&&typeof e.title==='string')
      const safe=x=>({features:(x?.features||[]).filter(f=>f?.properties?.id && f.geometry?.coordinates?.length)})
      const merged=mergeArchive(records,safe(scenes),safe(warnings))
      const next=[]
      for(let i=0;i<merged.length;i++){
        const e=merged[i]
        if(e.title&&e.category){e.props ||= {}; e.severity??=1; next.push(bindEvent(e))}
        if(i%5000===4999)await new Promise(r=>setTimeout(r,0))
      }
      if(!next.length||(!rec?.events?.length&&!streams?.events?.length&&!geo?.events?.length)){
        systems.set('Catalog','Failed')
        if(!archiveList.length&&next.length)archiveList=next
        return
      }
      preview812=false
      archiveList=next.sort((a,b)=>b.ts-a.ts)
      archiveTime=Math.max(st?.generated||0,rec?.generated||0,streams?.generated||0)||archiveList[0]?.ts||instant()
      cellTowers=next.filter(e=>e.category==='cell_tower')
      AGE.aircraft=next.filter(e=>e.category.startsWith('aircraft'))
      AGE.ships=next.filter(e=>e.category.includes('vessel'))
      for(const k of ['ships','aircraft'])$('#cnt-'+k).textContent=num(AGE[k].length)
      $('#cellCount').textContent=num(cellTowers.length)
      systems.set('Catalog',num(next.length)+' records')
      if(!liveMode&&!topicMode&&!HIST.active){events=archiveList;until=archiveTime;cats=[...new Map(events.map(e=>[e.category,e.k]))].sort();refresh()}
      else if(liveMode && !topicMode && !HIST.active && !events.length)commitPublic()
      else drawPoints()
      if(!liveMode&&!topicMode&&!HIST.active)$('#dl')?.reloadCatalog?.()
      systemStatus()
    })().catch(err=>{systems.set('Catalog','Failed');console.warn('Archive unavailable',err)})
  ]
  systemStatus()
  await Promise.allSettled(work)
  snapshotBusy=false
  systemStatus()
  if(!archiveList.length&&!liveMode&&!topicMode&&!HIST.active){changeMode(true,true);notice('No archive loaded · switched to live feeds')}
}
function bootSystems(){
  stats={total:0}
  until=now=Math.floor(instant())
  areas=[['Suez Canal',30.85,32.32],['Panama Canal',9.02,-79.62],['Gallatin, TN',36.388,-86.447,'',13],['Sumner County, TN',36.47,-86.46,'',9],['Tennessee',35.8,-86.5],...cities.filter(a=>a[0]!=='Gallatin, TN')]
  $('#system').onclick=systemPanel
  AGE4.setup()
  startPublicFeeds()
  $('#loader').hidden=true
  loadSnapshot().catch(err=>{snapshotBusy=false;systemStatus();console.warn('Snapshot load',err)})
  window.addEventListener('offline',systemStatus)
  window.addEventListener('online',()=>{for(const k of allKeys)if(state[k].failed)state[k].due=0;pollPublic();systemStatus()})
}
