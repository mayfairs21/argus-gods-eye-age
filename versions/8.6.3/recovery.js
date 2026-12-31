'use strict'
;(()=>{
const R=Recovery,D=RecoveryData,$=id=>document.getElementById(id)
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const fmt=v=>v==null?'—':v.toLocaleString('en-US'),pct=v=>Math.round(v*100)+'%'
const utc=t=>new Date(t*1000).toISOString().slice(0,16).replace('T',' ')+' UTC'
const ct=t=>new Date(t*1000).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Chicago',timeZoneName:'short'})
const stamp=t=>t?utc(t)+' · '+ct(t):'Undated'
const now=()=>Math.floor(Date.now()/1000)
const icon=k=>'<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round">'+icons[k]+'</svg>'
const button=(id,label,cl='')=>'<button id="'+id+'" class="'+cl+'">'+label+'</button>'
const option=(v,l,s)=>'<option value="'+esc(v)+'" '+(v===s?'selected':'')+'>'+esc(l)+'</option>'
const metrics=rows=>'<div class="metrics">'+rows.map(([v,k])=>'<div><b>'+esc(v)+'</b><small>'+esc(k)+'</small></div>').join('')+'</div>'
const call=s=>'<div class="call">'+s+'</div>'
const dot=k=>'<i class="dot" style="background:'+map.palette[k]+'"></i>'
const kinds=Object.keys(R.kinds)
const tabs=[['Crosshair','Impact'],['Activity','Restoration'],['HeartPulse','Assistance'],['ScanLine','Compare'],['Network','Cascading risk']]
const labels={partial:'Disrupted',out:'Out',normal:'Normal report',restored:'Confirmed restored',unknown:'Unknown',missing:'No report',stale:'Stale report',conflict:'Conflicting'}
const empty=()=>({features:[],reports:[]})
let internet=[],stateNames={}
let tab=0,mode='archive',code='47165',counties,idx,archive=[],published=empty(),local=empty(),demo,features=[],rows=[],power=[],selection=[],analysis,rad=2,ref=0,offset=0,category='',pair=null,threshold=15,arming='',openList=[],ready=false,fetchId=0,timer,baseRisk=25,coupling=15,loadError='',fieldError='',storageError=''
const remote={},pending=new Set(),cache={},key='omniscope.recovery.69'
const isDemo=()=>mode==='demo',isField=()=>mode==='field'
const map=RecoveryMap($('surface'),moved,mapClick)
const county=()=>counties[code][2]
const on=(id,fn)=>{if($(id))$(id).onclick=fn}
function toast(s){
  clearTimeout(timer);$('message').textContent=s;$('message').hidden=false
  timer=setTimeout(()=>$('message').hidden=true,5800)
}
function dialog(html){$('content').innerHTML=html;$('dialog').showModal()}
on('close',()=>$('dialog').close())
function save(){
  try{localStorage.setItem(key,JSON.stringify(local,(k,v)=>k==='bbox'?undefined:v));storageError=''}
  catch{storageError='Local storage unavailable or full. Export field data before leaving.';toast(storageError)}
}
function download(name,d){
  const url=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}))
  const a=document.createElement('a');a.download=name;a.href=url;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
