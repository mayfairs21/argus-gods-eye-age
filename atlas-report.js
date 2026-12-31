'use strict'
window.AtlasReport81=(()=>{
 const A=National,{load,pretty:n,time}=A,T=turf,esc=AreaReport.esc
 const sub=s=>'<div class="sec">'+esc(s)+'</div>'
 const line=s=>'<p>'+esc(s)+'</p>'
 const card=(v,s)=>'<div class="stat"><b>'+esc(v)+'</b><small>'+esc(s)+'</small></div>'
 const tbl=(title,list)=>'<details><summary>'+esc(title)+' · '+n(list.length)+'</summary><div class="scroll81">'+list.map(line).join('')+'</div></details>'
 const span=g=>g?.[0]!=null?n(g[0],3)+' '+g[1]+' · '+time(g[2]):'missing'
 function mount(panel,z,report){
  const el=document.createElement('section');el.className='a81'
  const pos=panel.querySelector('#part1')
  if(pos)pos.before(el);else panel.append(el)
  el.innerHTML='<h2 data-n="US">Waterways & Hydrology</h2><article>Checking stations…</article><button class="primary" id="hydro81">Measure public water & flood layers</button><div class="muted">Sends the bounding box to public services. Detailed results can take time for large areas.</div><div id="geometry81"></div><h2 data-n="US" style="margin-top:18px">Energy & Power</h2><div id="energy81">Matching facilities and counties…</div>'
  const box=T.bbox(z),hit=p=>A.inside(p,box)&&T.booleanPointInPolygon([p.x,p.y],z)
  const a=report.national={prepared:new Date().toISOString(),water:{geometry:'Not requested'},energy:{},sources:{}}
  load('sources').then(s=>a.sources=s).catch(()=>{})
  A.gauges().then(g=>{
   const rows=g.filter(hit);a.water.gauges=rows;a.water.coverage=g.coverage
   el.querySelector('article').innerHTML=tbl(g.coverage+' · station records',rows.map(p=>p.name+' · '+(p.lid?'observed '+span(p.actual)+' / forecast '+span(p.forecast):Object.entries(p.obs).map(([k,v])=>(k==='00060'?'discharge ':'stage ')+span(v)).join(', '))))+line('Station reports may overlap. Missing readings and forecasts do not establish safety.')
  }).catch(()=>el.querySelector('article').textContent='Station data unavailable')
  const dest=el.querySelector('#energy81')
  Promise.all(['plants','now','grid','days','counties'].map(k=>load(k).catch(()=>null))).then(async([p,now,grid,days,cs])=>{
   const items=p?.rows.filter(hit)||[],ba=[...new Set(items.map(i=>i.ba).filter(Boolean))]
   const ids=new Set(report.regions.map(x=>x.id)),states=[...new Set((cs||[]).filter(c=>ids.has(c[0])).map(c=>c[2]).concat(items.map(x=>x.state)))]
   const units=new Map(),mix={}
   await Promise.all([...new Set(items.map(i=>Number(i.id)%128))].map(async i=>{const d=await load('units/'+i+'.json').catch(()=>null);if(d)units.set(i,d)}))
   let unavailable=0
   for(const v of items){
    const d=units.get(Number(v.id)%128)?.[v.id]
    if(!d){unavailable++;continue}
    for(const u of d.units)if(u[1]==='Existing'&&u[3]!=null)mix[u[2]]=(mix[u[2]]||0)+u[3]
   }
   const latest=days?.at(-1),archive=latest?await load('archive/'+latest+'.json').catch(()=>null):null
   const prev=days?.at(-2),prior=prev?await load('archive/'+prev+'.json').catch(()=>null):null
   const counties=report.regions.map(c=>({name:c.name,fips:c.id,current:now?.[c.id]||null,history:[...(prior?.[c.id]||[]),...(archive?.[c.id]||[])]}))
   const regions=ba.map(k=>({code:k,hour:grid?.[k]?.findLast(x=>x[2]!=null||x[3]!=null)||null}))
   const reliability=states.map(s=>({state:s,...p?.states[s]}))
   a.energy={inventory:p?.period||'Unavailable',plants:items,existingMWByFuel:mix,unavailable,countyTotals:counties,archiveDate:latest,stateData:reliability,regionalMW:regions,format:'hour [UTC epoch seconds, demand forecast, demand, generation, generation by fuel] • county [UTC seconds, out, tracked, source] • SAIDI minutes, SAIFI interruptions, cents/kWh'}
   const mw=items.filter(v=>v.mw!=null).map(v=>v.mw)
   dest.innerHTML=(p?'<div class="ax">'+card(n(items.length),'Mapped EIA facilities')+card(mw.length?n(mw.reduce((x,y)=>x+y,0),3):'—','Existing MW')+'</div>'+line('EIA-860M · '+p.period+' · only geocoded sites. '+(Object.entries(mix).map(([k,v])=>k+' '+n(v,2)+' MW').join(' · ')||'No matched existing capacity')+(unavailable?' · incomplete unit coverage':''))+tbl('Plant evidence',items.map(i=>i.name+' / EIA '+i.id+' · '+i.fuels.join(', ')+' · '+Object.keys(i.groups).join(', '))):line('Plant inventory unavailable'))+
   sub('County customer reports')+line('Whole-county counts. The study boundary may cover only part of each county.')+(counties.map(c=>{
    const h=c.history;return line(c.name+' · '+A.outage(c.current)+' · '+(h.length>=2?'Change since '+time(h[0][0])+' · '+n(h.at(-1)[1]-h[0][1]):'Trend unavailable'))
   }).join('')||line('County coverage unresolved'))+sub('EIA-861 · state context')+
   (reliability.map(s=>line(s.state+' '+(s.year||'')+' · all-event IEEE SAIDI '+n(s.saidi)+' min · SAIFI '+n(s.saifi,3)+' · bundled sales '+n(s.cents,2)+' ¢/kWh · net metered '+n(s.netMW,3)+' MW')).join('')||line('No state match'))+
   sub('EIA-930 · reporting regions')+line('Authorities listed in matching plant records. Service areas and plant conditions cannot be inferred.')+(regions.map(({code,hour:r})=>line(code+' · '+(r?time(r[0])+' · demand '+n(r[2])+' / forecast '+n(r[1])+' / generation '+n(r[3])+' MW · '+A.genMix(r):'unavailable'))).join('')||line('No authority code matched'))+
   '<a href="https://www.eia.gov/electricity/data/" target="_blank" rel="noopener">EIA data & methods ↗</a>'
  }).catch(e=>{dest.textContent='Energy report incomplete · '+e.message})
  const btn=el.querySelector('button'),out=el.querySelector('#geometry81')
  let ctrl
  btn.onclick=async()=>{
   if(ctrl){ctrl.abort();return}
   ctrl=new AbortController();btn.textContent='Cancel measurement'
   const data=a.water.geometry={};out.innerHTML='';a.water.measurement='In progress'
   for(const k of ['flood','body','flow','basin','wet','nav','quality','quality0','quality2']){
    if(!el.isConnected||ctrl.signal.aborted)break
    const div=document.createElement('div'),[url,name]=A.services[k];out.append(div)
    div.innerHTML=sub(name)+'Checking…'
    try{
     const fs=await A.query(k,box,'1=1',ctrl.signal)
     const part=[],labels=new Set(),ids=[];let km=0,errors=0,step=0
     for(const f of fs)try{
      if(++step%60===0)await new Promise(done=>setTimeout(done,0))
      const p=f.properties
      if(f.geometry.type.includes('Polygon')){
       const pad=.0001,b=[box[0]-pad,box[1]-pad,box[2]+pad,box[3]+pad]
       const clipped=T.bboxClip(f,b)
       const g=T.intersect(T.featureCollection([z,clipped]));if(!g)continue
       if(k!=='flood'||['T','Y',true].includes(p.SFHA_TF))part.push(g)
      }else if(!T.booleanIntersects(f,z))continue
      else if(f.geometry.type.includes('Line')&&['flow','nav'].includes(k)){
       for(const l of T.flatten(f).features){
        const split=T.lineSplit(T.cleanCoords(l),z).features
        for(const v of split.length?split:[l]){
         const length=T.length(v);if(T.booleanPointInPolygon(T.along(v,length/2),z))km+=length
        }
       }
      }
      ids.push(p.id3dhp||p.huc12||p.OBJECTID||p.objectid)
      labels.add([A.pointName(f),p.overallstatus,p.reportingcycle].filter(Boolean).join(' · '))
     }catch{errors++}
     const m2=part.length?T.area(part.length===1?part[0]:T.union(T.featureCollection(part))):null
     data[k]={url,at:new Date().toISOString(),count:ids.length,ids,labels:[...labels],areaM2:m2,lengthKm:km||null,errors}
     div.innerHTML='<div class="ar"><a href="'+url+'" target="_blank" rel="noopener">'+esc(name)+'</a> '+n(ids.length)+' intersects</div>'+line((k==='flood'?'Mapped special flood hazard · ':'')+(m2?n(m2/10000,3)+' ha / '+n(m2/report.areaM2*100,2)+'%':km?n(km,3)+' km':!ids.length?'No matches returned · coverage uncertain':'No area estimate')+(errors?' · '+errors+' geometry errors':''))+tbl('Features / assessment status',[...labels])
    }catch{data[k]={url,state:'unavailable'};div.textContent=name+' · unavailable or incomplete'}
   }
   a.water.measurement=ctrl.signal.aborted?'Canceled':Object.values(data).some(s=>s.state||s.errors)?'Partial':'Completed'
   if(ctrl.signal.aborted)out.append('Measurement stopped · incomplete coverage.')
   ctrl=null;btn.textContent='Refresh public water layers'
  }
 }
 return {mount}
})()
