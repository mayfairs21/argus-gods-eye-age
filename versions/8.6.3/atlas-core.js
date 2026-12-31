'use strict'
window.National=(()=>{
 const root='https://3dhp.nationalmap.gov/arcgis/rest/services/usgs_3dhp_all/FeatureServer/'
 const services={
  flow:[root+50,'USGS 3DHP · Flowlines','#36ccff',10],
  body:[root+60,'USGS 3DHP · Waterbodies','#50acff',10],
  basin:['https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/6','USGS · Watershed boundaries','#bbaeef',9],
  wet:['https://fwspublicservices.wim.usgs.gov/wetlandsmapservice/rest/services/Wetlands/MapServer/0','USFWS · Wetlands','#61dfa0',12],
  nav:['https://services7.arcgis.com/n1YM8pTrFmm7L4hs/ArcGIS/rest/services/Waterway_Networks/FeatureServer/1','USACE · Navigation network','#ffce79',6],
  flood:['https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28','FEMA · Mapped hazards','#ff7d88',12],
  quality:['https://gispub.epa.gov/arcgis/rest/services/OW/ATTAINS_Assessment/MapServer/1','EPA · Assessments','#d1ed68',10]
 }
 for(const i of [0,2])services['quality'+i]=[services.quality[0].slice(0,-1)+i,...services.quality.slice(1)]
 for(const [k,v] of [['quality','lines'],['quality0','points'],['quality2','areas']])services[k][1]='EPA · Assessment '+v
 const names={Nuclear:['N','#f9a5ff'],Hydro:['H','#53c7ff'],'Pumped hydro':['P','#67faea'],Gas:['G','#ffaf61'],Coal:['C','#c8cadb'],Oil:['O','#f57f89'],Solar:['S','#ffdd49'],Wind:['W','#87f7b6'],Geothermal:['T','#fa8b62'],Biomass:['B','#a2e365'],Battery:['+','#b4a2ff'],Other:['•','#99adbf']}
 const mem=new Map(),arcCache=new Map()
 async function request(url,signal){
  for(let i=0;i<3;i++)try{
   const r=await fetch(url,{signal:signal?AbortSignal.any([signal,AbortSignal.timeout(26000)]):AbortSignal.timeout(26000)})
   if(!r.ok)throw Error(r.status);return r
  }catch(e){if(signal?.aborted||i===2)throw e;await new Promise(ok=>setTimeout(ok,750*2**i))}
 }
 function load(path){
  const k=path.includes('.')?path:path+'.json'
  const age=/^(now|grid|odin|usgs|nwps|sources|days|archive)/.test(k)?900000:86400000
  if(!mem.has(k)||Date.now()-mem.get(k).at>age){
   const promise=request('atlas/'+k).then(async r=>k.endsWith('.bin')?JSON.parse(new TextDecoder().decode(fflate.gunzipSync(new Uint8Array(await r.arrayBuffer())))):r.json()).catch(e=>{mem.delete(k);throw e})
   mem.set(k,{promise,at:Date.now()})
  }
  return mem.get(k).promise
 }
 const overlaps=(a,b)=>a[0]<=b[2]&&b[0]<=a[2]&&a[1]<=b[3]&&b[1]<=a[3]
 const inside=(p,b)=>p.x!=null&&p.y!=null&&p.x>=b[0]&&p.x<=b[2]&&p.y>=b[1]&&p.y<=b[3]
 async function counties(box,ids){
  const rows=(await load('counties')).filter(([id,n,s,b])=>(!ids||ids.has(id))&&overlaps(b,box))
  const states=[...new Set(rows.map(r=>r[2]))]
  const shapes=new Map((await Promise.all(states.map(s=>load('county/'+s+'.bin')))).flat())
  return rows.map(([id,name,state,b])=>({id,name,state,b,g:shapes.get(id)}))
 }
 const pointName=f=>{const p=f.properties;return p.gnisidlabel||p.name||p.RIVERNAME||p.LINKNAME||p.assessmentunitname||p.WETLAND_TYPE||(p.FLD_ZONE?'Flood zone '+p.FLD_ZONE:p.featuretypelabel)||'Unnamed feature'}
 const pretty=(n,d=1)=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:d}):'—'
 const time=t=>!t?'Unknown time':new Date(typeof t==='number'&&t<1e11?t*1000:t).toLocaleString('en-US',{timeZone:'America/Chicago',timeZoneName:'short',dateStyle:undefined,month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})
 function outage(r,now=Date.now()/1000){
  if(!r||r[1]==null)return 'No county report'
  return pretty(r[1])+' out'+(r[2]>0&&r[2]>=r[1]?' · '+pretty(100*r[1]/r[2],3)+'%':' · denominator unavailable')+(now-r[0]>1800?' · stale':'')+' · '+time(r[0])
 }
 async function query(k,box,where='1=1',signal,precision=6){
  const key=JSON.stringify([k,box,where,precision]),cached=arcCache.get(key)
  if(cached&&Date.now()-cached.at<86400000)return cached.rows
  const opt={where,outFields:'*',outSR:4326,orderByFields:'OBJECTID',resultRecordCount:500,geometryPrecision:precision,f:'geojson'}
  if(box)Object.assign(opt,{geometry:box.join(','),geometryType:box.length===2?'esriGeometryPoint':'esriGeometryEnvelope',inSR:4326,spatialRel:'esriSpatialRelIntersects'})
  let offset=0,seen=new Set(),rows=[]
  while(true){
   const url=services[k][0]+'/query?'+new URLSearchParams({...opt,resultOffset:offset})
   const local=location.hostname==='127.0.0.1'&&location.port
   const page=await (await request(local?'/atlas-query/'+k+'?'+url.split('?')[1]:url,signal).catch(err=>{if(local&&!signal?.aborted)return request(url,signal);throw err})).json()
   if(!Array.isArray(page.features))throw Error(page.error?.message||'Service unavailable')
   const before=seen.size
   for(const f of page.features){
    const id=f.properties.OBJECTID??f.properties.objectid??f.id
    if(id==null)throw Error('Missing source identifier')
    if(seen.has(id))continue
    seen.add(id)
    if(f.geometry)rows.push({...f,k,at:Date.now()})
   }
   const more=page.properties?.exceededTransferLimit??page.exceededTransferLimit
   if(!more&&page.features.length<500)break
   if(seen.size===before)throw Error('Incomplete service pagination')
   offset+=page.features.length
  }
  arcCache.set(key,{rows,at:Date.now()})
  while(arcCache.size>1&&(arcCache.size>24||[...arcCache.values()].reduce((s,e)=>s+e.rows.length,0)>25000))arcCache.delete(arcCache.keys().next().value)
  return rows
 }
 async function gauges(){
  const [u,n]=await Promise.allSettled([load('usgs.bin'),load('nwps.bin')])
  if(!u.value&&!n.value)throw Error()
  const rows=Object.entries(u.value||{}).map(([id,[x,y,obs]])=>({id,x,y,obs,name:'USGS '+id}))
  for(const [lid,name,x,y,actual,forecast] of n.value||[])rows.push({lid,name,x,y,actual,forecast})
  rows.coverage=[u.value?'USGS':'USGS missing',n.value?'NWPS':'NWPS missing'].join(' · ')
  return rows
 }
 const genMix=r=>r?Object.entries(r[4]).map(([n,x])=>n+' '+pretty(x)).join(' · ')||'No fuel breakdown':''
 return {load,request,services,names,overlaps,inside,counties,pointName,pretty,time,outage,query,gauges,genMix}
})()
