/* Spatial screening, status evidence and conditional scenarios. All times UTC seconds. */
'use strict'
const Recovery = (T => {
  const services=['Power','Water','Internet','Transportation']
  const kinds={track:'Storm track',flood:'Flood extent',report:'Storm report',warning:'Bulletin area',building:'Building',road:'Road',population:'Population',shelter:'Shelter',cooling:'Cooling center',distribution:'Distribution site',assistance:'Public assistance',flag:'Inspection'}
  const aid=['shelter','cooling','distribution','assistance']
  const properties=f=>f.properties
  const kind=f=>properties(f).kind
  const geom=(type,coordinates,properties)=>({type:'Feature',geometry:{type,coordinates},properties})
  const point=(xy,p)=>geom('Point',xy,p)
  const clock=t=>typeof t==='string'&&/T.*(Z|[+-]\d\d:\d\d)$/i.test(t)?Date.parse(t)/1000:t
  function validate(data){
    if(!Array.isArray(data.features)||!Array.isArray(data.reports??[]))throw Error('Expected GeoJSON features and optional reports')
    const features=data.features.map((f,i)=>{
      const p={...f.properties}, g=f.geometry, k=p.kind
      const fail=msg=>{throw Error('Feature '+(i+1)+' • '+msg)}
      const types=['track','road'].includes(k)?['LineString','MultiLineString']:
        ['population','building','flood','warning'].includes(k)?['Polygon','MultiPolygon']:['Point']
      if(!Object.hasOwn(kinds,k)||!types.includes(g?.type))fail('Check kind and geometry')
      if(!p.name||!p.source)fail('Supply name and source')
      if(k==='population'&&!(Number.isFinite(p.people)&&p.people>=0))fail('Expected people ≥ 0')
      if(p.time!=null)p.time=clock(p.time)
      if((p.time!=null||aid.includes(k)||['track','flood','report','warning','flag'].includes(k))&&!(Number.isFinite(p.time)&&p.time>0&&p.time<1e11))fail('Use UTC seconds or ISO time with zone')
      const newF=geom(g.type,g.coordinates,p)
      const coords=T.coordAll(newF)
      if(!coords.length||coords.some(([x,y])=>!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>180||Math.abs(y)>85.05113))fail('Invalid longitude or latitude')
      if(!T.booleanValid(newF)||(/Polygon/.test(g.type)&&!(T.area(newF)>0)))fail('Invalid geometry')
      return newF
    })
    const reports=(data.reports||[]).map((r,i)=>{
      const time=clock(r.time)
      if(typeof r.county!=='string'||!/^\d{5}$/.test(r.county)||!services.includes(r.service)||!['out','partial','restored','normal','unknown'].includes(r.status)||
          !r.source||!Number.isFinite(time)||time<=0||time>=1e11|| (r.status==='restored'&&r.confirmed!==true) ||
          (r.affected!=null&&(!Number.isFinite(r.affected)||r.affected<0||(['normal','restored'].includes(r.status)&&r.affected>0))))
        throw Error('Check report '+(i+1)+' • restoration requires confirmed=true')
      return {...r,time}
    })
    return {features,reports}
  }
  const overlap=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1]
  function footprint(features,radius){
    const polys=features.map(f=>['report','track'].includes(kind(f))?T.buffer(f,radius,{units:'kilometers'}):f)
    if(!polys.length)return null
    return polys.length===1?polys[0]:T.union(T.featureCollection(polys))
  }
  function assess(zone,items,places){
    if(!zone)return null
    const box=T.bbox(zone),hits=new Set(),counts={},loaded={},tracts=[],towns=[],roads=[]
    let people=0,covered=0,overlapping=false
    const pieces=[]
    for(const f of items){
      const k=kind(f)
      if(!['building','road','population',...aid].includes(k))continue
      loaded[k]=(loaded[k]||0)+1
      if(!overlap(box,T.bbox(f))||!T.booleanIntersects(f,zone))continue
      if(k==='population'){
        const part=T.intersect(T.featureCollection([zone,f]))
        if(!part)continue
        const ratio=Math.min(1,T.area(part)/T.area(f)),estimate=f.properties.people*ratio
        const extent=T.bbox(part)
        for(const other of pieces)if(overlap(extent,other.extent)){
          const common=T.intersect(T.featureCollection([part,other.part]))
          if(common&&T.area(common)>1)overlapping=true
        }
        pieces.push({part,extent})
        covered+=T.area(part)
        people+=estimate
        tracts.push({name:f.properties.name,estimate:Math.round(estimate),share:ratio})
      }
      if(k==='road')roads.push(f.properties.name)
      hits.add(f);counts[k]=(counts[k]||0)+1
    }
    for(const [name,x,y] of places){
      if(x>=box[0]&&x<=box[2]&&y>=box[1]&&y<=box[3]&&T.booleanPointInPolygon([x,y],zone))towns.push(name)
    }
    return {km2:T.area(zone)/1e6,coverage:covered/T.area(zone),overlapping,people:tracts.length&&!overlapping?Math.round(people):null,counts,loaded,tracts,towns,roads:[...new Set(roads)],hits}
  }
  // A skipped county in a later scan is an information gap, never a zero.
  function powerRows(code,rows,scans){
    const byTime=new Map(rows.map(r=>[r[0],r]))
    return scans.map(time=>{
      const [,affected,total]=byTime.get(time)||[]
      return {service:'Power',county:code,time,source:'MassOutage.com',affected,total,
        status:affected==null?'unknown':affected>0?'partial':'normal'}
    })
  }
  function status(rows,service,time){
    const recent=rows.filter(r=>r.service===service&&r.time<=time).sort((a,b)=>b.time-a.time)
    const last=recent[0]
    if(!last)return {status:'missing'}
    if(time-last.time>21600)return {...last,status:'stale'}
    const same=recent.filter(r=>r.time===last.time)
    if(new Set(same.map(r=>r.status)).size>1)return {...last,status:'conflict'}
    if(last.status==='restored'&&last.confirmed!==true)return {...last,status:'unknown'}
    return last
  }
  // Sensitivity model. p is assumed conditional persistence for each affected service.
  function outlook(states,base,dependency){
    const active=states.filter(r=>['out','partial'].includes(r.status))
    const unknown=states.filter(r=>!['out','partial','normal','restored'].includes(r.status)).length
    const n=active.length
    if(!n)return {n,unknown}
    const p=1-(1-base)*(1-dependency)**(n-1)
    return {n,unknown,p,any:1-(1-p)**n,alone:1-(1-base)**n,active:active.map(r=>r.service)}
  }
  // Match identical service sets in earlier non-overlapping 24-hour windows.
  // Avoid assigning outcomes from missing reports or from the current interval.
  function precedent(rows,time,active){
    if(!active?.length)return null
    const isDown=s=>['out','partial'].includes(s.status)
    const evidence={matched:0,observed:0,persisted:0,rate:null}
    const series=services.map(service=>rows.filter(r=>r.service===service&&r.time<=time).sort((a,b)=>a.time-b.time))
    function at(i,t){
      const rs=series[i]
      let l=0,r=rs.length
      while(l<r){const mid=(l+r)>>1;if(rs[mid].time<=t)l=mid+1;else r=mid}
      if(!l)return {status:'missing'}
      let first=l-1
      while(first>0&&rs[first-1].time===rs[l-1].time)first--
      return status(rs.slice(first,l),services[i],t)
    }
    for(let day=2;day<=30;day++){
      const start=time-day*86400
      const down=services.filter((s,i)=>isDown(at(i,start)))
      if(down.length!==active.length||!active.every(s=>down.includes(s)))continue
      evidence.matched++
      const next=down.map(s=>at(services.indexOf(s),start+86400))
      if(next.some(isDown)){evidence.persisted++;evidence.observed++}
      else if(next.every(s=>['restored','normal'].includes(s.status)))evidence.observed++
    }
    if(evidence.observed>=10&&evidence.observed>=.8*evidence.matched)evidence.rate=evidence.persisted/evidence.observed
    return evidence
  }
  // Mean absolute RGB change per geographic cell. Transparent pixels are missing.
  function changes(a,b,w,h,cols=12,rows=8){
    const grid=Array.from({length:cols*rows},(_,i)=>({x:i%cols,y:Math.floor(i/cols),v:0,n:0}))
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const j=(x+y*w)*4
      if(a[j+3]<245||b[j+3]<245)continue
      const cell=grid[Math.floor(y*rows/h)*cols+Math.floor(x*cols/w)]
      cell.v+=(Math.abs(a[j]-b[j])+Math.abs(a[j+1]-b[j+1])+Math.abs(a[j+2]-b[j+2]))/765
      cell.n++
    }
    return grid.filter(c=>c.n>=w*h/(cols*rows)*.9).map(c=>({...c,score:c.v/c.n})).sort((a,b)=>b.score-a.score)
  }
  return {services,kinds,aid,kind,geom,point,validate,overlap,footprint,assess,powerRows,status,outlook,precedent,changes}
})(typeof module==='object'?require('./vendor/turf.js'):turf)
if(typeof module==='object')module.exports=Recovery
