'use strict'
window.Atlas81=(()=>{
 const A=National,{load,names,pointName,pretty:num,time,services,query}=A
 const active=new Set(),filters={state:'',fuel:'',status:''}
 const key=document.createElement('button')
 key.id='a81key';key.hidden=true;earth.parentElement.appendChild(key)
 let knownGauges,plants,overview,conditions,rows=[],paths=[],selectedWater,signature='',timer,controller,index,gaugeIndex
 const point=e=>({type:'Feature',properties:e,geometry:{type:'Point',coordinates:[e.x,e.y]}})
 const idx=a=>new Supercluster({radius:29,maxZoom:16,minPoints:2}).load(a.filter(p=>p.x!=null&&p.y!=null).map(point))
 const matches=p=>(!filters.state||p.state===filters.state)&&Object.entries(p.groups).some(([k,v])=>(!filters.status||filters.status===k)&&(!filters.fuel||v.includes(filters.fuel)))
 function refresh(){if(plants)index=idx(plants.rows.filter(matches));signature='';drawPoints()}
 const label=k=>services[k]?.[1]||({plants:'Power plants',conditions:'Gauge observations',county:'County outages',water:'Surface water'})[k]
 const status=new Map()
 function say(k,s){status.set(k,s);legend()}
 function legend(){
  key.hidden=!active.size||HIST.active
  key.textContent=[...active].map(k=>(k==='plants'?'EIA · '+(filters.fuel||'All fuels'):(label(k)||k))+' '+(status.get(k)||'')).join('   /   ')+'   ·   Key & sources'
 }
 async function enable(k,value=true){
  $('#a81-'+k).setAttribute('aria-checked',String(value))
  if(value)active.add(k);else active.delete(k)
  signature='';status.delete(k);legend();drawPoints()
  if(!value){if(k==='water')selectedWater=null;return}
  try{
   if(k==='plants'){plants=await load('plants');refresh();say(k,plants.period)}
   if(k==='water'){overview=await load('overview.bin');signature=''}
   if(k==='conditions'){conditions=await A.gauges();gaugeIndex=idx(conditions);say(k,conditions.coverage)}
   drawPoints()
  }catch{say(k,'unavailable · toggle to retry')}
 }
 for(const b of $$('[data-atlas81]'))b.onclick=()=>enable(b.dataset.atlas81,!active.has(b.dataset.atlas81))
 const zoomTo=(x,y,z=14)=>{if(x==null||y==null)return;closePanel();mapMode(true);localMove(y,x,z);draw()}
 const link=(url,text)=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(text)+' ↗</a>'
 const group=t=>'<div class="sec">'+esc(t)+'</div>'
 const stat=(s,t)=>'<div class="stat"><small>'+esc(t)+'</small><b>'+esc(s)+'</b></div>'
 const muted=s=>'<div class="muted">'+esc(s)+'</div>'
 const row=(t,s,i)=>'<button class="row81" data-r="'+i+'"><span>'+esc(t)+'<small>'+esc(s)+'</small></span>›</button>'
 function open(t,body){show(t,'<div id="view81" class="a81">'+body+'</div>',true);return $('#view81')}
 function paginate(el,list,html,action,page=0){
  const size=30,start=page*size
  el.innerHTML='<div class="ar"><small>'+num(list.length)+' records'+(list.length?' · '+(start+1)+'–'+Math.min(start+size,list.length):'')+'</small><div>'+(page?'<button data-step="-1">Previous</button>':'')+(list.length>start+size?' <button data-step="1">Next</button>':'')+'</div></div>'+list.slice(start,start+size).map((r,i)=>html(r,start+i)).join('')
  el.onclick=e=>{const b=e.target.closest('button');if(!b)return
   if(b.dataset.step){paginate(el,list,html,action,page+Number(b.dataset.step));el.scrollIntoView({block:'start'})}
   else if(b.dataset.r!=null)action(list[b.dataset.r])}
 }
 function choice(key,all,options){return '<select aria-label="'+all+'" id="f81'+key+'"><option value="">'+all+'</option>'+options.map(s=>'<option '+(s===filters[key]?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select>'}
 const chips=fs=>fs.map(f=>'<span class="chip" style="color:'+names[f][1]+'">'+names[f][0]+' · '+esc(f)+'</span>').join('')
 function bars(values,labels,unit){
  const max=Math.max(...values.map(v=>Math.abs(v||0)),1)
  return '<div class="bars">'+values.map((v,i)=>'<i class="'+(v<0?'neg':'')+'" title="'+esc(labels[i]+' · '+num(v,3)+' '+unit)+'" style="height:'+(v==null?0:Math.max(1,100*Math.abs(v)/max))+'%"></i>').join('')+'</div>'+muted(labels[0]+' – '+labels.at(-1)+' · '+unit+' · magnitude, orange below zero')+'<details><summary>Table of values</summary>'+values.map((v,i)=>'<div class="ar"><span>'+esc(labels[i])+'</span><b>'+num(v,4)+' '+unit+'</b></div>').join('')+'</details>'
 }
 function region(code,data){
  const list=data?.[code],r=list?.findLast(x=>x[2]!=null||x[3]!=null)
  if(!r)return muted('No EIA-930 hour available for '+(code||'this record'))
  return group(code+' · hour ending '+time(r[0]))+'<div class="ax">'+stat(num(r[2]),'Demand · MW')+stat(num(r[1]),'Forecast · MW')+stat(num(r[3]),'Generation · MW')+'</div>'+muted('Reported hourly mix · MW')+esc(A.genMix(r))+muted('Balancing authority totals only. This hour does not describe an individual plant.')+(Date.now()/1000-r[0]>10800?muted('Historical snapshot · over 3 hours old'):'')
 }
 const sourceEIA=k=>link('https://www.eia.gov/electricity/data/eia'+k+'/','EIA-'+k)
 async function regions(code){
  let el=open('Regional electricity','Fetching EIA-930…')
  const data=await load('grid').catch(()=>null)
  if(!data){el.textContent='No regional snapshot';return}
  const keys=Object.keys(data).sort()
  el.innerHTML='<div class="ax">'+choice('ba','Balancing authority',keys)+link('https://www.eia.gov/electricity/gridmonitor/','EIA-930')+'</div><section></section>'
  const s=el.querySelector('select')
  s.value=keys.includes(code)?code:keys.includes('TVA')?'TVA':keys[0]
  s.onchange=()=>{const a=data[s.value]||[];el.querySelector('section').innerHTML=region(s.value,data)+(a.length?group('Hourly demand')+bars(a.map(x=>x[2]),a.map(x=>time(x[0])),'MW'):'')}
  s.onchange()
 }
 let plantTerm=''
 async function directory(q=plantTerm){
  const el=open('Energy & Power','Loading generator inventory…')
  try{plants=await load('plants')}catch{el.textContent='Plant inventory unavailable';return}
  el.innerHTML='<div class="ax"><input id="ps81" type="search" aria-label="Search plants" placeholder="Plant, EIA ID or county" value="'+esc(q)+'">'+choice('state','All states',[...new Set(plants.rows.map(p=>p.state))].sort())+choice('status','All statuses',['Existing','Under construction','Proposed','Retired','Canceled / postponed'])+choice('fuel','All fuels',Object.keys(names))+'</div><div class="ar"><button id="plot81" class="primary">Apply filters to map</button><button id="grid81">Regional grid</button></div>'+muted('EIA-860M · '+plants.period+' · '+num(plants.rows.length)+' plant IDs · '+plants.rows.filter(p=>p.x==null||p.y==null).length+' unlocated. Filters match units within the same status. MW shows total existing nameplate per site.')+chips(Object.keys(names))+'<section></section>'
  function search(){
   plantTerm=$('#ps81').value
   const q=plantTerm.trim().toLowerCase()
   for(const k in filters)filters[k]=$('#f81'+k).value
   const list=plants.rows.filter(p=>matches(p)&&[p.name,p.county,p.id].some(v=>v.toLowerCase().includes(q))).sort((a,b)=>Number(b.id===q)-Number(a.id===q)||a.name.localeCompare(b.name))
   paginate(el.querySelector('section'),list,(p,i)=>row(p.name+' · '+p.state,p.id+' / '+p.fuels.join(', ')+' / '+Object.keys(p.groups).join(', ')+' / '+num(p.mw,3)+' MW',i),plant)
  }
  $('#ps81').oninput=search;for(const s of el.querySelectorAll('select'))s.onchange=()=>{search();refresh()}
  $('#plot81').onclick=()=>{closePanel();enable('plants');refresh()}
  $('#grid81').onclick=()=>regions()
  search()
 }
 async function plant(p){
  const el=open(p.name,'Fetching EIA record…')
  let [d,grid]=await Promise.all([load('units/'+(Number(p.id)%128)+'.json').then(x=>x[p.id]).catch(()=>null),load('grid').catch(()=>null)])
  if(!d){el.textContent='Plant details unavailable · EIA '+p.id;return}
  const yr=plants.annual,existing=d.units.filter(u=>u[1]==='Existing'),years=[...new Set(d.units.filter(u=>['Existing','Retired'].includes(u[1])).map(u=>u[6]).filter(Boolean))].sort()
  const tech=[...new Set(d.units.map(u=>u[4]))]
  el.innerHTML='<div class="ar"><button id="back81">‹ Directory</button>'+(p.x!=null&&p.y!=null?'<button class="primary" id="go81">Locate on map</button>':'Coordinates unavailable')+'</div>'+group('EIA '+p.id+' · '+p.county+', '+p.state+' · '+plants.period)+chips(p.fuels)+'<div class="ax">'+stat(num(p.mw,3),'Existing MW')+stat(existing.length,'Existing units')+stat(d.units.length,'All unit records')+'</div>'+esc(tech.join(' · '))+group('Operator & ownership · EIA-860 '+yr)+esc(d.operator||'Operator unavailable')+muted('Reported joint / third-party owners · '+(d.owners.join(', ')||'Unavailable'))+group('Unit history · EIA-860M '+plants.period)+muted('Commissioned · '+(years.join(', ')||'Unavailable')+'. Construction years unavailable. Inventory status is not real-time operation.')+'<details><summary>Unit dates, technologies, fuel codes & capacity</summary>'+d.units.map(([id,g,c,m,t,f,y,r,s,e,extra])=>'<div class="ar"><b>'+esc(id+' · '+g)+'</b>'+num(m,3)+' MW</div>'+esc(t+' · '+f+' · '+e)+muted(s+' / '+(['Proposed','Under construction'].includes(g)?'Planned start ':'Commissioned ')+(y||'—')+(r?(g==='Existing'?' / planned retirement ':' / retirement ')+r:'')+(extra.length?' / '+yr+' fuel codes '+extra.join(', '):''))).join('')+'</details>'+group('EIA-923 · historical net production')+(Object.entries(d.history).reverse().map(([y,v])=>'<div class="ax">'+stat(num(v.annual,3),y+(v.values.length===12?' annual':' YTD to '+new Date(2000,v.values.length-1).toLocaleString('en-US',{month:'short'}))+' MWh')+(v.cf!=null?stat(num(v.cf,2)+'%','Est. factor · '+num(v.basis,3)+' MW'):'')+'</div>'+muted('MWh by reported fuel · '+Object.entries(v.mix).map(([f,m])=>f+' '+num(m,3)).join(' / '))+bars(v.values,v.values.map((_,i)=>y+'-'+String(i+1).padStart(2,'0')),'MWh')).join('')||muted('No matching production records'))+muted('Annual estimate uses compatible EIA-860 nameplate × hours in year. Missing values remain blank. Storage schedules excluded.')+region(p.ba,grid)+'<div class="ax">'+['860m','860','923'].map(sourceEIA).join(' · ')+'</div>'
  el.querySelector('#back81').onclick=()=>directory()
  if(el.querySelector('#go81'))el.querySelector('#go81').onclick=()=>{enable('plants');zoomTo(p.x,p.y,14)}
 }
 const reading=r=>r?num(r[0],3)+' '+r[1]+' · '+time(r[2])+' · '+(r[3]||''):'Unavailable'
 function gauge(g){
  return '<div class="ar">'+(g.lid?link('https://water.noaa.gov/gauges/'+encodeURIComponent(g.lid),g.name):link('https://waterdata.usgs.gov/monitoring-location/USGS-'+encodeURIComponent(g.id)+'/',g.name))+'</div>'+(g.lid?muted('Observed · '+reading(g.actual))+muted('Forecast · '+reading(g.forecast)):Object.entries(g.obs).map(([k,r])=>muted((k==='00060'?'Discharge':'Stage')+' observed · '+reading(r))).join(''))
 }
 function station(g){
  const el=open(g.name,gauge(g)+(!g.lid&&!Object.keys(g.obs).length?muted('No current measurements available'):'')+'<button class="primary">Locate gauge</button>')
  el.querySelector('button').onclick=()=>{enable('conditions');zoomTo(g.x,g.y)}
  if(typeof nearbyPanel==="function")nearbyPanel(el,{lat:g.y,lon:g.x},()=>station(g))
 }
 const fromOverview=([name,featuretypelabel,z,b,geometry])=>({type:'Feature',k:'overview',geometry,properties:{name,featuretypelabel}})
 function center(f){
  if(f.geometry.type.includes('LineString')){
   const lines=turf.flatten(f).features,first=lines[0]
   return turf.along(first,turf.length(first)/2).geometry.coordinates
  }
  return turf.pointOnFeature(f).geometry.coordinates
 }
 function inspect(f,pos=center(f)){
  const p=f.properties,k=f.k,src=services[k],t=p.featuredate||p.loaddate
  const fields=[['Type',p.featuretypelabel||p.WETLAND_TYPE||p.WATERWAY||p.FLD_ZONE||p.hutype],['USGS ID',p.id3dhp],['Length · km',p.lengthkm],['Area · km²',p.areasqkm],['Acres',p.ACRES],['Flow',p.flowdirectionlabel],['Stream order',p.streamorder],['HUC12',p.huc12],['Name',p.LINKNAME],['FEMA map reference',p.SOURCE_CIT],['Special flood hazard',p.SFHA_TF],['Assessment',p.overallstatus],['Reporting cycle',p.reportingcycle],['Feature date',t?time(t):null]]
  const el=open(pointName(f),'<div class="ar"><button id="backWater">‹ Waterways</button><button id="goWater" class="primary">Locate feature</button></div>'+group(src?.[1]||'Natural Earth · generalized overview')+fields.filter(x=>x[1]!=null).map(([n,v])=>'<div class="ar"><small>'+n+'</small>'+esc(v)+'</div>').join('')+(src?link(src[0],'Source layer')+muted('Retrieved '+time(f.at)):link('https://www.naturalearthdata.com/','Overview source'))+(k==='flood'?muted('Mapped regulatory hazard, not current flooding.'):'')+'<section id="conn81"></section>'+group('At selected location')+'<div id="local81">Checking mapped coverage…</div>'+group('Nearby gauges · within 15 km')+muted('Distance only. Measurements may refer to another channel.')+'<div id="near81"></div>')
  $('#backWater').onclick=()=>water()
  $('#goWater').onclick=()=>{selectedWater=f;enable(k==='overview'||k==='flow'||k==='body'?'water':k.startsWith('quality')?'quality':k);zoomTo(...pos,14)}
  const conn=el.querySelector('#conn81')
  function links(b){
   conn.innerHTML=group('Watershed · '+b.name+' / '+b.huc12)+'<div class="ax"><button id="up81">Upstream units</button><button id="dn81">Downstream unit</button></div><article></article>'
   for(const [id,field,v] of [['up81','tohuc',b.huc12],['dn81','huc12',b.tohuc]]){
    const btn=conn.querySelector('#'+id);btn.disabled=!/^\d{12}$/.test(v)
    btn.onclick=async()=>{const a=conn.querySelector('article');a.textContent='Tracing WBD…'
     try{const list=await query('basin',null,field+"='"+v+"'");paginate(a,list,(r,i)=>row(pointName(r),r.properties.huc12,i),r=>inspect(r))}catch{a.textContent='Connectivity service unavailable'}}
   }
  }
  if(p.huc12)links(p)
  const local=el.querySelector('#local81')
  local.replaceChildren()
  for(const id of ['basin','quality','quality0','quality2','flood']){
   const span=document.createElement('div');local.append(span);span.textContent=services[id][1]+' …'
   query(id,pos).then(a=>{
    if(id==='basin'&&a[0]&&!p.huc12)links(a[0].properties)
    span.innerHTML=muted(services[id][1]+' · '+(a.length?a.map(r=>[pointName(r),r.properties.overallstatus,r.properties.reportingcycle,r.properties.ZONE_SUBTY].filter(Boolean).join(' · ')).join(', '):'No match returned'))+link(services[id][0],'Source')
   }).catch(()=>span.textContent=services[id][1]+' · unavailable')
  }
  A.gauges().then(a=>{
   const near=a.filter(g=>Math.abs(g.x-pos[0])<2&&Math.abs(g.y-pos[1])<.15).map(g=>[turf.distance(pos,[g.x,g.y]),g]).filter(r=>r[0]<=15).sort((a,b)=>a[0]-b[0])
   el.querySelector('#near81').innerHTML=near.map(([d,g])=>gauge(g)+muted(num(d,2)+' km')).join('')||'No nearby measurements returned'
  }).catch(()=>el.querySelector('#near81').textContent='Gauge snapshot unavailable')
 }
 let waterTerm=''
 async function water(q=waterTerm){
  const el=open('Waterways & Hydrology','<div class="ax"><input id="ws81" type="search" aria-label="Waterway name" placeholder="River, lake or gauge" value="'+esc(q)+'"><button class="primary" id="lookup81">Search USGS</button></div>'+muted('Local overview and gauges as you type. Search USGS for the exact published name across the national 3DHP network.')+'<div id="notice81"></div><section></section>')
  const list=el.querySelector('section'),note=el.querySelector('#notice81'),s=el.querySelector('input')
  let seq=0
  function display(a){paginate(list,a,(r,i)=>row(r.lid||r.id&&!r.geometry?r.name:pointName(r),r.geometry?(services[r.k]?.[1]||'Natural Earth')+' · '+(r.properties.id3dhp||r.properties.featuretypelabel||''):(r.lid?'NOAA NWPS':'USGS'),i),r=>r.geometry?inspect(r):station(r))}
  s.oninput=async()=>{
   const id=++seq;waterTerm=s.value;const q=waterTerm.toLowerCase().trim()
   list.innerHTML='';note.textContent=''
   if(q.length<2)return
   const [o,g]=await Promise.all([load('overview.bin').catch(()=>[]),A.gauges().catch(()=>[])])
   if(seq!==id)return
   display([...o.filter(r=>r[0]?.toLowerCase().includes(q)).map(fromOverview),...g.filter(r=>r.name?.toLowerCase().includes(q)||r.lid?.toLowerCase()===q)])
  }
  $('#lookup81').onclick=async()=>{
   const id=++seq;waterTerm=s.value.trim()
   if(waterTerm.length<2)return
   note.textContent='Searching flowlines and waterbodies…'
   const where="UPPER(gnisidlabel)='"+waterTerm.toUpperCase().replaceAll("'","''")+"'"
   const a=await Promise.allSettled(['flow','body'].map(k=>query(k,null,where)))
   if(seq!==id)return
   note.textContent=a.some(x=>x.status==='rejected')?'Incomplete USGS coverage · retry or edit name for offline results':'USGS · individual reaches and waterbodies'
   display(a.flatMap(x=>x.value||[]))
  }
  s.onkeydown=e=>{if(e.key==='Enter')$('#lookup81').click()};s.oninput();s.focus()
 }
 async function county(c){
  const el=open(c.name+', '+c.state,'Loading county history…')
  const [now,days,eagle,od]=await Promise.all(['now','days','eagle-days','odin'].map(k=>load(k).catch(()=>null)))
  const r=now?.[c.id],inc=od?.incidents[c.id]||[]
  el.innerHTML=group('County FIPS '+c.id)+'<b>'+esc(A.outage(r))+'</b>'+muted((r?.[3]||'No county total')+' · '+num(r?.[2])+' tracked. Outage counts cannot establish plant conditions.')+group('Recovery history')+muted('Select a dated series to replay. Missing observations are not zero.')+'<div class="ax"><select id="day81" aria-label="County archive">'+[...(days||[]).map(d=>['archive',d]),...(eagle||[]).map(d=>['eagle',d])].reverse().map(([k,d])=>'<option value="'+k+'/'+esc(d)+'.json">'+(k==='eagle'?'EAGLE-I':'Omniscope')+' '+esc(d)+'</option>').join('')+'</select></div><article></article>'+group('ORNL ODIN · incident reports')+muted((od?inc.length+' records · '+time(od.time):'Feed unavailable')+' · Incident counts may overlap. Excluded from county totals.')+inc.map(([u,t,v])=>muted('Utility '+u+' · '+num(v)+' affected · start '+time(t))).join('')+link('https://odin.ornl.gov/api-docs/developer-guide/introduction','ODIN')
  const sel=el.querySelector('select'),target=el.querySelector('article')
  if(days?.length)sel.value='archive/'+days.at(-1)+'.json'
  sel.onchange=async()=>{
   const file=sel.value;if(!file)return
   let a=(await load(file).catch(()=>null))?.[c.id]
   if(a&&file==='archive/'+days?.at(-1)+'.json'&&days.length>1){const prev=(await load('archive/'+days.at(-2)+'.json').catch(()=>null))?.[c.id];if(prev)a=[...prev,...a]}
   if(file!==sel.value)return
   target.innerHTML=a?.length?bars(a.map(v=>v[1]),a.map(v=>time(v[0])),'customers out')+(a.length<2?muted('One reading · trend unavailable'):'<input aria-label="Replay" type="range" min="0" max="'+(a.length-1)+'" value="0"><div></div>'):'No county series for this day'
   const input=target.querySelector('input')
   if(input){input.oninput=()=>input.nextElementSibling.textContent=time(a[input.value][0])+' · '+num(a[input.value][1])+' out';input.oninput()}
  };sel.onchange()
  const box=(await load('counties').catch(()=>[])).find(row=>row[0]===c.id)?.[3]
  if(box && el.isConnected && typeof nearbyPanel==="function")nearbyPanel(el,{lat:(box[1]+box[3])/2,lon:(box[0]+box[2])/2},()=>county(c),true)
 }
 async function lookupCounty(){
  const el=open('County outage history','<div class="ax"><input type="search" placeholder="County or five-digit FIPS" aria-label="Find county"></div><section></section>')
  const a=await load('counties'),s=el.querySelector('input')
  s.oninput=()=>paginate(el.querySelector('section'),a.filter(r=>r.slice(0,3).join(' ').toLowerCase().includes(s.value.toLowerCase())),(r,i)=>row(r[1]+', '+r[2],r[0],i),([id,name,state])=>county({id,name,state}));s.oninput()
 }
 async function sources(){
  const el=open('Atlas key & sources',group('EIA plant types')+chips(Object.keys(names))+muted('Numbers combine nearby markers. At high zoom, letters show the first matching fuel. Outlined counties have no recent report. Amber = customers out, teal = reported zero, muted = stale or missing.')+group('Surface water')+Object.values(services).slice(0,7).map(([u,n,c,z])=>'<div class="ar"><span style="color:'+c+'">●</span>'+link(u,n)+'<small>Zoom '+z+'+</small></div>').join('')+muted('Natural Earth provides generalized national context below zoom 10. At zoom 10–11 the USGS layer shows larger features. At zoom 12–13 it includes named and higher order streams. Zoom 14+ requests all available detail. Coverage beyond mapped areas is unknown.')+group('Last successful imports')+'<section></section>')
  const a=await load('sources').catch(()=>({}));el.querySelector('section').innerHTML=Object.entries(a).map(([k,v])=>'<div class="ar"><b>'+esc(k)+'</b>'+esc(v.state)+' · '+num(v.count)+'</div>'+muted(time(v.last))).join('')+muted('Import time differs from measurement time. See individual profiles for reporting periods.')
 }
 key.onclick=sources
 $('#atlasPlants').onclick=()=>directory();$('#atlasWater').onclick=()=>water()
 $('#atlasGrid').onclick=()=>regions();$('#atlasCounty').onclick=lookupCounty
 const bbox=()=>[Math.max(-180,lon-cx*360/world),unmerc(centerY+(height-cy)/world),Math.min(180,lon+(width-cx)*360/world),unmerc(centerY-cy/world)]
 function schedule(){
  const z=flat?Math.floor(level):0,b=flat?bbox():[-180,-85,180,85]
  const sig=[...active,z,...b.map(x=>x.toFixed(6))].join('|')
  if(sig===signature)return
  signature=sig;clearTimeout(timer);controller?.abort();rows=[]
  const todo=[]
  for(const k of active){
   if(k==='plants'||k==='conditions')continue
   if(k==='county'){
    if(z>=5)todo.push(k);else say(k,'zoom 5+')
   }else if(k==='water'&&z<10){
    say(k,'· Natural Earth overview')
    if(overview)rows.push(...overview.filter(r=>r[2]<=Math.max(4,z+1)&&A.overlaps(b,r[3])).map(fromOverview))
   }else if(z<(services[k]?.[3]||0))say(k,'zoom '+services[k][3]+'+')
   else todo.push(...(k==='water'?['flow','body']:k==='quality'?['quality','quality0','quality2']:[k]))
  }
  if(!todo.length)return
  controller=new AbortController()
  const signal=controller.signal,owner=k=>['flow','body'].includes(k)?'water':k.startsWith('quality')?'quality':k
  for(const k of todo)say(owner(k),'loading…')
  timer=setTimeout(async()=>{
   const state={}
   for(let i=0;i<todo.length;i+=3){
    if(signal.aborted)return
    await Promise.all(todo.slice(i,i+3).map(async k=>{
     const group=owner(k),s=state[group]??={n:0,failed:false}
     try{
      let a
      if(k==='county'){
       const [data,cs]=await Promise.all([load('now'),A.counties(b)])
       a=cs.map(c=>({geometry:c.g,properties:c,k,report:data[c.id]}))
      }else{
       const where=k==='flow'?(z<12?'streamorder >= 5':z<14?'streamorder >= 3 OR gnisidlabel IS NOT NULL':'1=1'):k==='body'&&z<12?'areasqkm >= 0.1':'1=1'
       a=await query(k,b,where,signal,z<10?4:z<13?5:6)
      }
      if(signal.aborted)return
      for(const f of a){
       if(f.geometry.type.includes('Polygon')&&k!=='county'){
        try{const clipped=turf.bboxClip(f,[b[0]-.02,b[1]-.02,b[2]+.02,b[3]+.02]);rows.push({...f,geometry:clipped.geometry,original:f});continue}catch{}
       }
       rows.push(f)
      }
      s.n+=a.length
     }catch{if(!signal.aborted)s.failed=true}
    }))
    if(!signal.aborted)drawPoints()
   }
   if(!signal.aborted)for(const [k,s] of Object.entries(state))say(k,(s.failed?'partial / offline · ':'')+(s.n?num(s.n):'no returns'))
  },350)
 }
 function paintGeometry(c,f){
  const g=f.geometry;if(!g)return
  const poly=g.type.includes('Polygon'),path=new Path2D()
  const line=a=>{
   let started=false,last
   for(const [x,y] of a){
    const [u,v,d]=proj(y,x)
    if(d<.01){started=false;continue}
    if(!started||Math.abs(u-last)>world/2)path.moveTo(u,v);else path.lineTo(u,v)
    started=true;last=u
   }
   if(poly&&flat)path.closePath()
  }
  if(g.type==='Point'){const [x,y]=proj(g.coordinates[1],g.coordinates[0]);path.arc(x,y,4,0,TAU)}
  else if(g.type==='LineString')line(g.coordinates)
  else if(g.type==='MultiPolygon')g.coordinates.forEach(a=>a.forEach(line))
  else g.coordinates.forEach(line)
  const r=f.report,county=f.k==='county'
  let color=county?(!r?'#8492a1':Date.now()/1000-r[0]>1800?'#bb98a0':r[1]?'#ffb45b':'#68d5b6'):services[f.k]?.[2]||'#49bdff'
  if(f===selectedWater)color='#fff386'
  c.strokeStyle=color+(county?'9a':'db');c.lineWidth=f===selectedWater?3:poly?1:1.8
  if((poly&&flat)||g.type==='Point'){c.fillStyle=color+(county&&!r?'07':f.k==='basin'?'09':'36');c.fill(path,'evenodd')}
  c.stroke(path);paths.push({path,poly:poly&&flat,f})
 }
 function under(c){
  legend();paths=[]
  if(!active.size||HIST.active){signature='';controller?.abort();clearTimeout(timer);rows=[];return}
  schedule();c.save()
  for(const f of rows)paintGeometry(c,f)
  if(selectedWater&&flat&&active.has(['flow','body','overview'].includes(selectedWater.k)?'water':selectedWater.k.replace(/\d$/,'')))paintGeometry(c,selectedWater)
  c.restore()
 }
 function pick(x,y){
  if(!paths.length)return
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.lineWidth=8
  let f
  for(const fill of [false,true]){
   for(let i=paths.length-1;i>=0;i--){
    const a=paths[i]
    if(fill?a.poly&&ctx.isPointInPath(a.path,x,y,'evenodd'):ctx.isPointInStroke(a.path,x,y)){f=a.f;break}
   }
   if(f)break
  }
  ctx.restore()
  if(!f)return
  return {title:f.k==='county'?f.properties.name+' · '+A.outage(f.report):pointName(f),atlasClick:()=>f.k==='county'?county(f.properties):inspect(f.original||f,inverse(x,y).reverse())}
 }
 function over(c){
  if(HIST.active)return
  for(const [k,db] of [['conditions',gaugeIndex],['plants',index]]){
   if(!db||!active.has(k))continue
   const energy=k==='plants',z=flat?Math.floor(level):Math.max(1,Math.floor(Math.log2(radius*zoom*TAU/256)))
   c.save();c.font='bold 11px Inter';c.textAlign='center';c.textBaseline='middle'
   for(const f of db.getClusters(flat?bbox():[-180,-85,180,85],z)){
    const [a,b]=f.geometry.coordinates,[x,y,d]=proj(b,a)
    if(d<.02||x<0||y<0||x>width||y>height)continue
    const p=f.properties,n=p.point_count
    if(!energy&&!n&&p.id&&extraOn.gauges&&AGE.gauges?.length){knownGauges??=new Set(AGE.gauges.map(r=>r.props?.site));if(knownGauges.has(p.id))continue}
    const [tag,color]=n?[p.point_count_abbreviated,energy?'#ffdc8a':'#70d6ff']:energy?names[filters.fuel||p.fuels[0]]:['≈','#62d7fd']
    const rad=n?Math.max(12,String(tag).length*4+3):8
    c.fillStyle=color;c.strokeStyle='#071421';c.lineWidth=2;c.beginPath();c.arc(x,y,rad,0,TAU);c.fill();c.stroke();c.fillStyle='#071421';c.fillText(tag,x,y)
    const title=n?num(n)+(energy?' plants':' stations'):p.name+(energy?' · '+p.fuels.join(' / '):'')
    hit.unshift({x,y,radius:rad+2,e:{title,atlasClick:()=>n?zoomTo(a,b,Math.max(z+1,db.getClusterExpansionZoom(p.cluster_id))):energy?plant(p):station(p)}})
   }
   c.restore()
  }
 }
 setInterval(()=>{if(active.size){for(const k of [...active])enable(k)}},900000)
 return {under,over,pick,water,directory,station,county,enable,inspect,regions}
})()
