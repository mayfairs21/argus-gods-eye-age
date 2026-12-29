'use strict'
// Public VM snapshots plug into the existing layer catalog. No polling in the background.
const coverageDefs = [
  ['ipaws','U.S. public alert archive','Bell',7,'FEMA IPAWS · Seven complete UTC days ending at least 24 hours ago. Includes alerts, updates and cancellations. For historical review only.'],
  ['safety','Public alerts & BOLO boards','ShieldAlert',7,'Public civil alerts and state boards. No access to internal police systems. Recheck the agency before acting.'],
  ['appeals','Requests for help & case updates','Bell',7,'Keyword matches in dated agency releases, including resolutions. These are not a list of active cases.'],
  ['bulletins','Police & U.S. Marshals releases','Newspaper',7,'Public releases from participating state agencies, Metro Nashville and the U.S. Marshals. An agency may publish more on its site.'],
  ['international','INTERPOL searches & partner news','Globe',7,'Official Red and Yellow Notice searches open at INTERPOL. Related reports come from partner agencies. No saved notice profiles.'],
  ['stateboards','Official alert directories','ShieldAlert',7,'Direct agency links, including Tennessee, Missouri, Texas, Ohio and Arizona. Choose a directory and open its source.'],
  ['airquality','AirNow monitoring stations','Gauge',5,'Preliminary hourly concentrations from AirNow and its reporting partners. Units differ by pollutant. These are not AQI scores.'],
  ['crests','U.S. river forecasts','Waves',5,'NOAA forecast maxima at or above action stage. Check forecast time, units and local thresholds.'],
  ['airports','Airport weather worldwide','Plane',5,'Latest METARs in the NOAA cache. Search an airport ID, visibility or flight category.'],
  ['aloft','Pilot & aircraft weather reports','CloudLightning',5,'Reported turbulence, icing, wind and temperature aloft. Reports may be approximate.'],
  ['seaobs','Buoys & coastal stations','Waves',1,'NOAA NDBC station readings including waves, wind, pressure and water temperature.'],
  ['crossings','U.S. land border wait times','TrafficCone',7,'CBP delays by crossing, lane and vehicle class. Source timestamps use local time. No coordinates supplied.'],
  ['impacts','Global disaster impacts','Globe',5,'GDACS disaster bulletins and population estimates. Locations are reference points.'],
  ['ukwater','England flood warnings','Waves',5,'Environment Agency flood areas under the Open Government Licence v3.0. Reference locations are approximate.'],
  ['roadstates','Road conditions by state','TrafficCone',7,'Official FHWA travel links for all 50 states, DC and Puerto Rico. Sources may include road closures, cameras and 511 services.'],
  ['coverage','Snapshot source checks','Database',7,'Success, empty, cached and unavailable results are reported separately for each supplemental feed.'],
]
for(const [key,title,icon,k,note] of coverageDefs){
  registerTopic(key,title,icon,note,async()=>{
    const d=await data('coverage-'+key)
    const age=instant()-d.generated
    if(key==='safety' && age>1800) throw Error('Alert snapshot expired')
    let message='Snapshot '+both(d.generated,true)
    for(const state of ['cached','empty','unavailable']){
      const names=d.sources.filter(s=>s.state===state).map(s=>s.source)
      if(names.length) message+=' · '+pretty(state)+' — '+names.join(', ')
    }
    topics[key].snapshot=message
    return d.rows.filter(r=>key==='ipaws'||!r.props.expires || Date.parse(r.props.expires)>Date.now()).map(r=>
      newRecord(key,r.id,r.category,k,r.title,r.source,r.ts,r.props,r.lat,r.lon,r.city,r.url))
  },['airquality','crests'].includes(key)?[38,-96,3.5]:null)
}
topicGroups.push(['Public safety & agency releases',coverageDefs.slice(0,6).map(r=>r[0])],
                 ['Observations & reports',coverageDefs.slice(6).map(r=>r[0])])
