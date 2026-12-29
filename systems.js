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
let snapshotBusy=false
function systemStatus(){
  const bad=[...systems.values()].filter(x=>x==='Failed').length
  const el=$('#system')
  const engine=AGE4.gpuReady?'WebGL 2':'Canvas'
  el.textContent=engine+(bad?' · '+bad+' failed':snapshotBusy?' · Sync':' · Status')
  el.classList.toggle('bad',!!bad)
  const origin=$('#origin')
  origin.textContent=HIST.active?'Historical replay · '+num(visible.length)+' shown':topicMode?'Layer selection':liveMode?(navigator.onLine?'Live · '+num(events.length)+' reports':'Offline · last received'):(snapshotBusy?'Archive · importing…':archiveList.length?'Archive · '+date(archiveTime)+' · '+num(archiveList.length):'Archive unavailable')
  if($('#sysTable')) set('#sysTable',[...systems].map(([key,s])=>'<div><span>'+esc(key)+'</span><b class="'+(s==='Failed'?'bad':'')+'">'+esc(s)+'</b></div>').join(''))
}
function systemPanel(){
  show('System health · Omniscope 7.1','<div class="bar">'+btn('retryAge','RefreshCw','Retry failed modules')+btn('feedsAge','Radio','Live source health')+'</div><p class="note">The archive, including camera locations and satellite elements, is a dated snapshot. Live sources refresh separately. Extra map layers use snapshot dates. GFS wind has its own model time.</p><div id="sysTable"></div>')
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
function loadSatellites(tle){
  if(!tle)return
  sats=[]
  const norads=new Set()
  for(const [group,arr] of Object.entries(tle.groups)){
    if(!Array.isArray(arr))continue
    for(const s of arr){
      if(!s?.l1||!s.l2||!s.norad||norads.has(s.norad))continue
      try{
        const rec=satellite.twoline2satrec(s.l1,s.l2)
        if(!(rec.no>0))continue
        const e=bindEvent({id:'sat-'+group+s.norad,group,source:group,title:s.name||String(s.norad),category:'satellite',rec,norad:s.norad})
        sats.push(e);norads.add(s.norad);projectSat(e,now)
      }catch{}
    }
  }
  systems.set('tle',num(sats.length)+' orbits')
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
    run('tle',x=>!!x?.groups,loadSatellites),
    run('settings',x=>arr(x?.aois),x=>{areas.unshift(...x.aois.filter(a=>a?.name&&Number.isFinite(a.lat)&&Number.isFinite(a.lon)).map(a=>[a.name,a.lat,a.lon]))}),
    run('geojson-submarine_cable',withFeatures,x=>{cables=x.features.flatMap(f=>f.geometry?.type==='MultiLineString'?f.geometry.coordinates:f.geometry?.type==='LineString'?[f.geometry.coordinates]:[]);if(prefs.cables)draw()}),
    run('collectors',arr,x=>sources=x),
    run('cameras',x=>arr(x?.cameras),async x=>{
      const next=[]
      for(let i=0;i<x.cameras.length;i++){
        const e=x.cameras[i]
        if(e&&e.id!=null)next.push(bindEvent({...e,id:'cam-'+e.id,title:e.name||e.city||'Camera',category:'camera',place:e.place||[e.city,e.state].filter(Boolean).join(', ')}))
        if(i%4000===3999)await new Promise(r=>setTimeout(r,0))
      }
      cams=AGE.cameras=next
      $('#cnt-cameras').textContent=num(cams.length)
      systems.set('cameras',num(cams.length)+' sites')
      if(extraOn.cameras)drawPoints()
    }),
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
      archiveList=next.sort((a,b)=>b.ts-a.ts)
      archiveTime=Math.max(st?.generated||0,rec?.generated||0,streams?.generated||0)||archiveList[0]?.ts||instant()
      cellTowers=next.filter(e=>e.category==='cell_tower')
      AGE.aircraft=next.filter(e=>e.category.startsWith('aircraft'))
      AGE.ships=next.filter(e=>e.category.includes('vessel'))
      for(const k of ['ships','aircraft'])$('#cnt-'+k).textContent=num(AGE[k].length)
      $('#cellCount').textContent=num(cellTowers.length)
      systems.set('Catalog',num(next.length)+' records')
      if(!liveMode&&!topicMode&&!HIST.active){events=archiveList;until=archiveTime;cats=[...new Map(events.map(e=>[e.category,e.k]))].sort();refresh()}
      else drawPoints()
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
  loadSnapshot().then(()=>{
    setTimeout(()=>{
      if(liveMode&&!topicMode&&!playing&&portion===1&&archiveList.length&&!events.length&&(!navigator.onLine||keysFor('map').every(k=>!enabled(k)||state[k].failed))){
        changeMode(false,true);notice('Live map feeds unavailable · showing dated archive')
      }
    },2800)
  })
  window.addEventListener('offline',systemStatus)
  window.addEventListener('online',()=>{for(const k of allKeys)if(state[k].failed)state[k].due=0;pollPublic();systemStatus()})
}
