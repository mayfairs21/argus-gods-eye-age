'use strict'
// All coordinates are WGS84 [longitude, latitude]. Source records stay immutable.
const AreaCore=((T,P,R)=>{
  const feature=g=>T.feature(g), fc=(...a)=>T.featureCollection(a)
  const intersect=(a,b)=>T.intersect(fc(a,b))
  function boundary(input){
    const g=input?.type==='Feature'?input.geometry:input
    if(!['Polygon','MultiPolygon'].includes(g?.type))throw Error('Choose one GeoJSON Polygon or MultiPolygon.')
    const z=feature({type:g.type,coordinates:g.coordinates})
    const pts=T.coordAll(z),b=T.bbox(z)
    if(!pts.length||!pts.every(P.coord)||b[2]-b[0]>=180)throw Error('Use valid coordinates within ±85° latitude and stay on one side of the date line.')
    if(!T.booleanValid(z)||T.kinks(z).features.length)throw Error('The outline crosses itself or has open edges. Undo a corner and try again.')
    const parts=T.flatten(z).features
    for(const poly of parts){
      const [shell,...holes]=poly.geometry.coordinates
      for(const [i,h] of holes.entries()){
        if(!T.booleanPointInPolygon(h[0],T.polygon([shell]))||holes.some((other,j)=>j!==i&&T.booleanPointInPolygon(h[0],T.polygon([other]))))throw Error('Invalid interior rings.')
      }
    }
    for(let i=1;i<parts.length;i++)for(let j=0;j<i;j++)if(intersect(parts[i],parts[j]))throw Error('Overlapping boundary parts.')
    if(!(T.area(z)>=1))throw Error('Draw a boundary of at least 1 m².')
    return z
  }
  // Census archive contains delta-encoded clockwise shells and counterclockwise holes.
  function counties(bounds,geo){
    const byName=new Map(Object.entries(geo).map(([id,a])=>[a[2],id]))
    return bounds.map(row=>{
      for(const ring of row[5])for(let i=2;i<ring.length;i++)ring[i]+=ring[i-2]
      const name=row[0]+', '+row[1]
      return {row,name,id:byName.get(name),box:row[4]}
    })
  }
  const cache=new WeakMap()
  function countyShape(c){
    if(cache.has(c))return cache.get(c)
    const shells=[],holes=[]
    for(const raw of c.row[5]){
      const ring=[]
      for(let i=0;i<raw.length;i+=2)ring.push([raw[i]/1e5,raw[i+1]/1e5])
      if(T.booleanClockwise(ring))shells.push([ring])
      else holes.push(ring)
    }
    for(const h of holes){
      const shell=shells.find(([r])=>T.booleanPointInPolygon(h[0],T.polygon([r])))
      if(!shell)throw Error('Unresolved county ring')
      shell.push(h)
    }
    const z=shells.length===1?T.polygon(shells[0]):T.multiPolygon(shells)
    cache.set(c,z)
    return z
  }
  const areaSum=fs=>fs.length?T.area(fs.length===1?fs[0]:T.union(fc(...fs))):0
  function record(r,kind=r.kind,g=P.geom(r)){
    return {kind,geometry:g,box:T.bbox(g),source:r.source,raw:r}
  }
  function summarize(z,db,purpose){
    const area=T.area(z),box=T.bbox(z),errors=[...db.errors],matches=[],context=[],regions=[],near=[],land=[],pop=[],sfha=[],wet=[],inundated=[]
    const counts={},coverage={},warnings=[]
    const tested=(what,fn)=>{try{return fn()}catch(e){errors.push(what+' • '+e.message);return null}}
    const exact=db.counties.find(c=>cache.get(c)===z)
    for(const c of exact?[exact]:db.counties){
      if(!R.overlap(box,c.box))continue
      tested(c.name,()=>{
        const shape=countyShape(c),part=z===shape?z:intersect(z,shape)
        if(!part||T.area(part)<.000001)return
        const m=c.id&&db.markets.find(x=>x.id===c.id)
        const f=db.forecast?.areas[c.id]
        regions.push({id:c.id,name:c.name,share:T.area(part)/area,market:m||null,
          forecast:f?{history:f.history,flood:f.flood?.values?.map(a=>a[0])||null,road:f.road?.values?.map(a=>a[0])||null}:null,
          scenario:m?P.forecast(m,0,5):null})
      })
    }
    regions.sort((a,b)=>b.share-a.share)
    const regionIDs=new Set(regions.map(c=>c.id).filter(Boolean))
    for(const r of db.unlocated)if(regionIDs.has(r.county))context.push(r)
    const margin=.046/Math.cos(Math.max(Math.abs(box[1]),Math.abs(box[3]))*Math.PI/180)
    const nearbyBox=[box[0]-margin,box[1]-.046,box[2]+margin,box[3]+.046]
    const edge=T.flatten(T.polygonToLine(z)).features
    for(const rec of db.items){
      const {kind:k,geometry:g,raw:r}=rec
      const point=g.type==='Point',canLocate=point&&['gauge','bridge','station','shelter','assistance'].includes(k)
      if(!R.overlap(canLocate?nearbyBox:box,rec.box))continue
      tested(k+' '+r.name,()=>{
        const f=feature(g),poly=/Polygon/.test(g.type)
        let part
        if(poly)part=intersect(z,f)
        const hit=point?T.booleanPointInPolygon(f,z):poly?!!part:T.booleanIntersects(z,f)
        if(!hit){
          if(canLocate){
            const km=Math.min(...edge.map(line=>T.pointToLineDistance(f,line)))
            if(km<=5)near.push({...rec,km})
          }
          return
        }
        matches.push({...rec,overlapM2:part?T.area(part):undefined})
        counts[k]=(counts[k]||0)+1
        if(k==='land')land.push({...r,geometry:part.geometry})
        if(k==='population')pop.push(T.feature(g,{...r,kind:k}))
        if(k==='flood'&&r.sfha===true)sfha.push(part)
        if(k==='wetland')wet.push(part)
        if(k==='inundation')inundated.push(part)
      })
    }
    near.sort((a,b)=>a.km-b.km)
    for(const [k,arr] of Object.entries({sfha,wetland:wet,inundation:inundated})){
      coverage[k]=arr.length?tested(k,()=>areaSum(arr)/area):null
    }
    const years=[...new Set(land.map(r=>r.year))].sort((a,b)=>a-b)
    let change=null
    if(years.length>=2)change=tested('Land surveys',()=>{
      const from=years[0],to=years.at(-1)
      const moves=P.changes(land,from,to).map(({from,to,area})=>({from,to,ha:area}))
      const total=moves.reduce((s,m)=>s+m.ha,0)
      if(!total)return null
      return {from,to,moves,share:total*1e4/area,changedHa:moves.reduce((s,m)=>s+(m.from!==m.to?m.ha:0),0)}
    })
    const estimate=pop.length?tested('Population',()=>{
      const {coverage,overlapping,people,tracts}=R.assess(z,pop,[])
      if(overlapping||coverage>1.000001){warnings.push('Overlapping population polygons. Estimate withheld.');return null}
      return {coverage,people,tracts}
    }):null
    const poor=matches.filter(r=>P.condition({...r.raw,kind:r.kind})==='Poor').length
    const active=matches.filter(r=>r.kind==='project'&&!['Complete','Paused','Canceled'].includes(r.raw.status)).length
    const countyCoverage=regions.reduce((s,c)=>s+c.share,0)
    if(countyCoverage<.995||countyCoverage>1.005)warnings.push('County boundaries cover '+(100*countyCoverage).toFixed(1)+'% of this outline. Check coverage and boundary precision.')
    const concerns=[]
    if(sfha.length)concerns.push('Special flood hazard mapping intersects this area. Check effective maps, elevations and drainage with the floodplain administrator.')
    if(inundated.length)concerns.push('Flood extent records intersect the outline. Verify model dates and observed water levels with local responders.')
    if(wet.length)concerns.push('Wetland inventory intersects the area. Arrange a field delineation before grading.')
    if(counts.restriction)concerns.push('Review the mapped restrictions and their legal extent with the responsible authority.')
    if(poor)concerns.push(poor+' poor-condition transport record(s). Obtain current inspections and load limits before relying on access.')
    if(counts.flag)concerns.push('Inspect the flagged locations and confirm field conditions.')
    const gaps=[]
    const want=(ok,msg)=>{if(!ok)gaps.push(msg)}
    want(counts.road,'Road access and condition')
    want(counts.flood,'Regulatory flood mapping')
    want(counts.wetland,'Wetland delineation')
    want(counts.zoning,'Zoning and permitted uses')
    want(counts.soil,'Site soils')
    want(estimate?.coverage>=.995,'Population across the full boundary')
    want(change?.share>=.995,'Comparable land surveys')
    want(counts.project,'Located project and permit records')
    want(regions.length&&regions.every(c=>c.market),'County demographics')
    want(regions.length&&regions.every(c=>c.forecast?.flood&&c.forecast?.road),'County forecast history')
    const actions=purpose==='recovery'?[
      (counts.building?counts.building+' building footprints intersect. Verify occupancy and damage individually.':'Obtain building footprints and a field damage survey before estimating losses.'),
      (counts.shelter||counts.assistance?'Confirm hours and capacity of listed aid locations.':'Identify open shelters and relief services through local authorities.'),
      'Verify current closures, utility restoration and safe entry with incident command. Review repeat flooding before rebuilding.'
    ]:purpose==='corridor'?[
      'Check right-of-way, crossing permits and route alternatives along the full corridor.',
      'Verify grades, bridge capacity and access at both ends. Model drainage at every crossing.'
    ]:[
      counts.road?'Confirm legal driveway and freight access on mapped roads.':'Obtain road geometry and verify legal freight access.',
      'Request written zoning confirmation and utility capacity for the proposed load.',
      'Review site drainage, foundation conditions and long-term flood exposure before committing capital.'
    ]
    return {version:'7.1',created:new Date().toISOString(),purpose,boundary:z,areaM2:area,perimeterKm:edge.reduce((sum,f)=>sum+T.length(f),0),
      regions,counts,coverage,estimate,change,poor,active,concerns,gaps,actions,warnings,errors,matches,near,context,
      sources:db.sources,issue:db.forecast?.t,archived:db.forecast?.archived,window:db.window,
      method:'Screening only. Points include edges. Lines include touches. Polygons require shared area. Nearby points are outside within 5 km. County data are whole-county context. Coverage gaps are unknown. See AREA.md.'}
  }
  return {boundary,counties,countyShape,record,summarize}
})(...(typeof module==='object'?[require('./vendor/turf.js'),require('./plan-core.js'),require('./recovery-core.js')]:[turf,Plan,Recovery]))
if(typeof module==='object')module.exports=AreaCore
