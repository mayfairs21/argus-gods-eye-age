'use strict'
const A=require('node:assert/strict'),fs=require('fs'),zlib=require('zlib'),vm=require('vm')
const T=require('../site/vendor/turf.js'),R=require('../site/recovery-core.js')
const {join}=require('path'),root=join(__dirname,'../site')
const read=f=>fs.readFileSync(join(root,f))
const unpack=f=>JSON.parse(zlib.gunzipSync(read('recovery/'+f)))
const idx=JSON.parse(read('recovery/index.json'))
for(const m of read('recovery.html').toString().matchAll(/(?:src|href)="([^"]+)"/g))A.ok(fs.existsSync(join(root,m[1])),m[1])
A.ok(read('index.html').includes('data-screen="recovery"'))
A.ok(unpack('places.bin').some(([name,st])=>name.startsWith('Gallatin')&&st==='TN'))
const data=unpack(idx.features)
for(const f of data){A.ok(f.properties.time<=idx.asOf);A.ok(f.properties.time>=idx.start)}
for(const [state,file] of Object.entries(idx.power)){
  for(const [code,records] of Object.entries(unpack(file))){
    A.equal(code.slice(0,2),state)
    A.ok(records.every(([t,n])=>idx.scans.includes(t)&&n>=0))
  }
}
const reports=R.powerRows('47165',[[100,4,200],[300,0,200]],[100,200,300])
A.equal(R.status(reports,'Power',150).status,'partial')
A.equal(R.status(reports,'Power',250).status,'unknown')
A.equal(R.status(reports,'Power',350).status,'normal')
A.equal(R.status(reports,'Power',30000).status,'stale')
A.equal(R.status(reports,'Water',350).status,'missing')
const water={county:'47165',service:'Water',status:'restored',time:140,source:'utility'}
A.throws(()=>R.validate({features:[],reports:[water]}))
water.confirmed=true
A.equal(R.status([water],'Water',140).status,'restored')
A.equal(R.status([water,{...water,status:'out'}],'Water',140).status,'conflict')
A.equal(R.status([water],'Water',139).status,'missing')
A.equal(R.outlook([{status:'unknown'}],.25,.15).any,undefined)
const r=R.outlook([{status:'partial'},{status:'out'},{status:'stale'}],.25,.15)
A.ok(r.any>r.alone);A.equal(r.unknown,1);A.equal(r.n,2)
const day=86400,series=Array.from({length:30},(_,i)=>({...water,time:(i+1)*day,status:'out'}))
A.equal(R.precedent(series,31*day,['Water']).rate,1)
A.equal(R.precedent(series.slice(0,4),31*day,['Water']).rate,null)
A.equal(R.precedent(series,31*day,['Internet']).observed,0)
const poly=(a,b,kind)=>Object.assign(T.bboxPolygon([a,0,b,1]),{properties:{name:'Test',kind,source:'QA',people:100,time:1}})
const zone=R.footprint([poly(0,.4,'flood'),poly(.3,.5,'flood')],2)
const line=R.geom('LineString',[[-1,.3],[1,.3]],{name:'Link',kind:'road',source:'test'})
const house=poly(.2,.3,'building'),pop=poly(0,1,'population')
const items=R.validate({features:[house,line,pop]}).features
const exp=R.assess(zone,items,[['Inside',.1,.5],['Outside',.7,.2]])
A.equal(exp.people,50);A.equal(exp.counts.road,1);A.equal(exp.counts.building,1)
A.deepEqual(exp.towns,['Inside']);A.equal(R.assess(zone,[pop,pop],[]).people,null)
A.equal(R.assess(zone,[],[]).people,null)
A.throws(()=>R.validate({features:[R.point([-900,21],{name:'x',source:'a',kind:'report',time:42})]}))
const pixels=Uint8Array.of(0,0,0,255,0,0,0,0)
A.equal(R.changes(pixels,Uint8Array.of(255,255,255,255,255,255,255,255),2,1,2,1).length,1)
A.equal(R.changes(pixels,pixels,2,1,2,1)[0].score,0)
const ctx={Recovery:R,URLSearchParams,AbortSignal,fetch:async url=>({ok:true,json:async()=>{
 if(url.includes('returnCountOnly'))return {count:1}
 if(url.includes('OpenShelters'))return {features:[R.point([-85,36],{shelter_name:'Sample',shelter_status:'Open'})]}
 if(url.includes('DRC'))return {features:[R.point([-85,36],{DRC_NAME:'Example'})]}
 if(url.includes('Tracts'))return {features:[{...pop,properties:{NAME:'Test',P0010001:99}}]}
 if(url.includes('overpass'))return {elements:[{tags:{highway:'primary'},geometry:[{lat:36,lon:-85},{lat:36.01,lon:-85}]}]}
 return {features:[zone]}
}})}
const api=vm.runInNewContext(read('recovery-data.js').toString()+';RecoveryData',ctx)
;(async()=>{
 for(const k of ['flood','population','shelter','assistance']){
   const f=await api.arc(k,[-85,36,-84.99,36.01],100)
   A.equal(R.kind(f[0]),k)
 }
 const osm=await api.osm([-85,36,-84.99,36.01]);A.equal(R.kind(osm.items[0]),'road')
 ctx.fetch=async()=>({ok:true,json:async()=>({count:2,features:[zone]})})
 await A.rejects(()=>api.arc('flood',null,100),/Incomplete/)
 console.log('Recovery tests passed. Archive features:',data.length,'Power shards:',Object.keys(idx.power).length)
})().catch(e=>{console.error(e);process.exitCode=1})
