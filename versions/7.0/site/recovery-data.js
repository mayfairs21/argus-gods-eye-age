'use strict'
const RecoveryData=(()=>{
  const R=Recovery
  const urls={
    flood:'https://maps.water.noaa.gov/server/rest/services/nwm/ana_inundation_extent/MapServer/0',
    population:'https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Census_2020_Redistricting_Tracts/FeatureServer/0',
    shelter:'https://gis.fema.gov/arcgis/rest/services/NSS/OpenShelters/MapServer/0',
    assistance:'https://gis.fema.gov/arcgis/rest/services/FEMA/DRC/MapServer/0'
  }
  async function get(url){
    const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(45000)})
    if(!r.ok)throw Error('HTTP '+r.status)
    const d=await r.json()
    if(d.error||d.remark)throw Error(d.error?.message||d.remark||'Provider error')
    return d
  }
  async function arc(k,box,time){
    const query=new URLSearchParams({where:'1=1',outFields:'*',returnGeometry:'true',outSR:'4326',f:'geojson'})
    if(box){
      if(box[2]-box[0]>2||box[3]-box[1]>2)throw Error('Zoom to a local area under 2° across')
      Object.entries({geometry:box.join(','),geometryType:'esriGeometryEnvelope',inSR:'4326',spatialRel:'esriSpatialRelIntersects'}).forEach(([a,b])=>query.set(a,b))
    }
    const base=urls[k]+'/query?'
    const countParams=new URLSearchParams(query)
    countParams.set('f','json');countParams.set('returnCountOnly','true')
    const {count}=await get(base+countParams)
    if(!Number.isInteger(count))throw Error('No completeness check available')
    if(!count)return []
    const d=await get(base+query)
    if(d.exceededTransferLimit||d.properties?.exceededTransferLimit||d.features?.length!==count)
      throw Error('Incomplete response • zoom closer or retry')
    return R.validate({features:d.features.map((f,i)=>{
      const p=Object.fromEntries(Object.entries(f.properties).map(([key,value])=>[key.toLowerCase(),value]))
      const common={kind:k,time,url:urls[k]}
      if(k==='population')return {...f,properties:{kind:k,name:[p.name,p.county_name,p.state_name].filter(Boolean).join(', '),people:p.p0010001,source:'U.S. Census Bureau • 2020 PL 94-171 via Esri',url:urls[k]}}
      if(k==='flood')return {...f,properties:{...common,name:'Modeled inundation '+(p.oid??i+1),source:'NOAA NWM • experimental • retrieval time',note:'High-flow model, partial coverage. Check model vintage.'}}
      return {...f,properties:{...common,name:p.shelter_name||p.drc_name||R.kinds[k],
        source:'FEMA • open listings • retrieval time',status:p.shelter_status||'Listed',
        note:[p.address||p.street_1,p.street_2,p.city,p.state,p.zip,p.org_name,p.days_open,p.hours||[p.hours_open,p.hours_close].filter(Boolean).join(' – ')].filter(Boolean).join(' · ')}}
    })}).features
  }
  async function osm([l,s,r,n]){
    if((r-l)*(n-s)>0.0025||r-l>.1||n-s>.1)throw Error('Zoom to a neighborhood, about 4 km across')
    const box=[s,l,n,r].join(',')
    const q='[out:json][timeout:30];(way["building"]["building"!="no"]('+box+');way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service|living_street|road)(|_link)$"]('+box+'););out geom;'
    const d=await get('https://overpass-api.de/api/interpreter?data='+encodeURIComponent(q))
    const items=[];let skipped=0
    for(const e of d.elements){
      const coords=e.geometry.map(p=>[p.lon,p.lat])
      const building=e.tags.building&&e.tags.building!=='no'
      if(building&&(coords.length<4||String(coords[0])!==String(coords.at(-1)))){skipped++;continue}
      items.push(R.geom(building?'Polygon':'LineString',building?[coords]:coords,{kind:building?'building':'road',
        name:e.tags.name||'Way '+e.id,source:'© OpenStreetMap contributors • ODbL',url:'https://www.openstreetmap.org/way/'+e.id}))
    }
    return {items:R.validate({features:items}).features,skipped}
  }
  function exercise(time){
    const source='EXERCISE • fictional',features=[],reports=[]
    const pt=(x,y)=>[-86.45+x*.001,36.39+y*.0008]
    const add=(kind,name,type,coords,extra={})=>features.push(R.geom(type,coords,{kind,name,source,...extra}))
    const rect=(x,y,w,h)=>[[pt(x,y),pt(x+w,y),pt(x+w,y+h),pt(x,y+h),pt(x,y)]]
    const box=[...pt(-16,-12),...pt(16,12)]
    for(let i=0;i<4;i++)add('population','Sector '+(i+1),'Polygon',rect(-16+i*8,-12,8,24),{people:[630,1250,1820,780][i]})
    for(let j=-10;j<=10;j+=2){
      add('road','Route '+(j+11),'LineString',[pt(-15,j),pt(15,j)])
      for(let i=-14;i<=14;i+=2){
        if(j===10||Math.abs(j-.25*i)<1.2)continue
        add('building','Structure '+(features.length+1),'Polygon',rect(i-.65,j+.45,.6,.9))
        add('building','Structure '+(features.length+1),'Polygon',rect(i+.2,j+.55,.5,.65))
      }
    }
    for(let i=-15;i<=15;i+=4)add('road','Avenue '+(i+16),'LineString',[pt(i,-11),pt(i,11)])
    add('flood','River overflow','Polygon',[[[-15,-6],[-8,-5],[-3,-6],[3,-1],[8,-2],[15,2],[15,6],[7,5],[0,4],[-6,1],[-12,0],[-15,-2],[-15,-6]].map(p=>pt(...p))],{time:time-5400})
    add('track','Simulation track','LineString',[pt(-13,8),pt(-6,6),pt(5,3),pt(14,-5)],{time:time-10800})
    ;[[-10,5],[7,8],[9,1],[-7,-8]].forEach((p,i)=>add(R.aid[i],['North hall','Civic gym','Depot B','Field office'][i],'Point',pt(...p),{time:time-1800,status:'Simulated',note:'Fictional training site'}))
    const states=[['normal','out','out','partial','partial'],['normal','normal','out','unknown','unknown'],['normal','out','partial','partial','restored'],['normal','partial','out','partial','out']]
    states.forEach((list,i)=>list.forEach((status,j)=>reports.push({county:'47165',time:time-(4-j)*5*3600,service:R.services[i],status,confirmed:status==='restored',source,affected:i===0?[0,360,410,192,81][j]:null})))
    const images=[0,1].map(post=>{
      const c=document.createElement('canvas');c.width=960;c.height=720
      const ctx=c.getContext('2d')
      ctx.fillStyle='#263f38';ctx.fillRect(0,0,960,720)
      let seed=725
      const random=()=>((seed=seed*16807%2147483647)/2147483647)
      for(let i=0;i<12000;i++){
        ctx.fillStyle=['#57875855','#6b914655','#152f31aa','#c8aa6355'][i%4]
        ctx.beginPath();ctx.arc(random()*960,random()*720,1+random()*6,0,Math.PI*2);ctx.fill()
      }
      for(const f of features){
        const k=R.kind(f)
        if(!['road','building','flood'].includes(k)||(!post&&k==='flood'))continue
        ctx.beginPath()
        for(const [x,y] of k==='road'?f.geometry.coordinates:f.geometry.coordinates[0])ctx.lineTo(960*(x-box[0])/(box[2]-box[0]),720*(box[3]-y)/(box[3]-box[1]))
        if(k==='road'){ctx.strokeStyle='#999788';ctx.lineWidth=5;ctx.stroke()}
        else {ctx.fillStyle=k==='flood'?'#4da3cfe8':random()>.5?'#ada9a0':'#b4846c';ctx.fill()}
      }
      return c
    })
    return {features,reports,pair:{box,images,name:'Synthetic training scenes'},towns:[['West sector',...pt(-9,-3)],['Central sector',...pt(1,2)],['East sector',...pt(11,7)]]}
  }
  return {arc,osm,get,exercise}
})()
