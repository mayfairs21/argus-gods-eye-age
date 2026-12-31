'use strict'
const MONITOR=(()=>{
 let sources={},loading,layer='internet',last=0
 const title={internet:'Internet',phone:'Phone',disease:'Health bulletins'}
 const mapped=e=>Number.isFinite(e.lat)&&Number.isFinite(e.lon)
 const keys=k=>k==='internet'?['IODA']:k==='phone'?['NWS','Twilio']:[]
 const stamp=s=>s.at?both(s.at,true):'No timestamp'
 const state=s=>s.state==='Snapshot'&&(Date.now()/1000-s.at>2100||Date.now()/1000<s.at-300)?'Stale':s.state
 const active=e=>e.status!=='Recovered'&&e.status!=='Unknown'&&(!e.props.expires||Date.parse(e.props.expires)>Date.now())
 function refresh(){
   for(const k of ['phone','internet']){
     const rows=keys(k).flatMap(key=>{
       const s=sources[key]
       return s.rows.map(r=>({...r,props:{...r.props,collection:state(s)+' · '+stamp(s)},k:7,severity:1,
         monitorLayer:k,snapshot:state(s),id:r.id,source:r.source}))
     })
     rows.sort((a,b)=>b.ts-a.ts)
     for(const r of AGE[k])idmap.delete(r.id)
     AGE[k]=rows;rows.forEach(r=>idmap.set(r.id,r))
     const el=$('#cnt-'+k),n=rows.filter(e=>mapped(e)&&active(e)&&e.snapshot!=='Unavailable').length
     el.textContent=rows.length?n+'/'+rows.length:'—'
     el.title='Map markers / reports · '+keys(k).map(key=>key+' '+state(sources[key])).join(' · ')
   }
 }
 async function load(force=false){
   if(loading)return loading
   if(!force&&Date.now()-last<60000)return
   loading=(async()=>{
     try{
       const res=await fetch('foresight/services.json',{cache:'no-cache'})
       if(!res.ok)throw Error()
       const d=await res.json()
       for(const k of ['IODA','NWS','Twilio'])if(!Array.isArray(d.sources?.[k]?.rows))throw Error()
       sources=d.sources;last=Date.now()
     }catch{
       for(const k of ['IODA','NWS','Twilio'])sources[k]={rows:[],...sources[k],state:'Unavailable'}
     }
     refresh();drawPoints()
   })().finally(()=>{loading=null})
   return loading
 }
 function enable(k){
   extraOn[k]=true;$('#lyr-'+k).setAttribute('aria-checked',true);drawPoints()
 }
 function list(){
   const q=$('#find66').value.toLowerCase().trim(),mode=$('#filter66').value
   const rows=AGE[layer].filter(e=>(!mode||(mode==='mapped'?mapped(e):mode==='wide'?!mapped(e):mode==='open'?active(e):e.status===mode))&&
     [e.title,e.place,e.source,e.country,country(e),e.status,e.props.description].join(' ').toLowerCase().includes(q))
   set('#matches66',rows.length+' reports')
   set('#results66',rows.map(e=>{
     const p=e.props
     const line=layer==='disease'?p.geo_precision:e.snapshot+' · '+(p.expires&&Date.parse(p.expires)<=Date.now()?'Notice expired':e.status)
     const info=[e.place,country(e),p.since?'Since '+p.since+' (source time)':'',p.max_drop_pct!=null?'Drop '+p.max_drop_pct+'%':''].filter(Boolean).join(' · ')
     return '<div class="item66"><div><div class="ey">'+esc(line)+'</div><b>'+esc(e.title)+'</b><p>'+esc(info)+' · '+(mapped(e)?'Area center':'No pin')+'</p><small>'+esc(e.source)+' · '+esc(both(e.ts,true))+'</small></div><div class="controls">'+
       (mapped(e)?'<button data-pin66="'+esc(e.id)+'">Locate</button>':'')+'<button data-id="'+esc(e.id)+'">Details</button>'+
       (/^https:\/\//.test(e.url)?'<a target="_blank" rel="noreferrer" href="'+esc(e.url)+'">Source ↗</a>':'')+'</div></div>'
   }).join('')||'<p>No matching reports. Service availability is unknown where coverage is missing.</p>')
 }
 function render(){
   const health=layer==='disease',rows=AGE[layer]
   const options=health?[['mapped','Mapped'],['wide','Without a point']]:[['open','Open at snapshot'],['Recovered','Recovered'],['mapped','With a location'],['wide','Without a point']]
   const places=new Set(rows.filter(mapped).map(e=>e.lat+','+e.lon))
   const notes=health?'Markers represent the place named in each title. Several bulletins can share a center. Global, ambiguous and multi-area reports stay in the list. A bulletin does not establish local transmission.':
     layer==='internet'?'IODA regional and country signals may overlap. A signal indicates reduced connectivity. It cannot establish how many subscribers lost access.':
     'U.S. emergency notices mentioning phone or 911 disruption and recent Twilio voice incidents only. Carrier coverage is incomplete. Country rings indicate Twilio routes only. A monitoring status may follow recovery. Check official local sources for current emergency information.'
   show('Omniscope   /   '+(health?'HEALTH BULLETINS':'OUTAGE MONITOR'),'<div class="six" id="monitor66"><nav>'+Object.keys(title).map(k=>'<button class="'+(k===layer?'on':'')+'" data-monitor="'+k+'">'+title[k]+'</button>').join('')+'</nav><article>'+
     '<div class="between"><div><div class="ey">Reported observations</div><h1>'+title[layer]+(health?'':' disruptions')+'</h1></div><button id="reload66">Reload snapshot</button></div>'+
     '<div class="notice">'+notes+'</div>'+
     (health?'<small>'+rows.length+' bulletins · '+rows.filter(mapped).length+' mapped reports · '+places.size+' distinct centers · '+rows.filter(e=>!mapped(e)).length+' unplaced</small>':
     keys(layer).map(k=>'<p><b>'+k+'</b> · '+state(sources[k])+' · '+esc(stamp(sources[k]))+' · '+sources[k].rows.length+' reports</p>').join('')+'<small>Statuses reflect the last observation. Map switches show open records with coordinates. Archived markers describe past conditions.</small>')+
     '<div class="controls"><input id="find66" type="search" placeholder="Search places or reports" aria-label="Search reports"><select id="filter66" aria-label="Filter reports"><option value="">All reports</option>'+options.map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select><span id="matches66"></span></div><div id="results66"></div></article></div>',true)
   $('#find66').oninput=list;$('#filter66').onchange=list;$('#reload66').onclick=()=>open(layer,true);list()
 }
 async function open(k,force=false){
   layer=k
   show('Omniscope','<div id="pending66">Reading reports…</div>')
   const target=$('#pending66')
   if(k==='disease'){
     if(force)AGE.disease=[]
     await loadExtra(k)
     if($('#cnt-disease').textContent==='err'&&target.isConnected){target.textContent='Health snapshot unavailable. Reopen to retry.';return}
   }else await load(force)
   if(target.isConnected)render()
 }
 $('#body').addEventListener('click',e=>{
   const el=e.target.closest('[data-monitor],[data-pin66]')
   if(!el)return
   if(el.dataset.monitor)return open(el.dataset.monitor)
   const r=idmap.get(el.dataset.pin66)
   if(r){closePanel();enable(layer);fly(r.lat,r.lon,r.props.geo_precision==='County'?7:4,r.place,r)}
 })
 $('#serviceHub').onclick=()=>open('internet')
 $('#healthHub').onclick=()=>open('disease')
 setInterval(async()=>{
   if(document.hidden||!(extraOn.internet||extraOn.phone||$('#monitor66')))return
   await load(true)
   if($('#monitor66')&&layer!=='disease'){
     const q=$('#find66').value,m=$('#filter66').value;render();$('#find66').value=q;$('#filter66').value=m;list()
   }
 },900000)
 return {load,enable,active,open}
})()
