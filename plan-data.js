'use strict'
const PlanData=(()=>{
 const P=Plan
 const endpoints={
   bridge:'https://services.arcgis.com/xOi1kZaI0eWDREZv/ArcGIS/rest/services/NationalBridgeInventory_Updated/FeatureServer/0',
   road:'https://services.arcgis.com/xOi1kZaI0eWDREZv/ArcGIS/rest/services/HPMS_National_2024_FullJoin_FHWA/FeatureServer/0',
   flood:'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28',
   wetland:'https://fwspublicservices.wim.usgs.gov/wetlandsmapservice/rest/services/Wetlands/MapServer/0',
   soil:'https://sdmdataaccess.sc.egov.usda.gov/Tabular/post.rest'
 }
 const sources={bridge:'National Bridge Inventory',road:'FHWA HPMS 2024',flood:'FEMA NFHL',wetland:'USFWS NWI',soil:'USDA Soil Data Access',terrain:'Mapzen Terrarium'}
 async function get(url,opts={}){
   const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(45000),...opts})
   if(!r.ok)throw Error('HTTP '+r.status)
   const data=await r.json()
   if(data.error)throw Error(data.error.message||'Data service error')
   return data
 }
 const year=v=>!v?null:/^\d{4}(-|$)/.test(v)?String(v).slice(0,4):typeof v==='number'&&v>1e10?new Date(v).getUTCFullYear():null
 function convert(f,k,i){
   const raw=Object.fromEntries(Object.entries(f.properties).map(([name,v])=>[name.split('.').at(-1).toUpperCase(),v]))
   const r={kind:k,geometry:f.geometry,source:sources[k],url:endpoints[k],id:k+'-'+(raw.OBJECTID??f.id??i),raw}
   if(k==='bridge'){
     Object.assign(r,{id:String(raw.STRUCTURE_NUMBER_008||r.id).trim(),name:raw.FACILITY_CARRIED_007||raw.FEATURES_DESC_006A||'Structure '+r.id,
       deck:raw.DECK_COND_058,super:raw.SUPERSTRUCTURE_COND_059,sub:raw.SUBSTRUCTURE_COND_060,culvert:raw.CULVERT_COND_062,
       condition:raw.BRIDGE_CONDITION,built:raw.YEAR_BUILT_027,inspect:raw.DATE_OF_INSPECT_090,rehab:raw.YEAR_RECONSTRUCTED_106||null,traffic:raw.ADT_029})
     r.id=(raw.STATE_CODE_001?raw.STATE_CODE_001+'-':'')+r.id
   }
   if(k==='road')Object.assign(r,{name:raw.ROUTENAME||raw.ROUTE_ID||'HPMS segment',iri:raw.IRI>0?raw.IRI:null,traffic:raw.AADT>0?raw.AADT:null,
     history:[['Construction',raw.YEAR_LAST_CONSTRUCTION],['Improvement',raw.YEAR_LAST_IMPROVEMENT]].filter(a=>year(a[1])).map(([action,v])=>({action,date:year(v)}))})
   if(k==='flood')Object.assign(r,{name:'Zone '+(raw.FLD_ZONE||'?')+' · '+(raw.ZONE_SUBTY||'NFHL'),sfha:raw.SFHA_TF==='T'||/^[AV]/.test(raw.FLD_ZONE||'')})
   if(k==='wetland')r.name=raw.WETLAND_TYPE||raw.ATTRIBUTE||'Wetland inventory'
   return r
 }
 async function query(k,box){
   const [w,s,e,n]=box
   if(!P.coord(box)||!P.coord([e,n])||(e-w)*(n-s)>(k==='bridge'?.9:k==='road'?.05:.01))throw Error(k==='bridge'?'Zoom to county scale':'Zoom to a neighborhood before requesting detailed layers')
   const url=endpoints[k]+'/query?'
   const q=new URLSearchParams({geometry:box.join(','),geometryType:'esriGeometryEnvelope',inSR:'4326',outSR:'4326',where:'1=1',spatialRel:'esriSpatialRelIntersects',returnCountOnly:'true',f:'json'})
   const {count}=await get(url+q)
   if(!Number.isInteger(count))throw Error('Could not check source count')
   if(count>10000)throw Error(count+' records • zoom closer')
   q.delete('returnCountOnly');q.set('outFields','*');q.set('f','geojson');q.set('returnGeometry','true')
   const data=[],ids=new Set()
   while(data.length<count){
     q.set('resultOffset',String(data.length));q.set('resultRecordCount','500')
     const d=await get(url+q)
     if(!d.features?.length)throw Error('Missing page • zoom closer')
     for(const f of d.features){
       const r=convert(f,k,data.length)
       if(ids.has(r.id))throw Error('Duplicate record in service response')
       ids.add(r.id);data.push(r)
     }
   }
   if(count!==data.length)throw Error('Count changed during request')
   return P.valid({assets:data}).assets
 }
 async function soil(pt){
   if(!P.coord(pt))throw Error('Select a site')
   const query="SELECT m.muname, m.mukey, a.hydgrpdcd, a.drclassdcd FROM mapunit m LEFT JOIN muaggatt a ON m.mukey=a.mukey WHERE m.mukey IN (SELECT * FROM SDA_Get_Mukey_from_intersection_with_WktWgs84('POINT ("+pt.map(x=>x.toFixed(7)).join(' ')+")'))"
   const result=await get(endpoints.soil,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,format:'JSON'})})
   if(!result.Table?.length)throw Error('No soil map unit returned')
   return result.Table.map(([name,id,group,drain])=>({id:'soil-'+id+'-'+pt.join('-'),name,group,drain,kind:'soil',source:sources.soil,url:endpoints.soil,lon:pt[0],lat:pt[1]}))
 }
 async function dem(box){
   const [w,s,e,n]=box
   if(!P.coord(box)||!P.coord([e,n])||e-w>.5||n-s>.5)throw Error('Zoom to less than half a degree')
   const z=Math.min(14,Math.floor(Math.log2(360/Math.max(e-w,(n-s)/Math.cos((s+n)*Math.PI/360)))))
   const size=2**z
   const px=x=>(x+180)/360*size,py=y=>(1-Math.asinh(Math.tan(y*Math.PI/180))/Math.PI)/2*size
   const tileMap=new Map()
   for(let i=Math.floor(px(w));i<=Math.floor(px(e));i++)for(let j=Math.floor(py(n));j<=Math.floor(py(s));j++){
     const r=await fetch('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+z+'/'+i+'/'+j+'.png',{signal:AbortSignal.timeout(20000)})
     if(!r.ok)throw Error('Elevation tile unavailable')
     const im=await createImageBitmap(await r.blob(),{colorSpaceConversion:'none'})
     const c=document.createElement('canvas');c.width=c.height=256
     const ctx=c.getContext('2d');ctx.drawImage(im,0,0);im.close()
     tileMap.set(i+','+j,ctx.getImageData(0,0,256,256).data)
   }
   const W=Math.min(96,Math.floor(256*(px(e)-px(w)))),H=Math.min(96,Math.floor(256*(py(s)-py(n))))
   if(Math.min(W,H)<5)throw Error('Zoom out for more terrain samples')
   const rows=Array.from({length:H},(_,iy)=>Array.from({length:W},(_,ix)=>{
     const x=px(w+(ix+.5)*(e-w)/W),y=py(n-(iy+.5)*(n-s)/H)
     const data=tileMap.get(Math.floor(x)+','+Math.floor(y)),i=4*(Math.floor(x*256)%256+256*(Math.floor(y*256)%256))
     if(!data[i+3]||!(data[i]||data[i+1]||data[i+2]))throw Error('Missing elevation cell')
     return +(data[i]*256+data[i+1]+data[i+2]/256-32768).toFixed(2)
   }))
   return {id:'terrain-'+Date.now(),name:'View elevations • z'+z,bounds:box,z:rows,source:sources.terrain}
 }
 function exercise(){
   const x=-86.45,y=36.39,source='Fictional exercise',county='47165'
   const p=(a,b)=>[x+.001*a,y+.0008*b],pt=(a,b)=>({lon:p(a,b)[0],lat:p(a,b)[1]})
   const rect=(a,b,c,d)=>({type:'Polygon',coordinates:[[p(a,b),p(c,b),p(c,d),p(a,d),p(a,b)]]})
   const sites=['West parcel','Central parcel','East parcel'].map((name,i)=>({name,id:'S'+i,source,county,...pt(i*9-9,i===1?1:5),radius:180,traffic:[13500,26700,22400][i],utilities:[70,75,95][i],zoning:[90,20,95][i],access:[75,90,70][i],outageRisk:[35,75,20][i],delayRisk:[40,65,38][i],laborRisk:[25,45,20][i],floodRisk:[25,90,20][i]}))
   const assets=[
     {kind:'flood',sfha:true,name:'Floodplain',geometry:rect(-2,-11,2,11)},
     {kind:'wetland',name:'Marsh',geometry:rect(-4,-2,-1,4)},
     {kind:'restriction',name:'Conservation buffer',geometry:rect(-12,4,-10,7)},
     {kind:'zoning',name:'Light industrial',geometry:rect(4,1,13,10)},
     ...sites.map((s,i)=>({name:['Loamy sand','Silty clay','Sandy loam'][i],kind:'soil',lat:s.lat,lon:s.lon,group:['B','D','B'][i],drain:['Moderate','Poor','Good'][i]})),
     ...[-6,0,4].map((v,i)=>({kind:'road',name:'Route '+(i+1),iri:[204,115,92][i],traffic:[5500,26700,13500][i],geometry:{type:'LineString',coordinates:[p(-15,v),p(15,v)]},history:[{date:2010+i,action:'Rebuilt'},{date:2021+i,action:'Resurfaced'}]})),
     ...[-6,0,4].map((v,i)=>({kind:'bridge',name:['South','Middle','North'][i]+' crossing',inspect:'2025-05-03',built:1968+15*i,deck:4+2*i,super:6+i,sub:4+2*i,...pt(0,v),history:[{date:'2021-02-18',action:'Joint repair'}]}))
   ].map((r,i)=>({...r,id:'asset-'+i,source}))
   const capital=['Culvert upgrade','Second access road','Wetland restoration','Bridge rehabilitation'].map((name,i)=>({name,id:'C'+i,county,source,cost:[650000,2550000,800000,1800000][i],demand:[3700,7800,2300,9000][i],need:[78,67,83,93][i],resilience:[86,70,94,77][i],...pt(5*i-8,3*i-6)}))
   const projects=sites.map((s,i)=>({...s,id:'p'+i,category:Plan.categories[i],date:'2026-11-30',status:['Construction','Permitted','Approved'][i],permit:i===2?'':'DEMO-'+(80+i),history:[{date:'2025-01-01',status:'Announced'}]}))
   const land=[]
   for(const [year,b,c] of [[2010,-10,13],[2020,-5,12],[2025,2,10]]){
     for(const [use,a,d] of [['Developed',-15,b],['Open',b,c],['Erosion',c,15]])land.push({name:use,use,source,id:use+year,year,geometry:rect(a,-10,d,10)})
   }
   const grids=[{name:'Training valley',id:'g',source,bounds:[...p(-16,-12),...p(16,12)],z:Array.from({length:48},(_,j)=>Array.from({length:64},(_,i)=>+(175+Math.abs(i-32-5*Math.sin(j/9))*.85-j*.52-6*Math.exp(-((i-30)**2+(j-31)**2)/17)).toFixed(2)))}]
   const markets=[['47165','Sumner',218000,4100],['47189','Wilson',182000,3900],['47037','Davidson',741000,19500],['47147','Robertson',84000,1280]].map(([id,name,pop,firms],i)=>({id,name,source,pop,firms,p10:pop*.7,p20:pop*(.88+.02*i),jobs:pop*.3,labor:65+i,income:76000+i*4300,broadband:89+i,permits:2300-i*100,pulse:2+i}))
   return P.valid({sites,assets,capital,land,grids,projects,markets})
 }
 return {sources,query,soil,dem,exercise,get,convert}
})()
