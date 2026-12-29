'use strict'
const Plan = (T=>{
 const finite=Number.isFinite, clip=(x,l=0,h=100)=>Math.min(h,Math.max(l,x))
 const categories=['Commercial','Industrial','Residential','Mixed','Other']
 const stages=['Announced','Pending','Preliminary','Approved','Permitted','Construction','Complete','Paused','Canceled']
 const buckets=['assets','sites','capital','projects','markets','land','grids']
 const blank=()=>Object.fromEntries(buckets.map(k=>[k,[]]))
 const coord=p=>Array.isArray(p)&&p.length>=2&&p.slice(0,2).every(finite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<=85
 const location=r=>[r.lon,r.lat]
 const geom=r=>r.geometry||{type:'Point',coordinates:location(r)}
 const date=v=>/^\d{4}-\d\d-\d\d$/.test(v)&&finite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
 function valid(pack){
   const out=blank()
   if(!pack||typeof pack!=="object"||pack.reportOnly||!buckets.some(k=>k in pack))throw Error('Expected a planning data file')
   for(const k of buckets){
     if(pack[k]===undefined)continue
     if(!Array.isArray(pack[k]))throw Error(k+' must be an array')
     const ids=new Set()
     out[k]=pack[k].map((r,i)=>{
       const check=(ok,msg)=>{if(!ok)throw Error(k+' row '+(i+1)+' • '+msg)}
       check(r&&typeof r==='object'&&typeof r.source==='string'&&r.source.trim(),'Source required')
       check(typeof r.id==='string'&&r.id.length&&typeof r.name==='string'&&r.name.trim()&&r.source,'Need id, name, source')
       check(!ids.has(r.id),'Duplicate ID');ids.add(r.id)
       if(k!=='markets'&&k!=='grids'&&k!=='assets'&&k!=='land'&&(k==='sites'||r.lat!=null||r.lon!=null))check(coord(location(r)),'Coordinates required')
       if(['sites','capital','projects'].includes(k))check(/^\d{5}$/.test(r.county)&&typeof r.county==='string','Five-digit county FIPS')
       if(k==='grids'){
         check(r.bounds?.length===4&&coord(r.bounds)&&coord(r.bounds.slice(2))&&r.bounds[2]>r.bounds[0]&&r.bounds[3]>r.bounds[1],'Check bounds')
         check(Array.isArray(r.z)&&r.z.length>=3&&r.z.length<=512&&r.z[0].length>=3&&r.z[0].length<=512&&r.z.every(row=>Array.isArray(row)&&row.length===r.z[0].length&&row.every(finite)),'Need rectangular elevation grid, 3–512 cells per side')
       }
       if(k==='assets'||k==='land'){
         const g=geom(r)
         delete r.box70;delete g.bbox
         check(['Polygon','MultiPolygon','LineString','MultiLineString','Point'].includes(g.type)&&T.coordAll(g).length&&T.coordAll(g).every(coord)&&T.booleanValid(g),'Invalid geometry')
         if(k==='land')check(/Polygon/.test(g.type)&&r.use&&Number.isInteger(r.year),'Land use needs polygon, year, use')
         else {
           check(['bridge','road','flood','wetland','restriction','zoning','soil'].includes(r.kind),'Unknown asset kind')
           check(r.kind==='bridge'||r.kind==='soil'?g.type==='Point':r.kind==='road'?/LineString/.test(g.type):/Polygon/.test(g.type),'Geometry does not match kind')
           if(r.kind==='road')for(const x of ['traffic','iri'])if(r[x]!=null)check(finite(r[x])&&r[x]>=0,'Invalid road value')
           if(r.history)check(Array.isArray(r.history)&&r.history.every(v=>v.date&&v.action),'History needs date and action')
         }
       }
       if(k==='sites'){
         check(finite(r.radius)&&r.radius>0&&r.radius<=10000,'Radius in meters, up to 10000')
         for(const x of ['utilities','zoning','access','laborRisk','delayRisk','outageRisk','floodRisk'])if(r[x]!=null)check(finite(r[x])&&r[x]>=0&&r[x]<=100,x+' must be 0 to 100')
         if(r.traffic!=null)check(finite(r.traffic)&&r.traffic>=0,'Traffic cannot be negative')
       }
       if(k==='projects'){
         check(stages.includes(r.status)&&categories.includes(r.category)&&date(r.date),'Check phase, sector and date')
         if(r.history)check(Array.isArray(r.history)&&r.history.every(x=>date(x.date)&&stages.includes(x.status)),'Invalid status history')
       }
       if(k==='markets'){
         check(/^\d{5}$/.test(r.id),'Market id must be FIPS')
         for(const x of ['p10','p20','pop','income','firms'])check(finite(r[x])&&r[x]>0,x+' must be positive')
         for(const x of ['jobs','labor','sales','broadband','permits','signal','pulse'])if(r[x]!=null)check(finite(r[x]),'Numeric '+x+' required')
       }
       if(k==='markets')for(const x of ['labor','broadband'])if(r[x]!=null)check(r[x]>=0&&r[x]<=100,x+' must be 0 to 100')
       if(k==='capital'){
         check(finite(r.cost)&&r.cost>0&&finite(r.demand)&&r.demand>=0,'Check cost and service demand')
         check([r.need,r.resilience].every(v=>finite(v)&&v>=0&&v<=100),'Need and resilience must be 0–100')
       }
       return r
     })
   }
   return out
 }
 // All rasters are north-up, equally spaced latitude / longitude cell centers.
 function terrain(grid){
   const {z,bounds:[w,s,e,n]}=grid,H=z.length,W=z[0].length
   const dx=T.distance([w,(s+n)/2],[e,(s+n)/2])*1000/W,dy=T.distance([w,n],[w,s])*1000/H
   const a=z.flat(),count=a.length,down=new Int32Array(count).fill(-1),grade=new Float64Array(count),acc=new Uint32Array(count).fill(1)
   const at=i=>[w+(i%W+.5)*(e-w)/W,n-(Math.floor(i/W)+.5)*(n-s)/H]
   const index=([x,y])=>x<w||x>=e||y<=s||y>n?-1:Math.floor((x-w)/(e-w)*W)+W*Math.floor((n-y)/(n-s)*H)
   const edge=i=>i<W||i>=count-W||i%W===0||i%W===W-1
   for(let i=0;i<count;i++){
     const row=Math.floor(i/W),col=i%W
     for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
       if((!u&&!v)||row+v<0||row+v>=H||col+u<0||col+u>=W)continue
       const j=i+u+v*W,sl=(a[i]-a[j])/Math.hypot(dx*u,dy*v)
       if(sl>grade[i]){down[i]=j;grade[i]=sl}
     }
   }
   const sorted=Array.from(a.keys()).sort((i,j)=>a[j]-a[i])
   for(const i of sorted)if(down[i]>=0)acc[down[i]]+=acc[i]
   const upstream=i=>{
     const region=new Set([i])
     for(let k=sorted.length-1;k>=0;k--)if(region.has(down[sorted[k]]))region.add(sorted[k])
     return region
   }
   const trace=i=>{const out=[];while(i>=0){out.push(i);i=down[i]}return out}
   const rank=sorted.filter(i=>!edge(i)&&(down[i]<0||acc[i]>=Math.max(5,count*.025))).sort((i,j)=>acc[j]-acc[i])
   const hotspots=[]
   for(const i of rank)if(acc[i]>=5&&!hotspots.some(j=>Math.hypot(i%W-j%W,Math.floor(i/W)-Math.floor(j/W))<Math.max(2,W*.11))){hotspots.push(i);if(hotspots.length===8)break}
   return {at,index,dx,dy,a,W,H,down,grade,acc,trace,upstream,hotspots,edge,grid,lo:a[sorted.at(-1)],hi:a[sorted[0]]}
 }
 function assess(r,assets,model){
   const center=location(r),zone=T.circle(center,r.radius/1000,{steps:48}),hits=[]
   let road=null,dist=Infinity
   for(const f of assets){
     if(f.kind==='road'){
       T.flattenEach(geom(f),line=>{
         const d=T.pointToLineDistance(center,line)*1000
         if(d<=5000&&d<dist){dist=d;road=f}
       })
     }else if(T.booleanIntersects(zone,geom(f)))hits.push(f)
   }
   const i=model?.index(center)??-1
   const slope=i>=0?model.grade[i]*100:null,drain=i>=0?model.acc[i]*model.dx*model.dy/10000:null
   return {zone,hits,road,distance:road?dist:null,slope,drain,soil:hits.filter(f=>f.kind==='soil').sort((a,b)=>T.distance(center,geom(a))-T.distance(center,geom(b)))[0],sink:i>=0&&model.down[i]===-1}
 }
 function condition(f){
   if(f.kind==='road')return finite(f.iri)&&f.iri>=0?f.iri<95?'Good':f.iri<=170?'Fair':'Poor':'Unknown'
   if(f.kind!=='bridge')return 'Unknown'
   const v=[f.deck,f.super,f.sub,f.culvert].filter(x=>/^\d$/.test(String(x))).map(Number)
   return ({G:'Good',F:'Fair',P:'Poor'})[f.condition]||(!v.length?'Unknown':Math.min(...v)>=7?'Good':Math.min(...v)>=5?'Fair':'Poor')
 }
 function weighted(v,w){
   const keys=Object.keys(w).filter(k=>w[k]>0),known=keys.filter(k=>finite(v[k]))
   const total=known.reduce((s,k)=>s+w[k],0)
   return {score:total?known.reduce((s,k)=>s+v[k]*w[k],0)/total:null,known:known.length,possible:keys.length,missing:keys.filter(k=>!finite(v[k]))}
 }
 function capital(items,w,budget){
   const max=Math.max(1,...items.map(r=>r.demand)),ceiling=Math.max(1,...items.map(r=>r.cost))
   const ranked=items.map(r=>({...r,...weighted({...r,demand:100*r.demand/max,cost:100*(1-r.cost/ceiling)},w)})).sort((a,b)=>b.score-a.score)
   let left=budget
   for(const r of ranked){r.funded=r.score!=null&&r.cost<=left;if(r.funded)left-=r.cost}
   return {ranked,left}
 }
 const growth=m=>100*((m.pop/m.p20)**(1/5.25)-1)
 function opportunity(list){
   const med=xs=>{const a=xs.toSorted?xs.toSorted((x,y)=>x-y):xs.slice().sort((x,y)=>x-y);return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2}
   const pressure=m=>m.pop*m.income/m.firms
   const ref=med(list.map(pressure))
   return list.map(m=>({...m,rate:growth(m),density:m.firms*1000/m.pop,opportunity:list.length>=2?100*pressure(m)/ref*(1+growth(m)/100)**3:null})).sort((a,b)=>b.opportunity-a.opportunity)
 }
 function forecast(m,shock=0,horizon=5){
   const recent=growth(m),prior=100*((m.p20/m.p10)**.1-1)
   const trend=.7*recent+.3*prior
   const pulse=m.pulse??m.signal
   const adjust=finite(pulse)?clip(.1*pulse,-2,2):0
   const path=Array.from({length:horizon+1},(_,i)=>{
     const population=m.pop*(1+trend/100)**i
     const demand=d=>100*(population/m.pop)*(1+(shock+d)/100)**i*(1+adjust/100)**Math.min(i,2)
     return {year:2025+i,population,demand:demand(0),low:demand(-2),high:demand(2)}
   })
   return {recent,prior,trend,adjust,path}
 }
 function siteInputs(s,m,a){
   const traffic=s.traffic??a.road?.traffic
   return {labor:m?.labor,demographics:m?clip(m.income/1200):null,broadband:m?.broadband,traffic:finite(traffic)?clip(traffic/300):null,utilities:s.utilities,zoning:s.zoning,access:s.access??(finite(a.distance)?clip(100-a.distance/10):null)}
 }
 function risks(s,m,a){
   return {flood:s.floodRisk??(a.hits.some(f=>f.kind==='flood'&&f.sfha===true)?100:null),outages:s.outageRisk,labor:s.laborRisk??(finite(m?.labor)?clip(100-m.labor):null),delays:s.delayRisk}
 }
 function changes(land,y0,y1){
   const x=land.filter(r=>r.year===y0),y=land.filter(r=>r.year===y1),moves=[]
   for(const arr of [x,y])for(let i=0;i<arr.length;i++)for(let j=i+1;j<arr.length;j++){
     const common=T.intersect(T.featureCollection([T.feature(geom(arr[i])),T.feature(geom(arr[j]))]))
     if(common&&T.area(common)>1)throw Error('Same-year land polygons overlap. Resolve duplicates to compare areas.')
   }
   for(const a of x)for(const b of y){
     const part=T.intersect(T.featureCollection([T.feature(geom(a)),T.feature(geom(b))]))
     if(part)moves.push({from:a.use,to:b.use,area:T.area(part)/10000,geometry:part.geometry})
   }
   return moves
 }
 return {valid,blank,geom,coord,location,terrain,condition,assess,weighted,capital,opportunity,forecast,siteInputs,risks,changes,categories,stages,buckets,clip}
})(typeof module==='object'?require('./vendor/turf.js'):turf)
if(typeof module==='object')module.exports=Plan
