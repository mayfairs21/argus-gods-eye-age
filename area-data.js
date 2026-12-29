'use strict'
const AreaData=(()=>{
  const A=AreaCore,P=Plan,R=Recovery,D=PlanData
  const online={bridge:'National Bridge Inventory',road:'FHWA roads',flood:'FEMA flood zones',wetland:'USFWS wetlands',population:'2020 Census tracts',inundation:'NOAA modeled flooding',osm:'OpenStreetMap buildings and roads',shelter:'FEMA shelter listings',assistance:'FEMA assistance centers'}
  const fromRecovery=f=>A.record(f.properties,f.properties.kind==='flood'?'inundation':f.properties.kind,f.geometry)
  const recs=rows=>rows.map(r=>A.record(r))
  async function packed(url){
    const res=await fetch(url,{cache:'no-store'})
    if(!res.ok)throw Error('Missing '+url)
    return JSON.parse(new TextDecoder().decode(fflate.gunzipSync(new Uint8Array(await res.arrayBuffer()))))
  }
  async function load(){
    const db={counties:[],sources:[],items:[],unlocated:[],markets:[],errors:[],towns:[],land:[]}
    const base=P.blank(),published=P.blank(),local=P.blank()
    async function run(name,path,fn){
      try{
        const info=await fn()
        db.sources.push({name,path,...info})
      }catch(e){db.errors.push(name+' • '+e.message)}
    }
    const g=D.get
    const store=(key,empty)=>JSON.parse(localStorage.getItem(key)||'null')||empty
    await Promise.all([
      run('Census county boundaries','assets/counties.bin',async()=>{
        const [bounds,geo]=await Promise.all([packed('assets/counties.bin'),g('assets/geocodes.json')])
        db.counties=A.counties(bounds,geo.counties);return {rows:bounds.length}
      }),
      run('Places','recovery/places.bin',async()=>{
        db.towns=(await packed('recovery/places.bin')).map(([n,s,x,y])=>[n.replace(/ (CDP|town|city|village|borough)$/,''),x,y])
        return {rows:db.towns.length}
      }),
      run('Natural Earth','assets/land.json',async()=>{db.land=(await g('assets/land.json')).features}),
      run('TDOT • selected Sumner bridges','planning/bridges.json',async()=>{
        base.assets=(await g('planning/bridges.json')).map(r=>({...r,kind:'bridge',source:'TDOT • June 2026',url:'https://mytdot.tn.gov/wp-content/uploads/tdot-docs/tdot/structures/inventory-and-appraisal/sumner.pdf'}))
        return {rows:base.assets.length,date:'2026-06-10'}
      }),
      run('QuickFacts • selected counties','planning/markets.json',async()=>{
        base.markets=(await g('planning/markets.json')).map(r=>({...r,source:'US Census Bureau • QuickFacts'}))
        return {rows:base.markets.length,date:'2010–2025 • mixed vintages'}
      }),
      run('Gallatin • selected listings','planning/projects.json',async()=>{
        base.projects=(await g('planning/projects.json')).map(([name,category,status,notes],i)=>({id:'gtn-'+i,county:'47165',name,category,status,notes,date:'2026-07-22',source:'City of Gallatin',url:'https://www.gallatintn.gov/1722/Developments-in-Gallatin'}))
        return {rows:base.projects.length,date:'2026-07-22'}
      }),
      run('Data centers • site and campus locators','assets/facilities/index.json',async()=>{
        const dc=await g('assets/facilities/index.json')
        const rows=dc.rows.filter(r=>r.stage<3&&P.coord(P.location(r))&&/^(reviewed_site_locator|campus_locator|project_locator|official_boundary)$/.test(r.scope))
        for(const r of rows){
          const x={...r,id:'dc-'+r.id,category:'Industrial',status:['Operating listing','Construction','Announced'][r.stage],date:r.asOf||(!r.source?'2026-12-09':'2026-12-11'),source:!r.source?'Data Center Atlas • Kian Kyars':'Global Data Center Map • Ringmast4r',url:r.link||r.geoLink,notes:[r.scope,r.original,r.owner||r.operator||r.company].filter(Boolean).join(' · ')}
          if(r.stage)base.projects.push(x)
          else db.items.push(A.record(x,'facility'))
        }
        return {rows:rows.length,date:'December 2026 archive'}
      }),
      run('Recovery • storm archive','recovery/index.json',async()=>{
        const m=await g('recovery/index.json'),h=await packed('recovery/'+m.features)
        db.window=[m.start,m.asOf]
        db.items.push(...h.map(fromRecovery))
        return {rows:h.length,time:m.asOf}
      }),
      run('Foresight • county report model','foresight/index.json',async()=>{
        const m=await g('foresight/index.json'),d=await packed('foresight/'+m.countyFile)
        if(!m.t||m.t!==d.t||!d.areas)throw Error('Forecast issue mismatch')
        db.forecast=d
        return {rows:d.eligible,time:d.t}
      }),
      ...[['gauges','gauge','USGS stations'],['coverage-airports','station','Aviation weather stations'],['coverage-crests','crest','River forecast centers']].map(([path,kind,title])=>run(title,'data/'+path+'.json',async()=>{
        const d=await g('data/'+path+'.json')
        const a=(d.events||d.rows).filter(r=>P.coord(P.location(r)))
        db.items.push(...a.map(r=>A.record({id:r.id,name:kind==='station'?r.city:r.title,time:r.ts||d.generated,source:r.source,url:r.url||(r.props?.site?'https://waterdata.usgs.gov/monitoring-location/USGS-'+r.props.site+'/':undefined),lon:r.lon,lat:r.lat,notes:r.props?.max_value_timestep},kind)))
        return {rows:a.length,time:d.generated}
      })),
      run('NIFC fire perimeters','data/perimeters.json',async()=>{
        const d=await g('data/perimeters.json')
        for(const f of d.events){
          const polygon={type:'Polygon',coordinates:f.geom}
          db.items.push(A.record({name:f.title,id:f.id,source:f.source,time:f.ts||d.generated},'fire',polygon))
        }
        return {time:d.generated,rows:d.events.length}
      }),
      ...[false,true].flatMap(saved=>[
        run(saved?'Browser planning':'Published planning',saved?'localStorage':'planning/field.json',async()=>{
          const data=P.valid(saved?store('omniscope.planning.v7',P.blank()):await g('planning/field.json'))
          Object.assign(saved?local:published,data)
          return {rows:P.buckets.filter(k=>k!=='grids').reduce((n,k)=>n+data[k].length,0)}
        }),
        run(saved?'Browser recovery':'Published recovery',saved?'localStorage':'recovery/field.json',async()=>{
          const data=R.validate(saved?store('omniscope.recovery.69',{features:[]}):await g('recovery/field.json'))
          db.items.push(...data.features.map(fromRecovery))
          db.unlocated.push(...data.reports.map(r=>({...r,kind:'service',name:r.service})))
          return {rows:data.features.length+data.reports.length}
        })
      ])
    ])
    for(const [k,kind] of Object.entries({assets:null,projects:'project',markets:'market',sites:'site',capital:'capital',land:'land'})){
      const rows=new Map([base,published,local].flatMap(s=>s[k].map(r=>[r.id,r])))
      for(const r of rows.values()){
        if(k==='markets')db.markets.push(r)
        else if(['projects','capital','sites'].includes(k)&&!P.coord(P.location(r)))db.unlocated.push({...r,kind})
        else db.items.push(A.record(r,kind||r.kind,['projects','capital','sites'].includes(k)?{type:'Point',coordinates:P.location(r)}:P.geom(r)))
      }
    }
    db.sources.sort((a,b)=>a.name.localeCompare(b.name))
    return db
  }
  async function request(k,box){
    const t=Math.floor(Date.now()/1000)
    let items,skipped=0
    if(['bridge','road','wetland','flood'].includes(k))items=recs(await D.query(k,box))
    else if(k==='osm'){
      const data=await RecoveryData.osm(box)
      items=data.items.map(fromRecovery);skipped=data.skipped
    }else items=(await RecoveryData.arc(k==='inundation'?'flood':k,box,t)).map(fromRecovery)
    return {items,source:{name:online[k],time:t,path:'Online • retrieval',rows:items.length,skipped}}
  }
  function combine(db,results){
    const items=db.items.slice(),sources=db.sources.slice(),errors=db.errors.slice()
    for(const [k,r] of Object.entries(results)){
      if(r.error){errors.push(online[k]+' • '+r.error);continue}
      if(!r.items)continue
      sources.push(r.source)
      if(r.source.skipped)errors.push(online[k]+' • '+r.source.skipped+' open building outlines skipped')
      items.push(...r.items)
    }
    return {...db,items,sources,errors}
  }
  return {load,request,combine,online}
})()
