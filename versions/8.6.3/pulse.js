'use strict'
const Pulse=(()=>{
 const number=x=>typeof x==='number'&&Number.isFinite(x)
 function normalize(r){
   if(!r||!number(r.ts)||r.ts<0||r.ts>4102444800||!number(r.lat)||!number(r.lon)||Math.abs(r.lat)>90||Math.abs(r.lon)>180)return
   const category=String(r.category||''), broadcast=/broadcast|radio|transcript/i.test(category)
   if((broadcast||r.transcript)&&r.authorized!==true)return
   const title=String(r.transcript||r.title||'').trim(),text=title.toLowerCase()
   if(!title||!(/river_height|weather|storm|power|outage|road|traffic|closure|news|bulletin|broadcast|transcript|radio|flood|earthquake|fire|natural_event|emergency|disaster|tornado|lightning|alert/i.test(category)))return
   let kind=category==="river_height"?"River":/earthquake|aftershock/.test(text+' '+category)?'Quake':/wildfire|brush fire|forest fire/.test(text)?'Fire':/flood|inundat|rising water/.test(text)?'Flood':/tornado|wind|rain|hail|storm|snow|ice |lightning|thunder|blizzard|hurricane|sleet/.test(text+' '+category)?'Weather':/power|blackout|customers out|electric/.test(text+' '+category)?'Power':/road|closed|closure|traffic|bridge/.test(text+' '+category)?'Road':/outage|disruption/.test(text+' '+category)?'Service':'Report'
   if(kind==='Report'&&/news|radio|broadcast|transcript/i.test(category)&&!/evacuat|emergency|disaster|damage|fire/.test(text))return
   const source=String(r.source||'Unknown'),origin=String(r.origin||source).toLowerCase().split(' via ')[0].trim()
   const precision=String(r.precision||r.props?.geo_precision||r.props?.position||(/alert/.test(category)?'alert area • representative point':'unknown'))
   const state=r.prediction===true||/forecast|prediction/.test(category)?'Prediction':r.verified===true||r.props?.status==='reviewed'?'Verified by source':'Preliminary'
   return {...r,title,origin,category,kind,precision,source,state}
 }
 function dist(a,b){return 111.2*Math.hypot(a.lat-b.lat,Math.min(Math.abs(a.lon-b.lon),360-Math.abs(a.lon-b.lon))*Math.cos((a.lat+b.lat)*Math.PI/360))}
 function group(rows){
   const groups=[],bins=new Map(),seen=new Set()
   for(const r of [...rows].sort((a,b)=>a.ts-b.ts)){
     const uid=JSON.stringify([r.origin,r.id||r.title,r.ts,r.lat,r.lon])
     if(seen.has(uid))continue
     seen.add(uid)
     let best=null,score=Infinity
     const y=Math.floor(r.lat*4),x=Math.floor(r.lon)
     if(!/country|state|national/.test(r.precision))for(let j=y-1;j<=y+1;j++)for(let i=x-1;i<=x+1;i++){
       for(const g of bins.get(j+','+i)||[]){
         const a=g.anchor,dt=r.ts-a.ts
         if(dt>10800||/country|state|national/.test(a.precision)||(a.state==='Prediction')!==(r.state==='Prediction'))continue
         const same=a.kind===r.kind,related=[a.kind,r.kind].some(k=>['Weather','Flood'].includes(k))&&[a.kind,r.kind].every(k=>['Power','Weather','Flood','Road','Service'].includes(k))
         if(same&&a.kind==='Power'&&a.fips&&r.fips&&a.fips!==r.fips)continue
         if(!same&&!related||(!same&&dt>5400)||(!same&&a.fips&&r.fips&&a.fips!==r.fips))continue
         if(a.kind==='River'&&a.title!==r.title||a.kind==='Report'&&a.title!==r.title||a.kind==='Quake'&&a.origin===r.origin&&a.id!==r.id)continue
         const km=dist(a,r),s=km+dt/900+(same?0:5)
         if(km<=(same?18:12)&&s<score){best=g;score=s}
       }
     }
     if(!best){
       best={anchor:r,items:[],origins:new Set(),kinds:new Set()}
       groups.push(best)
       const key=y+','+x
       if(!bins.has(key))bins.set(key,[])
       bins.get(key).push(best)
     }
     best.items.push(r);best.last=r.ts;best.kinds.add(r.kind)
     if(r.origin&&r.origin!=='unknown')best.origins.add(r.origin)
   }
   for(const g of groups)g.score=Math.min(100,Math.max(0,g.origins.size-1)*35)
   return groups.sort((a,b)=>b.score-a.score||b.kinds.size-a.kinds.size||b.last-a.last)
 }
 function validate(d){
   if(!d||!['events','metrics'].some(k=>Array.isArray(d[k])&&d[k].length))throw Error('Expected events or metrics arrays.')
   if((d.events||[]).some(x=>!normalize(x)))throw Error('Invalid event, unsupported category or unauthorized transcript. No rows added.')
   if((d.metrics||[]).some(x=>!x||!/^\d{5}$/.test(x.fips)||!number(x.ts)||x.ts<1||x.ts>4102444800||typeof x.source!=='string'||!x.source.trim()||Object.entries(x).some(([k,v])=>!['source','fips','ts'].includes(k)&&(!number(v)||v<0))))throw Error('Metrics require FIPS, epoch seconds, source and nonnegative numbers.')
   return d
 }
 return {normalize,group,validate,dist}
})()
if(typeof module==='object')module.exports=Pulse