const usDefs=[
 ['bridges','National Bridge Inventory','TrafficCone','Highway structures. Condition reflects the inventory edition. Verify closures with the operator.'],
 ['railcross','Railroad grade crossings','TrainFront','Search crossing number, community, road or railroad. Includes public and private crossings.'],
 ['fuel','Alternative fueling & EV stations','Zap','Includes restricted and private facilities. Check access, status and hours before travel.'],
 ['aerodromes','Aviation facilities','Plane','FAA facility designators, names, towns and reported uses.'],
 ['amtrakstops','Amtrak station inventory','TrainFront','Station directory. Includes connecting stops. Check service with Amtrak.'],
 ['ferries','Ferry terminals','Ship','Inventory of terminals, operators and connections. The census year varies by record.'],
]
const nationalMeta=new Map(),nationalCache=new Map()
async function nationalFetch(name){
  const local='data/us/'+name
  const response=await fetch(local).catch(()=>null)
  if(response?.ok&&!response.headers.get('Content-Type')?.includes('text/html'))return response
  const remote=await fetch('https://argus-redesigned.pages.dev/'+local,{credentials:'omit',referrerPolicy:'no-referrer'})
  if(!remote.ok)throw Error('National inventory unavailable')
  return remote
}
async function usBlock(name){
  if(!/^[a-z]+(-idx)?-[0-9a-f]{64}\.bin$/.test(name))throw Error('Invalid inventory file')
  const r=await nationalFetch(name)
  if(!r.ok)throw Error('Missing national inventory file')
  const b=new Uint8Array(await r.arrayBuffer())
  if(crypto.subtle){
    const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',b))
    const hex=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('')
    if(!name.endsWith(hex+'.bin'))throw Error('Incomplete inventory file')
  }
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(fflate.gunzipSync(b)))
}
async function nationalRecords(key){
  const m=await (await nationalFetch(key+'.json')).json()
  const result=[]
  for(const [file,count] of m.index){
    const batch=await usBlock(file)
    if(batch.length!==count)throw Error('Incomplete inventory')
    for(const [oid,state,lat,lon,title,part,line] of batch){
      result.push({extra:key,id:key+'-'+oid,category:state,city:state,lat,lon,title:title||m.title+' '+oid,
        part,line,k:7,ts:0,severity:1,source:'U.S. DOT · BTS',country:'',q:(oid+' '+state+' '+title).toLowerCase()})
    }
  }
  if(result.length!==m.count) throw Error('National count mismatch')
  nationalMeta.set(key,m)
  topics[key].snapshot='National inventory · '+num(m.count)+' records · source edition '+date(m.edited/1000)
  return result
}
async function fullNational(e){
  let m=nationalMeta.get(e.extra)
  if(!m){
    m=await (await nationalFetch(e.extra+'.json')).json()
    nationalMeta.set(e.extra,m)
  }
  const [file,count]=m.parts[e.part]
  if(!nationalCache.has(file)){
    const rows=await usBlock(file)
    if(rows.length!==count)throw Error('Partial details')
    if(nationalCache.size>=3)nationalCache.delete(nationalCache.keys().next().value)
    nationalCache.set(file,rows)
  }
  const values=nationalCache.get(file)[e.line]
  if(!values || values.length!==m.fields.length || e.extra+'-'+Number(values[0])!==e.id)
    throw Error('Record changed. Reload the inventory.')
  return {...e,props:Object.fromEntries(m.fields.map((k,i)=>[k,values[i]])),url:m.source+'/query?where=OBJECTID%3D'+Number(values[0])+'&outFields=*&f=pjson'}
}
async function exportNational(list,b){
  b.disabled=true
  try{
    const parts=['[']
    let batch=[]
    for(let n=0;n<list.length;n++){
      const {q,k,part,line,...rec}=await fullNational(list[n])
      batch.push((n?',':'')+JSON.stringify(rec))
      if(batch.length>=1500){
        parts.push(new Blob(batch))
        batch=[]
        b.textContent=Math.floor(100*(n+1)/list.length)+'%'
        await new Promise(r=>setTimeout(r,0))
      }
    }
    parts.push(new Blob(batch),']')
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob(parts,{type:'application/json'}))
    a.download='Omniscope-'+list[0].extra+'.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  }catch(err){notice('Export stopped. A complete inventory could not be verified.')}
  finally{b.disabled=false;b.textContent='JSON'}
}
for(const [key,title,icon,desc] of usDefs){
  registerTopic(key,title,icon,'Nationwide · filter by state or search the index. Open a record for the full source fields. '+desc,
    ()=>nationalRecords(key),[38,-96,3.5],'https://catalog.data.gov/dataset/'+({
      bridges:'national-bridge-inventory',railcross:'railroad-grade-crossings',fuel:'alternative-fueling-stations',
      aerodromes:'aviation-facilities-33496',amtrakstops:'amtrak-stations',ferries:'ferry-terminals'})[key])
  topics[key].national=true
}
topicGroups.unshift(['U.S. transportation · Data.gov',usDefs.map(r=>r[0])])
