'use strict'
const AreaReport=(()=>{
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const num=(x,d=0)=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:d}):'—'
  const pct=n=>!Number.isFinite(n)?'—':n>0&&n<.0001?'&lt;0.01%':num(n*100,2)+'%'
  const date=t=>new Date(t*1000).toISOString().slice(0,10)
  const stamp=t=>!Number.isFinite(t)||Math.abs(t)>8e12?'':new Date(t*1000).toISOString().slice(0,16).replace('T',' ')+' UTC · '+new Date(t*1000).toLocaleString('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
  const src=r=>/^https?:\/\//i.test(r.url)?'<a target="_blank" rel="noopener noreferrer" href="'+esc(r.url)+'">'+esc(r.source)+' ↗</a>':esc(r.source)
  const details=(label,body)=>'<details><summary>'+label+'</summary>'+body+'</details>'
  const list=(a,tag='ul')=>'<'+tag+'>'+a.map(x=>'<li>'+esc(x)+'</li>').join('')+'</'+tag+'>'
  const purposes={site:'Industrial site',recovery:'Disaster recovery',corridor:'Highway corridor'}
  const groups=[
    ['Infrastructure','#75c3ff',['bridge','road','gauge','station','building','facility','shelter','assistance','cooling','distribution']],
    ['Hazards & constraints','#ff9679',['report','track','warning','inundation','flood','wetland','restriction','fire','flag']],
    ['Planning','#f7cd74',['project','site','capital','zoning','soil']],
    ['Surveys','#b2a2fc',['population','land']],
    ['Forecasts','#7ce6e5',['crest']]
  ]
  const color=k=>groups.find(g=>g[2].includes(k))?.[1]||'#94b8ce'
  const titles={...Recovery.kinds,bridge:'Bridge / culvert',flood:'Flood zone',inundation:'Flood extent',wetland:'Wetland',restriction:'Restriction',zoning:'Zoning',soil:'Soil',facility:'Data center',gauge:'River gauge',station:'Aviation station',land:'Land survey',capital:'Capital proposal',fire:'Fire perimeter',crest:'River forecast',site:'Candidate site',project:'Development',service:'Service report'}
  function item(rec,id){
    const r=rec.raw||rec,k=rec.kind
    const cond=Plan.condition({...r,kind:k})
    const info=[titles[k],r.id,r.category,r.status,r.use,r.year,r.date,r.inspect&&'Inspection '+r.inspect,cond!=='Unknown'&&cond,
      r.built&&'Built '+r.built,r.traffic!=null&&num(r.traffic)+' vehicles/day',r.iri!=null&&'IRI '+num(r.iri,1),
      r.sfha===true&&'Special flood hazard',r.group,r.drain,r.permit,r.people!=null&&num(r.people)+' people in source polygon',
      r.cost&&'$'+num(r.cost),r.time&&stamp(r.time),rec.km!=null&&num(rec.km,3)+' km outside',
      rec.overlapM2!=null&&num(rec.overlapM2,1)+' m² shared'].filter(Boolean)
    return '<div class="entry">'+(id==null?'':'<button data-view="'+id+'">Locate</button>')+
      '<i class="dot" style="background:'+color(k)+'"></i><b>'+esc(r.name)+'</b><small>'+esc(info.join(' · '))+'</small>'+
      (r.note||r.notes?'<small>'+esc(r.note||r.notes)+'</small>':'')+
      (Array.isArray(r.history)?r.history.map(x=>'<small>'+esc([x.date,x.action||x.status,x.source].filter(Boolean).join(' · '))+'</small>').join(''):'')+
      '<small>'+src(r)+'</small></div>'
  }
  function render(d){
    const c=d.counts,m=d.matches,regions=d.regions,market=regions.filter(r=>r.market)
    const group=keys=>m.map((r,i)=>keys.includes(r.kind)?item(r,i):'').join('')
    const records=(keys,title='View evidence')=>{
      const n=keys.reduce((s,k)=>s+(c[k]||0),0)
      return n?details(title+' · '+num(n),group(keys)):''
    }
    const totals=keys=>keys.filter(k=>c[k]).map(k=>'<tr><td>'+titles[k]+'</td><td>'+num(c[k])+'</td></tr>').join('')
    const table=(keys,empty)=>totals(keys)?'<table>'+totals(keys)+'</table>':'<p>'+empty+'</p>'
    const sections=['Infrastructure','Demographics','Hazards & constraints','Historical change','Planned development','Forecasts','Data quality']
    const section=(i,body)=>'<section id="part'+i+'"><h2 data-n="0'+i+'">'+sections[i-1]+'</h2>'+body+'</section>'
    const infra=groups[0][2],hazards=groups[1][2],plans=groups[2][2]
    const local=m.length,area=d.areaM2
    const areaLabel=area<4046.86?num(area,1)+' m²':area<2e6?num(area/4046.8564,2)+' ac':num(area/1e6,2)+' km²'
    let out=(d.exercise?'<div class="watermark">FICTIONAL EXERCISE • Training only</div>':'')+
      '<div class="eye">Omniscope 7.1 / Area intelligence</div><h1 id="heading">'+esc(d.name)+'</h1><div class="pill">'+purposes[d.purpose]+' · Preliminary screening</div>'+
      '<p>'+esc(regions.map(r=>r.name+' ('+num(r.share*100,2)+'%)').join(' · ')||'Outside resolved county coverage')+'</p>'+
      '<div class="metrics">'+[[areaLabel,'Study area'],[num(local),'Spatial matches'],[num(d.gaps.length),'Evidence gaps']].map(([v,n])=>'<div><b>'+v+'</b><small>'+n+'</small></div>').join('')+'</div>'+
      '<div class="call"><b>'+(d.concerns.length?'Review mapped constraints':d.gaps.length?'Further evidence needed':'Verify field conditions')+'</b>'+
      (d.concerns.length?list(d.concerns):'<p>No priority flags were triggered by the available records. Unmapped constraints remain possible.</p>')+
      (d.errors.length?'<p class="error">'+num(d.errors.length)+' source or geometry issues. See data quality.</p>':'')+'</div>'
    const notes=[]
    if(d.purpose==='recovery'){
      if(c.inundation)notes.push('Flood extents cover '+pct(d.coverage.inundation)+' of the area.')
      if(d.estimate)notes.push('Population in covered portions is estimated at '+num(d.estimate.people)+'. Damage and displacement remain unconfirmed.')
    }else{
      if(c.road)notes.push(num(c.road)+' road records intersect this area.')
      else if(d.near.some(r=>r.kind==='bridge'))notes.push('The closest listed bridge outside the area is '+num(d.near.find(r=>r.kind==='bridge').km,2)+' km from its edge.')
      if(d.active)notes.push(num(d.active)+' mapped development listings are in planning or construction. Check competition for utility capacity.')
      if(market.length){
        const r=market[0],v=r.scenario.path.at(-1).population/r.market.pop-1
        notes.push(esc(r.name)+' could see '+pct(Math.abs(v))+(v>=0?' growth':' decline')+' from 2025 to 2030 under the county trend scenario. Review the implications for service demand.')
      }
    }
    out+=(notes.length?'<p>'+notes.join(' ')+'</p>':'')+'<h3>Priority checks</h3>'+list(d.actions,'ol')+
      '<div class="jump">'+sections.map((s,i)=>'<a href="#part'+(i+1)+'">'+s+'</a>').join('')+'</div>'
    out+=section(1,table(infra,'No mapped infrastructure records intersect this boundary.')+
      '<p>'+ (d.poor?num(d.poor)+' poor-condition records. ':'')+'Counts can include separate segments or phases. Stations indicate observation points. Access and service capacity need verification.</p>'+
      records(infra)+(d.near.length?details('Outside the boundary · within 5 km ('+num(d.near.length)+')','<p>Selected bridges, gauges, aviation stations and relief locations by straight-line distance to the edge.</p>'+d.near.map((r,i)=>item(r,i+local)).join('')):''))
    out+=section(2,(d.estimate?'<div class="money">≈ '+num(d.estimate.people)+' people</div><p>Area-weighted estimate for '+pct(d.estimate.coverage)+' of the outline. Assumes uniform population within each source polygon. Small sites may be especially misleading.</p>':'<p>Boundary population unknown. Add Census tracts or supply non-overlapping population polygons.</p>')+records(['population'])+
      (market.length?'<h3>Whole-county context</h3><p>County totals are shown separately. Percentages by the report title describe land overlap with the outline.</p>':'<p>No county profile available.</p>')+
      market.map(({name,market:v})=>'<h3>'+esc(name)+'</h3><table>'+[['2025 population',num(v.pop)],['Median household income','$'+num(v.income)],['Labor participation',v.labor==null?'—':pct(v.labor/100)],['Broadband households',v.broadband==null?'—':pct(v.broadband/100)],['Employer establishments',num(v.firms)]].map(([n,a])=>'<tr><td>'+n+'</td><td>'+a+'</td></tr>').join('')+'</table><small>'+src(v)+' · Mixed reference periods</small>').join(''))
    out+=section(3,table(hazards,'No matching hazard records in the loaded sources.')+
      [['sfha','Special flood hazard'],['wetland','Wetland inventory'],['inundation','Flood extent']].map(([k,n])=>d.coverage[k]?'<p>'+n+' covers <b>'+pct(d.coverage[k])+'</b> of this outline.</p>':'').join('')+
      '<p>Overlapping shapes are counted once within each coverage figure. Storm reports may describe the same event. A bulletin or track intersection does not establish damage.</p>'+records(hazards))
    const x=d.change
    out+=section(4,(x?'<p>'+x.from+'–'+x.to+' · Comparable surveys cover '+pct(x.share)+' of this area. <b>'+num(x.changedHa,3)+' ha</b> changed class.</p><table>'+x.moves.map(t=>'<tr><td>'+esc(t.from)+' → '+esc(t.to)+'</td><td>'+num(t.ha,3)+' ha</td></tr>').join('')+'</table>':'<p>Land-use change unknown. Two dated, overlapping site surveys are needed.</p>')+
      records(['land'])+market.map(({name,market:v})=>'<h3>'+esc(name)+' · County population</h3><div class="chart">'+[v.p10,v.p20,v.pop].map((n,i)=>'<b>'+[2010,2020,2025][i]+'</b><i style="width:'+100*n/Math.max(v.p10,v.p20,v.pop)+'%"></i><span>'+num(n)+'</span>').join('')+'</div><small>'+pct(v.pop/v.p20-1)+' since 2020 · '+src(v)+'</small>').join(''))
    const unlocated=d.context.filter(r=>r.kind!=='service'),services=d.context.filter(r=>r.kind==='service')
    out+=section(5,table(plans,'No located project or site records matched.')+
      (c.project?'<p>'+num(d.active)+' mapped development records in planning or construction. Locator points can represent an entire campus.</p>':'')+records(plans)+
      (unlocated.length?'<p class="flag">'+unlocated.length+' additional county listings have no verified coordinates. They are excluded from the area count.</p>'+details('County directory · location unknown',unlocated.map(r=>'<small>'+esc(regions.find(c=>c.id===r.county)?.name)+'</small>'+item(r)).join('')):'')+
      (services.length?details('County service reports · '+services.length,services.map(r=>item(r)).join('')):''))
    out+=section(6,(d.issue?'<div class="pill">'+(d.archived?'Archived simulation':Date.now()/1000>d.issue+72*3600?'Expired issue':'Experimental issue')+'</div><p>'+stamp(d.issue)+'<br>Probability of a new NWS report naming the county for flooding or possible road disruption. Horizons start at issue time. These estimates do not predict individual property damage.</p>':'<p>No county forecast issue available.</p>')+
      regions.map(r=>{
        const f=r.forecast,path=r.scenario?.path.at(-1)
        return '<h3>'+esc(r.name)+'</h3>'+(f?.road||f?.flood?'<table><tr><th>Report</th><th>1 h</th><th>6 h</th><th>24 h</th><th>72 h</th></tr>'+['flood','road'].map(k=>'<tr><td>'+(k==='flood'?'Flood':'Road')+'</td>'+[0,1,2,3].map(i=>'<td>'+pct(f[k]?.[i])+'</td>').join('')+'</tr>').join('')+'</table><small>'+num(f.history)+' local storm products in 30 days · Limited evidence</small>':'<p>Storm estimates unavailable or withheld.</p>')+
        (path?'<p>2030 county scenario · <b>'+num(path.population)+' residents</b> at '+num(r.scenario.trend,2)+'% annual growth. Demand index '+num(path.demand,1)+' with a sensitivity range of '+num(path.low,1)+'–'+num(path.high,1)+' (2025 = 100).</p>':'')
      }).join('')+records(['crest'],'River outlook records')+
      (market.length?'<small>Planning model using 70% recent and 30% earlier annualized growth. Demand varies by ±2 percentage points per year with a capped two-year signal adjustment. Illustrative only.</small>':'')+
      '<p>Long-term site hazard probabilities are unavailable. Verify recurrent flooding and infrastructure performance against longer local records.</p>')
    out+=section(7,'<p>Prepared '+stamp(Date.parse(d.created)/1000)+'<br>'+num(area/4046.8564,3)+' acres · '+num(d.perimeterKm,3)+' km perimeter</p>'+
      (d.window?'<p>Storm archive · '+date(d.window[0])+' through '+date(d.window[1])+'</p>':'')+
      (d.gaps.length?'<h3>Missing or incomplete evidence</h3><p>'+esc(d.gaps.join(' · '))+'</p>':'')+
      (d.errors.length?'<h3 class="error">Unavailable or rejected</h3>'+list(d.errors):'')+list(d.warnings)+
      '<p>Gaps flag missing matches or incomplete measured coverage. A match alone cannot establish completeness. County boundaries are simplified. Inventories may be partial, overlapping or outdated. No match means unknown.</p>'+
      '<p>Points on edges and lines touching the boundary count. Polygons require shared area. Distances and areas are approximate. Use the source links and field verification before decisions.</p>'+
      details('Source register · '+d.sources.length,d.sources.map(s=>'<div class="entry">'+esc(s.name)+'<small>'+esc([s.rows!=null?num(s.rows)+' source rows':'',s.date||stamp(s.time),s.path].filter(Boolean).join(' · '))+'</small></div>').join(''))+
      '<small>US Census · SimpleMaps · Natural Earth · © OpenStreetMap contributors where used. Data Center Atlas by Kian Kyars (CC BY 4.0) and Global Data Center Map by Ringmast4r. See bundled credits and AREA.md.</small>')
    return out
  }
  return {render,item,color,groups,esc,num,titles}
})()
