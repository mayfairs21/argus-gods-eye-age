'use strict'
// Pure functions shared by the offline tests and the analysis view.
const Patterns=(()=>{
  const D=86400
  const day=t=>new Date(t*1000).toISOString().slice(0,10)
  const mapped=e=>Number.isFinite(e.lat)&&Number.isFinite(e.lon)
  const polygon=g=>g&&['Polygon','MultiPolygon'].includes(g.type)
  const shape=a=>a.ring?turf.polygon([[...a.ring,a.ring[0]]]):turf.circle([a.lon,a.lat],a.km,{steps:96})
  function region(a){
    if(!a)return ()=>true
    const area=shape(a),[w,s,e,n]=turf.bbox(area)
    return r=>{
      try{
        if(polygon(r.geom))return turf.booleanIntersects(area,r.geom)
        if(!mapped(r))return false
        if(!a.ring)return distance(a,r)<=a.km
        return r.lon>=w&&r.lat>=s&&r.lon<=e&&r.lat<=n&&turf.booleanPointInPolygon([r.lon,r.lat],area)
      }catch{return false}
    }
  }
  const marine=new Set('AN AM GM PK PZ LM LH LS LO LE LC PH PM PS'.split(' '))
  const regionName=s=>marine.has(s)?'Marine sector '+s:/^[A-Z]{2}$/.test(s||'')?s:null
  function anomalies(rows,index){
    const complete=new Map(index.days.map(d=>[d.day,d.coverage]))
    const end=Math.floor(index.created/D)*D
    const bins=new Map(),result=[],eligible={}
    for(const kind of ['earthquake','storm_report']){
      const days=[]
      for(let t=end-15*D;t<end;t+=D){
        if(Array.from({length:15},(_,j)=>complete.get(day(t-j*D))?.includes(kind)).every(Boolean))days.push(t)
      }
      eligible[kind]=days
    }
    for(const r of rows){
      const k=r.category
      if(!eligible[k]||!mapped(r))continue
      const x=Math.floor(r.lon/5)*5,y=Math.floor(r.lat/5)*5
      const name=k==='earthquake'?y+'° to '+(y+5)+'° lat / '+x+'° to '+(x+5)+'° lon':regionName(r.props.state)
      if(!name)continue
      const key=k+' '+name
      if(!bins.has(key))bins.set(key,{k,name,dates:new Map()})
      const dates=bins.get(key).dates,d=day(r.ts)
      if(!dates.has(d))dates.set(d,[])
      dates.get(d).push(r)
    }
    for(const {k,name,dates} of bins.values()){
      for(const t of eligible[k]){
        const records=dates.get(day(t))||[],count=records.length
        if(count<5)continue
        const values=Array.from({length:14},(_,j)=>dates.get(day(t+(j-14)*D))?.length||0)
        const mean=values.reduce((a,b)=>a+b,0)/14
        const deviation=Math.sqrt(values.reduce((a,b)=>a+(b-mean)**2,0)/14)
        const limit=Math.max(2*mean,mean+3*Math.max(1,Math.sqrt(mean),deviation))
        if(count>limit)result.push({name,k,t,records,mean,limit,values:[...values,count]})
      }
    }
    result.sort((a,b)=>b.t-a.t||b.records.length-a.records.length)
    return {groups:result,eligible}
  }
  // Time-bucket the supporting observations. Keep every qualifying pair.
  function connect(rows,end){
    const buckets=new Map(),groups=new Map(),alerts=[],H=10800
    for(const r of rows){
      if(r.ts>end||r.ts<end-2*D-H)continue
      if(r.category==='weather_alert'&&polygon(r.geom))alerts.push(r)
      if(!mapped(r)||!['lightning','power_outage'].includes(r.category))continue
      const h=Math.floor(r.ts/H)+":"+Math.floor(r.lat)
      if(!buckets.has(h))buckets.set(h,[])
      buckets.get(h).push(r)
    }
    for(const r of rows){
      if(r.category!=='storm_report'||!mapped(r)||r.ts<end-2*D||r.ts>end)continue
      const h=Math.floor(r.ts/H),name=[r.props.county||r.props.city,regionName(r.props.state)].filter(Boolean).join(', ')||r.id
      function add(e,km){
        if(!groups.has(name))groups.set(name,{name,records:new Map(),links:[],types:new Set()})
        const g=groups.get(name)
        g.records.set(r.id,r);g.records.set(e.id,e);g.types.add(e.category)
        g.links.push({storm:r.id,related:e.id,km,seconds:e.ts-r.ts})
      }
      for(let j=h-1;j<=h+1;j++)for(let y=Math.floor(r.lat)-1;y<=Math.floor(r.lat)+1;y++)for(const e of buckets.get(j+":"+y)||[]){
        if(Math.abs(e.ts-r.ts)>H||Math.abs(e.lat-r.lat)>.55)continue
        const km=distance(r,e)
        if(km<=60)add(e,km)
      }
      for(const a of alerts){
        if(Math.abs(a.ts-r.ts)>H||Date.parse(a.props.expires)/1000<r.ts)continue
        if(turf.booleanPointInPolygon([r.lon,r.lat],a.geom))add(a,null)
      }
    }
    return [...groups.values()].map(g=>({...g,types:[...g.types],records:[...g.records.values()].sort((a,b)=>b.ts-a.ts)}))
      .sort((a,b)=>b.types.length-a.types.length||b.records.length-a.records.length)
  }
  return {region,anomalies,connect,shape}
})()