async function packed(path){
  const r=await fetch(path,{cache:'no-store'})
  if(!r.ok)throw Error('Cannot read '+path)
  return JSON.parse(new TextDecoder().decode(fflate.gunzipSync(new Uint8Array(await r.arrayBuffer()))))
}
async function loadPower(){
  const id=++fetchId,file=idx.power[code.slice(0,2)]
  power=[];loadError=file?'Reading power history…':''
  render()
  if(!file||isDemo()){loadError='';return}
  try{
    const d=cache[file]??=await packed('recovery/'+file)
    if(id!==fetchId)return
    power=R.powerRows(code,d[code]||[],idx.scans);loadError=''
  }catch{if(id!==fetchId)return;loadError='Power history unavailable'}
  render()
}
function setCounty(id){
  if(!counties[id])return
  code=id;map.county=county();$('place').value=county()
  selection=[];offset=0;arming='';$('peek').hidden=true
  if(isDemo())selection=demo.features.filter(f=>R.kind(f)==='flood')
  center();loadPower()
}
function center(){
  if(isDemo())return map.fit(demo.pair.box)
  const bound=map.counties.find(a=>a[0]+', '+a[1]===county())
  if(bound)map.fit(bound[4],11)
  else map.jump(counties[code].slice(0,2),10)
}
let lastCounty='47165'
function switchMode(v){
  const preserve=mode==='archive'&&v==='field'&&selection.length?[...selection]:null
  if(!isDemo())lastCounty=code
  mode=v;$('mode').value=v
  ref=isField()?now():idx.asOf
  $('place').disabled=isDemo()
  $('import').disabled=isDemo()
  map.pair=isDemo()?demo.pair:isField()?pair:null
  map.enabled.clear();for(const k of kinds)map.enabled.add(k)
  map.cells=[];map.towns=isDemo()?demo.towns:map.locations
  map.dates=[ref-8*86400,ref-86400].map(t=>new Date(t*1000).toISOString().slice(0,10))
  category='';map.base=$('base').value='atlas'
  setCounty(isDemo()?'47165':lastCounty)
  if(preserve)choose(preserve)
}
function moved(){
  if(!ready)return
  $('peek').hidden=true
  if(tab===0||tab===2)panel()
}
function mapClick(pt,f){
  if(arming){
    const intent=arming;arming=''
    if(intent==='aid'){panel();addAid(pt)}
    else flag(pt,'Manual review')
    return
  }
  if(!f&&!map.compare){
    const polys=map.data.filter(q=>map.enabled.has(R.kind(q))&&/Polygon/.test(q.geometry.type)&&R.overlap(q.bbox,[...pt,...pt])&&turf.booleanPointInPolygon(pt,q))
    f=polys.find(q=>R.kind(q)==='flood')||polys.at(-1)
  }
  if(f)peek(f)
  else $('peek').hidden=true
}
function peek(f){
  const p=f.properties
  $('peek').hidden=false
  $('peek').innerHTML=button('unpeek','×')+'<b>'+esc(p.name)+'</b><p>'+esc([p.status,p.note].filter(Boolean).join(' · '))+'</p><small>'+esc(p.source)+'<br>'+stamp(p.time)+'</small>'+
    (/^https:\/\//i.test(p.url)?'<a target="_blank" rel="noopener noreferrer" href="'+esc(p.url)+'">Source ↗</a>':'')+
    (['flood','report','track','warning'].includes(p.kind)?button('screen','Assess area','wide'):'')
  on('unpeek',()=>$('peek').hidden=true)
  on('screen',()=>{show(0);choose([f])})
}
function show(i){
  tab=i;arming='';$('peek').hidden=$('layerbox').hidden=true
  document.querySelector('aside').scrollTop=0
  render()
}
function render(){
  if(!ready)return
  if(isField())ref=now()
  const extra=isField()?[published,local,...Object.values(remote).map(v=>({features:v.items,reports:[]}))]:[]
  features=isDemo()?[...demo.features]:[...archive,...extra.flatMap(x=>x.features).filter(f=>!f.properties.time||f.properties.time<=ref)]
  rows=(isDemo()?demo.reports:[...power,...extra.flatMap(x=>x.reports)]).filter(r=>r.county===code&&r.time<=ref).sort((a,b)=>a.time-b.time)
  $('asof').innerHTML=(isDemo()?'FICTIONAL TRAINING • ':isField()?'Desk time • ':'Archive as of • ')+stamp(ref)+(isField()?'<br>History through '+stamp(idx.asOf):'')
  $('tag').textContent=isDemo()?'EXERCISE ONLY':isField()?'CHECK TIMESTAMPS':'30-DAY ARCHIVE'
  $('tabs').innerHTML=tabs.map(([i,t],n)=>'<button data-tab="'+n+'" class="'+(n===tab?'active':'')+'">'+icon(i)+t+'</button>').join('')
  document.querySelectorAll('[data-tab]').forEach(el=>el.onclick=()=>show(+el.dataset.tab))
  map.compare=tab===3;$('comparison').hidden=!map.compare;$('legend').hidden=map.compare
  $('base').disabled=map.compare||isDemo()
  $('layers').disabled=map.compare
  map.osm=isField()&&!!remote.osm
  const order=['population','warning','flood','road','building','track','report',...R.aid,'flag']
  for(const f of features)if(!f.bbox)f.bbox=turf.bbox(f)
  const visible=features.filter(f=>tab!==2||!category||!R.aid.includes(R.kind(f))||R.kind(f)===category)
  map.data=visible.sort((a,b)=>order.indexOf(R.kind(a))-order.indexOf(R.kind(b)))
  selection=selection.filter(f=>features.includes(f))
  assess()
  layerList();panel();map.paint()
}
function layerList(){
  const counts={}
  for(const f of map.data)counts[R.kind(f)]=(counts[R.kind(f)]||0)+1
  $('layerbox').innerHTML=kinds.map(k=>'<label><input type="checkbox" value="'+k+'" '+(map.enabled.has(k)?'checked':'')+'>'+dot(k)+R.kinds[k]+' · '+(counts[k]||0)+'</label>').join('')+'<small>Display only. Analysis uses all loaded assets.</small>'
  $('legend').innerHTML=kinds.filter(k=>counts[k]&&map.enabled.has(k)).map(k=>'<span class="key">'+dot(k)+R.kinds[k]+'</span>').join('')+(selection.length?'<span class="good">╌ Screened area</span>':'')
  $('layerbox').onchange=e=>{const k=e.target.value;map.enabled[e.target.checked?'add':'delete'](k);layerList();map.paint()}
}
function assess(){
  map.zone=null;analysis=null;map.hits=new Set()
  if(!selection.length)return
  try{
    map.zone=R.footprint(selection,rad)
    analysis=R.assess(map.zone,features,map.towns)
    map.hits=analysis.hits
  }catch{toast('Spatial calculation failed. Check geometry or select a smaller area.')}
}
function choose(fs){
  selection=fs;$('peek').hidden=true
  for(const f of fs)map.enabled.add(R.kind(f))
  render()
  if(map.zone)map.fit(turf.bbox(map.zone),16)
  document.querySelector('aside').scrollTop=0
}
function panel(){
  openList=[]
  const headings=['Impact assessment','Service restoration','Community assistance','Damage comparison','Cascading risk']
  $('panel').innerHTML='<div class="eye">Disaster recovery &nbsp;/&nbsp; 0'+(tab+1)+'</div><h1>'+headings[tab]+'</h1>'+
    (isDemo()?call('Fictional exercise near Gallatin. All sites, reports and exposure figures are simulated.'):isField()?(fieldError?call(esc(fieldError)):'')+(storageError?call(storageError):''):'')+
    [impact,restoration,assistance,compare,risk][tab]()
  document.querySelectorAll('[data-item]').forEach(b=>b.onclick=()=>{
    const f=openList[+b.dataset.item]
    if(['flood','track','report','warning'].includes(R.kind(f))){if(tab!==0)show(0);choose([f])}
    else{map.enabled.add(R.kind(f));map.jump(f.geometry.coordinates,14);peek(f);layerList()}
  })
  document.querySelectorAll('[data-source]').forEach(b=>b.onclick=()=>request(b.dataset.source))
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>switchMode(b.dataset.mode))
  document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>show(+b.dataset.go))
  if(tab===0)impactEvents()
  if(tab===1)restorationEvents()
  if(tab===2)aidEvents()
  if(tab===3)compareEvents()
  if(tab===4)riskEvents()
}
function list(fs){
  return '<div class="scroll">'+fs.map(f=>{
    const p=f.properties,i=openList.push(f)-1
    return '<button class="row '+(selection.includes(f)?'selected':'')+'" data-item="'+i+'">'+dot(p.kind)+'<span>'+esc(p.name)+'<small>'+esc(R.kinds[p.kind])+' · '+esc(p.status||p.source)+'</small><small>'+stamp(p.time)+'</small></span>›</button>'
  }).join('')+'</div>'
}
function sources(keys){
  if(!isField())return isDemo()?'':'<div class="bar"><button data-mode="field">Current desk</button><button class="primary" data-mode="demo">Try exercise</button></div>'
  const names={osm:'Buildings + roads',population:'Census tracts',flood:'NOAA flood',shelter:'FEMA shelters',assistance:'FEMA centers'}
  return '<div class="bar">'+keys.map(k=>'<button data-source="'+k+'" '+(pending.has(k)?'disabled':'')+'>'+(pending.has(k)?'Loading…':names[k])+'</button>').join('')+'</div>'+
    keys.map(k=>remote[k]?'<p>'+names[k]+' · '+remote[k].items.length+' loaded '+stamp(remote[k].time)+(remote[k].skipped?' · '+remote[k].skipped+' unclosed ways skipped':'')+'</p>':'').join('')
}
async function request(k){
  const box=map.bounds(),time=now()
  pending.add(k);panel()
  try{
    const result=k==='osm'?await D.osm(box):{items:await D.arc(k,R.aid.includes(k)?null:box,time)}
    remote[k]={...result,time,box}
    if(isField()){
      if(k==='flood'&&result.items.length)selection=result.items
      for(const f of result.items)map.enabled.add(R.kind(f))
      toast(result.items.length?result.items.length+' features received':'No features returned. Coverage may be incomplete.')
    }
  }catch(e){toast('Source unavailable • '+e.message+(remote[k]?' • prior data retained':''))}
  finally{pending.delete(k);render()}
}
function impact(){
  const box=map.bounds(),hazards=features.filter(f=>['report','warning','track','flood'].includes(R.kind(f)))
  const nearby=hazards.filter(f=>R.overlap(turf.bbox(f),box)).sort((a,b)=>b.properties.time-a.properties.time)
  const trackNames=[...new Set(hazards.filter(f=>R.kind(f)==='track').map(f=>f.properties.name))]
  const a=analysis,k=selection.length?R.kind(selection[0]):''
  const zoneBox=map.zone?turf.bbox(map.zone):null
  const area=remote.osm?.box
  const partial=isField()&&zoneBox&&area&&!(area[0]<=zoneBox[0]&&area[1]<=zoneBox[1]&&area[2]>=zoneBox[2]&&area[3]>=zoneBox[3])
  const n=key=>a?.loaded[key]&&(!partial||a.counts[key])?fmt(a.counts[key]||0):'—'
  const selectionTitle=selection.length>1&&k==='track'?selection[0].properties.name+' · '+selection.length+' segments':selection.length>1?selection.length+' selected features':selection[0]?.properties.name
  return (selection.length?
   '<div class="spread"><b>'+esc(selectionTitle)+'</b>'+button('clear','Clear')+'</div><small>'+esc(selection[0].properties.source)+' · '+stamp(selection[0].properties.time)+'</small>'+
   (selection.length===1&&selection[0].properties.note?'<p>'+esc(selection[0].properties.note)+'</p>':'')+
   (k==='track'||k==='report'?'<label>Screening radius in km <input id="radius" type="number" style="width:78px" min="0.1" max="100" step=".1" value="'+rad+'"></label><p>A planning buffer around reported locations. Actual impact boundaries are unknown.</p>':k==='warning'?call('This bulletin covers a warning or advisory area. It does not establish inundation.'):'<p>Extent from the selected source. Verify flood depth and timing separately.</p>')+
   (a?metrics([[fmt(+a.km2.toFixed(2)),'Area · km²'],[fmt(a.people),'Est. residents'],[n('building'),'Buildings touched'],[n('road'),'Road features touched']])+
     (partial?call('The selected area extends beyond the last OpenStreetMap query. Building and road counts may be incomplete.'):'')+
     (a.overlapping?call('Overlapping population areas detected. Total withheld to avoid double counting.'):a.tracts.length?'<p>Population coverage · '+pct(Math.min(1,a.coverage))+' of the selected area.</p>':'')+
     '<p>Only loaded assets count. A dash means no usable coverage. Population assumes an even distribution inside each intersected area.</p>'+
     (R.aid.some(k=>a.counts[k])?call('Aid locations inside the area • '+R.aid.filter(k=>a.counts[k]).map(k=>R.kinds[k]+' '+a.counts[k]).join(' · ')):'')+
     '<b>Community centers</b><p>'+esc(a.towns.join(' · ')||'No mapped center inside this area')+'</p>'+
     (a.tracts.length?'<details><summary>Population estimates by area</summary>'+a.tracts.map(t=>'<p>'+esc(t.name)+' · '+fmt(t.estimate)+' residents · '+pct(t.share)+' overlap</p>').join('')+'</details>':'')+
     (a.roads.length?'<details><summary>Roads to check</summary><p>'+esc(a.roads.join(' · '))+'</p></details>':'')+
     '<div class="bar">'+button('refit','Fit area')+button('inspect','Compare scenes')+'</div>':call('No exposure calculation available.')) :
   '<p>Choose a report, storm path or polygon to screen for nearby communities and infrastructure.</p>'+
   metrics([[fmt(nearby.length),'Hazards in view'],[fmt(features.filter(f=>R.kind(f)==='flood').length),'Flood extents loaded']]))+
   (isDemo()?'':'<h2>Load assets for this view</h2>'+sources(['osm','population','flood'])+'<p>'+(isField()?'Query a neighborhood for © OpenStreetMap ways. Census 2020 tracts and NOAA experimental inundation have limited coverage. Each request replaces that source’s previous area.':'Switch to Current desk for online layers and field records. Archive alerts may have expired.')+'</p>')+
   '<h2>Hazards in view</h2>'+
   (trackNames.length?'<select id="tracks" aria-label="Storm tracks"><option value="">Find a storm track…</option>'+trackNames.map(n=>option(n,n)).join('')+'</select>':'')+
   (nearby.length?list(nearby):'<p>No hazard features in this view. Zoom out or import a local extent.</p>')+
   (nearby.filter(f=>R.kind(f)==='flood').length>1?button('union','Combine visible flood polygons','wide'):'')+
   '<p>Bulletins and storm reports are historical evidence. Verify local conditions before acting.</p>'
}
function impactEvents(){
  on('clear',()=>choose([]));on('refit',()=>map.fit(turf.bbox(map.zone)));on('inspect',()=>show(3))
  if($('tracks'))$('tracks').onchange=e=>{if(e.target.value)choose(features.filter(f=>R.kind(f)==='track'&&f.properties.name===e.target.value))}
  if($('radius'))$('radius').onchange=e=>{rad=Math.min(100,Math.max(.1,+e.target.value||2));choose(selection)}
  on('union',()=>choose(features.filter(f=>R.kind(f)==='flood'&&R.overlap(turf.bbox(f),map.bounds()))))
}
const statesAt=t=>R.services.map(s=>({...R.status(rows,s,t),service:s}))
function restoration(){
  const t=ref-offset*3600,states=statesAt(t)
  const street=features.filter(f=>f.properties.county===code&&R.kind(f)==='report'&&f.properties.time<=t&&/\b(?:road|roadway|route|highway|bridge|street|interstate|lane|traffic|closed|closure|impassable)\b/i.test(f.properties.note)).sort((a,b)=>b.properties.time-a.properties.time)
  const state=stateNames[county().split(', ').at(-1)]
  const region=isDemo()?[]:internet.filter(r=>r.ts<=t&&r.country==='US'&&r.place===state)
  return '<p>'+esc(county())+' · '+stamp(t)+'</p>'+
    '<div class="spread"><small>−7 days</small><b>'+(offset?offset+' h earlier':'Latest')+'</b><small>Reference time</small></div>'+
    '<input type="range" id="time" aria-label="Hours since start of week" min="0" max="168" value="'+(168-offset)+'">'+
    (loadError&&!isDemo()?call(esc(loadError)):'')+
    states.map((s,i)=>{
      const history=rows.filter(r=>r.service===s.service&&r.time<=t).reverse()
      const bins=Array.from({length:24},(_,j)=>{
        const when=t-(23-j)*3600,st=R.status(history,s.service,when).status
        return '<i class="'+st+'" title="'+stamp(when)+' · '+labels[st]+'"></i>'
      }).join('')
      const count=r=>r.affected==null?'':fmt(r.affected)+(r.total!=null?' / '+fmt(r.total):'')+' affected · '
      return '<div class="spread"><b>'+s.service+'</b><strong class="'+s.status+'">'+labels[s.status]+'</strong></div><div class="timeline">'+bins+'</div>'+
        (s.time?'<small>'+count(s)+esc(s.source)+'<br>'+stamp(s.time)+'</small>':'')+
        (history.length?'<details><summary>'+fmt(history.length)+' observations</summary><div class="scroll">'+history.map(r=>'<p>'+stamp(r.time)+'<br>'+count(r)+labels[r.status]+' · '+esc(r.source)+'</p>').join('')+'</div></details>':'<p>No observation at this time.</p>')
    }).join('')+
    '<p>24 hourly readings per row. Green indicates normal or confirmed restored, amber disruption, red outage, gray missing or stale. Reports expire after six hours. Missing county scans never confirm restoration.</p>'+
    '<div class="bar">'+(isField()?button('addReport','Log report','primary'):sources([]))+'<button data-go="4">Cascading risk →</button></div>'+
    (street.length?'<details><summary>Road mentions in storm reports · '+street.length+'</summary><p>Historical leads only. Check the date and wording.</p>'+street.map(f=>'<p>'+esc(f.properties.note)+'<br>'+stamp(f.properties.time)+'</p>').join('')+'</details>':'')+
    (region.length?'<details><summary>State internet context · IODA</summary>'+region.map(r=>'<p>'+esc(r.place)+' · '+esc(r.status)+'<br>'+stamp(r.ts)+'</p>').join('')+'<p>State coverage cannot establish county restoration.</p></details>':'')+
    '<p>County reports describe the selected county, even when you move the map. Water, internet and transportation require local observations. Power readings represent affected customer accounts.</p>'
}
function restorationEvents(){
  $('time').oninput=e=>{offset=168-Number(e.target.value);$('time').previousElementSibling.querySelector('b').textContent=offset?offset+' h earlier':'Latest'}
  $('time').onchange=()=>panel()
  on('addReport',()=>{
    dialog('<h2>Log a service report</h2><p>'+esc(county())+'</p><form id="reportForm">'+
      '<label>Service<select name="service">'+R.services.map(v=>option(v,v)).join('')+'</select></label>'+
      '<label>Status<select name="status">'+['out','partial','normal','restored','unknown'].map(v=>option(v,labels[v])).join('')+'</select></label>'+
      '<label>Source or reference<input required name="source" maxlength="160"></label>'+
      '<label>Observation time · UTC<input type="datetime-local" required name="when" max="'+new Date().toISOString().slice(0,16)+'" value="'+new Date().toISOString().slice(0,16)+'"></label>'+
      '<label>Affected units, if known<input type="number" min="0" name="affected"></label>'+
      '<label><input style="width:auto;display:inline" type="checkbox" name="proof"> A source explicitly confirmed restoration</label><button class="primary">Save locally</button><p id="error"></p></form>')
    $('reportForm').onsubmit=e=>{
      e.preventDefault()
      const d=Object.fromEntries(new FormData(e.target))
      try{
        const r={service:d.service,status:d.status,source:d.source.trim(),confirmed:!!d.proof,county:code,time:Date.parse(d.when+'Z')/1000,affected:d.affected===''?null:+d.affected}
        R.validate({features:[],reports:[r]})
        local.reports.push(r);save();offset=0;$('dialog').close();render()
      }catch(err){$('error').textContent=err.message}
    }
  })
}
function assistance(){
  const box=map.bounds()
  const listAll=features.filter(f=>R.aid.includes(R.kind(f))&&(!category||R.kind(f)===category))
  const sites=listAll.filter(f=>R.overlap(turf.bbox(f),box))
  return '<p>Check hours, capacity and access with the provider before traveling. Listings may be out of date.</p>'+
    sources(['shelter','assistance'])+
    (isField()?'<p>FEMA searches cover US open listings. Add cooling centers and distribution sites from local authorities.</p>'+button('addAid',arming==='aid'?'Cancel placing site':'＋ Add site on map','wide'):'')+
    (arming==='aid'?call('Select a point on the map to place a site.'):'')+
    '<h2>Resource directory</h2><select id="category" aria-label="Resource type">'+option('','All resource types',category)+R.aid.map(k=>option(k,R.kinds[k],category)).join('')+'</select>'+
    metrics([[sites.length,'In view'],[listAll.length,'Loaded']])+(listAll.length?button('allAid','Fit all resources','wide'):'')+
    (sites.length?list(sites):'<p>No matching sites in view. An empty list does not establish that help is unavailable.</p>')+
    '<h2>Public resources</h2><a class="row" href="https://www.disasterassistance.gov/" target="_blank" rel="noopener">DisasterAssistance.gov ↗</a><a class="row" href="https://egateway.fema.gov/ESF6/DRCLocator" target="_blank" rel="noopener">FEMA recovery center locator ↗</a><a class="row" href="https://www.211.org/" target="_blank" rel="noopener">211 community resources ↗</a>'
}
function aidEvents(){
  $('category').onchange=e=>{category=e.target.value;render()}
  on('allAid',()=>map.fit(turf.bbox(turf.featureCollection(features.filter(f=>R.aid.includes(R.kind(f))&&(!category||R.kind(f)===category)))),14))
  on('addAid',()=>{arming=arming==='aid'?'':'aid';panel()})
}
function addAid(pt){
  dialog('<h2>Add local resource</h2><p>'+pt.slice().reverse().map(x=>x.toFixed(5)).join(', ')+'</p><form id="aidForm"><label>Type<select name="kind">'+R.aid.map(k=>option(k,R.kinds[k],category)).join('')+'</select></label>'+
    '<label>Site name<input name="name" required maxlength="120"></label><label>Source<input name="source" required maxlength="180"></label>'+
    '<label>Status<select name="status"><option>Unverified</option><option>Reported open</option><option>Closed</option></select></label><label>Address, hours or access notes<input name="note" maxlength="400"></label><button class="primary">Save locally</button></form>')
  $('aidForm').onsubmit=e=>{
    e.preventDefault()
    const f=R.point(pt,{...Object.fromEntries(new FormData(e.target)),time:now()})
    local.features.push(f);category='';map.enabled.add(R.kind(f));save();$('dialog').close();render();peek(f)
  }
}
function risk(){
  const t=ref-offset*3600,states=statesAt(t),r=R.outlook(states,baseRisk/100,coupling/100)
  const history=R.precedent(rows,t,r.active)
  return '<p>'+esc(county())+' · '+stamp(t)+'</p><h2>Disruption extending another 24 hours</h2>'+
   (history?'<p>'+(history.rate==null?'Too few comparable observations to estimate a local rate.':'<b class="good">'+pct(history.rate)+' observed with disruption at +24 h</b>')+' '+history.persisted+' of '+history.observed+' known outcomes. '+(history.matched-history.observed)+' unknown.</p>':'')+
   (r.n?metrics([[pct(r.any),'Scenario · any persists'],[pct(r.alone),'Without dependency effect']])+
   '<p>'+esc(r.active.join(' + '))+' · '+r.n+' affected '+(r.n===1?'service':'services')+'. '+(r.n>1?'The added dependency effect raises each persistence assumption to '+pct(r.p)+'.':'Only one reported disruption. No dependency effect applied.')+'</p>':
   call('No fresh outage or disruption report. A likelihood cannot be estimated.'))+
   (r.unknown?call(r.unknown+' of 4 services lack current evidence. Unknown services are excluded from the calculation.'):'')+
   states.map(s=>'<div class="row"><span>'+s.service+'</span><strong class="'+s.status+'">'+labels[s.status]+'</strong></div>').join('')+
   '<h2>Scenario assumptions</h2><label>Single-service persistence · <b id="baseLabel">'+baseRisk+'%</b><input type="range" min="0" max="100" id="riskBase" value="'+baseRisk+'"></label>'+
   '<label>Extra failure to recover per other disruption · <b id="depLabel">'+coupling+'%</b><input type="range" min="0" max="100" id="dep" value="'+coupling+'"></label>'+
   call('Illustrative assumptions only. These estimates are uncalibrated and do not establish a common cause or predict individual restoration times.')+
   '<details><summary>How the estimate works</summary><p>History compares daily windows with the same reported disrupted services over 30 days. A rate needs 10 known outcomes and 80% coverage. Observations can include repeated incidents. Scenario sliders remain independent of that history.</p><p>For n affected systems, each has assumed persistence p = 1 − (1 − base) × (1 − extra)ⁿ⁻¹. Conditional independence gives 1 − (1 − p)ⁿ for one or more still affected in 24 hours. Disruption size and actual dependency networks are unknown. All active reports carry equal weight.</p></details>'+
   '<button class="wide" data-go="1">Review source reports and time →</button>'
}
function riskEvents(){
  for(const [id,label] of [['riskBase','baseLabel'],['dep','depLabel']]){
    $(id).oninput=e=>{$(label).textContent=e.target.value+'%'}
    $(id).onchange=()=>{baseRisk=+$('riskBase').value;coupling=+$('dep').value;panel()}
  }
}
function flag(pt,note){
  const f=R.point(pt,{kind:'flag',source:isDemo()?'EXERCISE':'Local review',name:'Inspection requested',note:note+' • '+(map.pair?.name||map.dates.join(' / ')),time:isDemo()?ref:now()})
  if(isDemo())demo.features.push(f)
  else{local.features.push(f);save()}
  map.enabled.add('flag');render();toast('Inspection point saved • '+pt.slice().reverse().map(x=>x.toFixed(5)).join(', '))
}
function compare(){
  const flags=features.filter(f=>R.kind(f)==='flag')
  return '<p>Move the divider across aligned scenes. Scan visible cells for changes, then select locations for inspection.</p>'+
    (map.pair?'<b>'+esc(map.pair.name)+'</b><div class="bar">'+button('fitImages','Fit images')+(isDemo()?'':button('satellite','Use VIIRS'))+'</div>':
    '<div class="bar">'+map.dates.map((d,i)=>'<label>'+(i?'After':'Before')+' · UTC<br><input type="date" id="date'+i+'" value="'+d+'"></label>').join('')+'</div><p>NASA VIIRS daily imagery is regional and has limited detail at high zoom. Clouds, shadows and missing swaths may mimic change.</p>')+
    (isField()?'<details><summary>Load aligned local imagery</summary><p>Fit the map to the exact bounds of both north-up Web Mercator images first. Both must use the same dimensions and extent. Images stay in memory.</p><label>Before<input type="file" id="pre" accept="image/png,image/jpeg,image/webp"></label><label>After<input type="file" id="post" accept="image/png,image/jpeg,image/webp"></label>'+button('pair','Use current map bounds')+'</details>':'')+
    (!isDemo()&&!isField()?'<button data-mode="field" class="wide">Open Current desk to save flags or load images</button>':'')+
    '<h2>Visual change screen</h2><label>Minimum mean RGB difference · <b id="cutoff">'+threshold+'%</b><input id="threshold" type="range" min="1" max="80" value="'+threshold+'"></label>'+
    '<div class="bar">'+button('scan','Scan view','primary')+(mode==='archive'?'':button('arm',arming?'Cancel':'Place flag'))+'</div>'+
    (arming?call('Select a map location for inspection.'):'')+
    '<p>Highlighted cells show pixel changes only. Verify damage independently.</p>'+
    (map.cells?.length?'<h2>'+map.cells.length+' candidate cells</h2><div class="scroll">'+map.cells.map((c,i)=>'<div class="row"><span>'+pct(c.score)+' change<small>'+c.pt.slice().reverse().map(x=>x.toFixed(5)).join(', ')+'</small></span>'+(mode==='archive'?'':'<button data-flag="'+i+'">Flag</button>')+'</div>').join('')+'</div>':'')+
    '<h2>Inspection queue · '+flags.length+'</h2>'+list(flags)
}
function compareEvents(){
  on('fitImages',()=>map.fit(map.pair.box))
  on('satellite',()=>{map.pair=pair=null;map.cells=[];render()})
  for(const i of [0,1])if($('date'+i))$('date'+i).onchange=()=>{
    const d=[$('date0').value,$('date1').value]
    if(!d[0]||!d[1]||d[0]>=d[1]){toast('Before must precede After');panel();return}
    map.dates=d;map.cells=[];render()
  }
  on('pair',async()=>{
    try{
      const files=[$('pre').files[0],$('post').files[0]]
      if(files.some(f=>!f||!['image/png','image/jpeg','image/webp'].includes(f.type)))throw Error('Select two PNG, JPEG or WebP images')
      const box=map.bounds(),images=await Promise.all(files.map(f=>createImageBitmap(f)))
      if(images[0].width!==images[1].width||images[0].height!==images[1].height)throw Error('Image sizes differ')
      if(!isField())return
      map.pair=pair={box,images,name:files.map(f=>f.name).join(' / ')};map.cells=[];render()
    }catch(e){toast(e.message)}
  })
  $('threshold').oninput=e=>{$('cutoff').textContent=e.target.value+'%'}
  $('threshold').onchange=e=>{threshold=+e.target.value;map.cells=[];render()}
  on('scan',()=>{
    try{const n=map.scan(threshold/100);panel();toast(map.cells.length+' of '+n+' comparable cells exceeded the threshold')}
    catch(e){toast(e.message)}
  })
  on('arm',()=>{arming=arming?'':'flag';panel()})
  document.querySelectorAll('[data-flag]').forEach(b=>b.onclick=()=>{
    const c=map.cells.splice(+b.dataset.flag,1)[0];flag(c.pt,'RGB difference '+pct(c.score))
  })
}
function exportDesk(){
  const t=ref-offset*3600,states=statesAt(t)
  const summary={mode,county:county(),countyFips:code,asOf:ref,restorationTime:t,states,
    precedent:R.precedent(rows,t,states.filter(r=>['out','partial'].includes(r.status)).map(r=>r.service)),scenario:{warning:'Illustrative only • uncalibrated 24h persistence',baseRisk,coupling,...R.outlook(states,baseRisk/100,coupling/100)},
    screen:map.zone,selection,exposure:analysis?{...analysis,hits:[...analysis.hits]}:null,
    comparison:{images:map.pair?.name||map.dates,bounds:map.pair?.box,threshold,cells:map.cells},sources:Object.fromEntries(Object.entries(remote).filter(()=>isField()).map(([k,v])=>[k,{time:v.time,box:v.box}]))}
  download('Omniscope-'+mode+'-'+code+'.json',{type:'FeatureCollection',...summary,features,reports:rows})
}
on('export',()=>{
  dialog('<h2>Export recovery data</h2><p>The situation file includes all loaded map features, selected county reports, assumptions, estimates and inspection points. Image pixels are excluded.</p>'+button('sit','Download situation JSON','wide primary')+(isField()?'<p>Use this smaller file to transfer all your locally saved and imported features and reports between devices.</p>'+button('mine','Download local field GeoJSON','wide'):''))
  on('sit',()=>{exportDesk();$('dialog').close()})
  on('mine',()=>{download('Omniscope-field.geojson',{type:'FeatureCollection',...local});$('dialog').close()})
})
on('help',()=>{
  dialog('<h2>Disaster recovery · 7.1</h2><p><b>Archive</b> replays 30 days of recorded reports. The selected county controls restoration and risk. Impact uses selected geometry anywhere on the map.</p><p><b>Current desk</b> adds field reports, imports and online lookups to the dated archive. Refresh the page after the VM publishes an update. Querying providers shares the requested area. Saved local records persist in this browser on this origin only.</p><p><b>Exercise</b> uses fictional observations, roads, buildings, population and images near Gallatin. No training record enters the field desk.</p><p>Import a GeoJSON FeatureCollection with properties kind, name, source and time in UTC seconds. Use flood polygons, track lines, road lines, building polygons, population polygons with people or site points with kind shelter, cooling, distribution or assistance. See RECOVERY.md for the full schema.</p><p>Always check timestamps and local authorities. This workspace is for planning and review.</p>'+
    '<p>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · U.S. Census Bureau · NASA EONET / GIBS · NWS via IEM · FEMA · MassOutage.com · SimpleMaps · Natural Earth</p>'+
    (isField()?button('clearLocal','Manage local data'):''))
  on('clearLocal',()=>{
    $('content').innerHTML='<h2>Clear local records?</h2><p>This removes '+local.features.length+' features and '+local.reports.length+' reports saved in this browser. Export a copy first if needed.</p>'+button('erase','Confirm removal')
    on('erase',()=>{local=empty();save();$('dialog').close();render()})
  })
})
on('layers',()=>{$('layerbox').hidden=!$('layerbox').hidden;$('peek').hidden=true})
on('home',center)
on('import',()=>$('file').click())
$('file').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file||isDemo()){loadError='';return}
  try{
    const data=JSON.parse(await file.text())
    if(data.mode||data.features?.some(f=>String(f.properties?.source).startsWith('EXERCISE')))throw Error('Import a field file, not a situation export')
    const v=R.validate(data)
    if(v.reports.some(r=>!counties[r.county]))throw Error('Unrecognized county FIPS')
    if(!v.features.length&&!v.reports.length)throw Error('No features or reports')
    for(const k of ['features','reports']){
      const known=new Set(local[k].map(x=>JSON.stringify(x,(k,v)=>k==='bbox'?undefined:v)))
      for(const item of v[k]){
        const s=JSON.stringify(item)
        if(!known.has(s)){known.add(s);local[k].push(item)}
      }
    }
    save();if(v.reports.length)code=v.reports[0].county
    selection=[];switchMode('field');show(v.features.length?0:1)
    if(v.features.length)map.fit(turf.bbox(turf.featureCollection(v.features)),15)
    toast('Read '+v.features.length+' features and '+v.reports.length+' reports. Exact repeats ignored.')
  }catch(err){toast(err.message)}
}
async function start(){
  const [meta,geo,bounds,cities,land]=await Promise.all([D.get('recovery/index.json'),D.get('assets/geocodes.json'),packed('assets/counties.bin'),D.get('assets/cities.json'),D.get('assets/land.json')])
  idx=meta;counties=geo.counties
  try{
    stateNames=Object.fromEntries((await packed('assets/states.bin')).map(([name,id])=>[id,name]))
    internet=(await D.get('foresight/services.json')).sources.IODA.rows
  }catch{internet=[]}
  archive=await packed('recovery/'+idx.features)
  for(const f of archive)f.bbox=turf.bbox(f)
  try{published=R.validate(await D.get('recovery/field.json'))}catch{fieldError='Published field file missing or invalid. Check recovery/field.json.'}
  try{const raw=localStorage.getItem(key);if(raw)local=R.validate(JSON.parse(raw))}
  catch{storageError='Browser records could not be loaded.'}
  for(const row of bounds)for(const a of row[5])for(let i=2;i<a.length;i++)a[i]+=a[i-2]
  map.counties=bounds
  const centers=await packed('recovery/places.bin')
  map.locations=cities.filter(([label])=>!label.endsWith(', US')).map(([name,y,x])=>[name.split(',')[0],x,y])
    .concat(centers.map(([name,st,x,y])=>[name.replace(/ (city|town|village|CDP|borough)$/,''),x,y]))
  map.land=land.features;demo=D.exercise(idx.asOf)
  const names=Object.entries(counties).sort((a,b)=>a[1][2].localeCompare(b[1][2]))
  $('counties').innerHTML=names.map(([id,c])=>'<option value="'+esc(c[2])+'">'+id+'</option>').join('')
  $('place').onfocus=e=>e.target.select()
  $('place').onchange=e=>{
    const q=e.target.value.trim().toLowerCase()
    const id=names.find(([id,c])=>id===q||c[2].toLowerCase()===q)?.[0]
    if(id)setCounty(id)
    else{$('place').value=county();toast('Select a US county from the list or enter its five-digit FIPS')}
  }
  $('mode').onchange=e=>switchMode(e.target.value)
  ready=true;switchMode('archive')
  setInterval(()=>{if(isField()&&!$('dialog').open&&!$('panel').contains(document.activeElement)&&!$('pre'))render()},60000)
}
$('toArea').onclick=e=>{
    if(!ready)return
    e.preventDefault()
    let target='area.html?from=recovery&county='+code
    if(isDemo()){location.href=target+'&exercise=1';return}
    const z=map.zone
    if(z){
      try{
        sessionStorage.setItem('omniscope.area.recovery',JSON.stringify({zone:z,name:'Recovery footprint'}))
        location.href=target+'&boundary=recovery'
        return
      }catch{}
    }
    location.href=target+'&lon='+map.center[0]+'&lat='+map.center[1]+'&z='+map.z
  }
  start().catch(e=>{$('panel').textContent='Recovery failed to load. Serve the entire site with the launcher. '+e.message;console.error(e)})
})()
