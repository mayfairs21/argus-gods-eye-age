'use strict'
// Run offline with Node 18+ from the distribution root.
const A=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path')
const site=path.resolve(__dirname,'../site')
const read=f=>fs.readFileSync(path.join(site,f),'utf8')
const P=require('../site/plan-core.js')
const queue=[]
const D=vm.runInNewContext(read('plan-data.js')+';PlanData',{Plan:P,AbortSignal,URLSearchParams,fetch:async()=>({ok:true,json:async()=>queue.shift()})})
const sample=D.exercise(),s=sample.sites[1],m=sample.markets[0]
const model=P.terrain(sample.grids[0])
for(const i of model.hotspots){
 A.equal(model.upstream(i).size,model.acc[i])
 A.equal(model.index(model.at(i)),i)
}
A.ok(model.hotspots.length>0)
A.equal(model.acc.reduce((n,v,i)=>model.down[i]<0?n+v:n,0),model.W*model.H)
const low=P.terrain({bounds:[-86,36,-85.99,36.01],z:[[4,3,4],[2,0,2],[3,1,3]]})
A.equal(low.acc[4],9);A.deepEqual(low.trace(0),[0,4]);A.equal(low.index([-100,40]),-1)
const a=P.assess(s,sample.assets,model)
A.equal(a.soil.group,'D');A.ok(a.drain>0);A.ok(a.hits.some(f=>f.sfha))
A.ok(a.distance>0&&a.distance<200)
A.equal(P.assess({...s,lon:-89},sample.assets,model).distance,null)
A.equal(P.condition({kind:'bridge',deck:'N',super:null}),'Unknown')
A.equal(P.condition({kind:'bridge',deck:7,sub:4}),'Poor')
A.equal(P.condition({kind:'bridge',culvert:7}),'Good')
A.deepEqual([null,94,95,170,171].map(iri=>P.condition({kind:'road',iri})),['Unknown','Good','Fair','Fair','Poor'])
A.equal(P.weighted({a:0,b:null},{a:1,b:1}).score,0)
A.equal(P.weighted({a:null},{a:1}).score,null)
A.equal(P.risks({},m,a).flood,100)
A.equal(P.risks({},m,{hits:[]}).flood,null)
A.equal(P.siteInputs({},null,{distance:null}).access,null)
A.equal(P.siteInputs({traffic:0},m,a).traffic,0)
const c=P.capital(sample.capital,{demand:25,cost:25,need:25,resilience:25},3500000)
A.equal(c.left,250000);A.equal(c.ranked.filter(r=>r.funded).length,3)
const changes=P.changes(sample.land,2010,2025)
A.equal(changes.length,5)
for(const use of ['Erosion','Developed'])A.ok(changes.some(r=>r.to===use&&r.from==='Open'&&r.area>0))
A.throws(()=>P.changes([...sample.land,sample.land[0]],2010,2025),/overlap/)
A.equal(P.opportunity([m])[0].opportunity,null)
A.ok(P.opportunity([m,{...m,firms:m.firms*2}])[0].firms===m.firms)
A.equal(P.forecast({...m,pulse:null,signal:null}).adjust,0)
A.equal(P.forecast({...m,pulse:50}).adjust,2)
A.ok(P.forecast(m,2).path[5].low>P.forecast(m,-1).path[5].demand)
A.throws(()=>P.valid({sites:[s,s]}),/Duplicate/)
A.throws(()=>P.valid({grids:[{...model.grid,z:[[2]]}]}),/grid/)
A.throws(()=>P.valid({projects:[{...sample.projects[0],date:'2025-02-29'}]}),/date/)
A.throws(()=>P.valid({markets:[{...m,labor:-5}]}),/labor/)
A.throws(()=>P.valid({reportOnly:true,sites:[]}))
A.equal(P.valid(JSON.parse(JSON.stringify(sample))).land.length,9)
async function adapters(){
 const f={geometry:{type:'LineString',coordinates:[[-86,36],[-86,36.01]]},properties:{OBJECTID:7,ROUTE_ID:'A',IRI:155,AADT:14500,YEAR_LAST_IMPROVEMENT:2018}}
 const b=[-86,36,-85.99,36.01]
 queue.push({count:1},{features:[f]})
 const road=(await D.query('road',b))[0]
 A.equal(road.traffic,14500);A.equal(road.history[0].date,'2018')
 queue.push({count:2},{features:[f]},{features:[]})
 await A.rejects(D.query('road',b),/Missing page/)
 queue.push({count:2},{features:[f,f]})
 await A.rejects(D.query('road',b),/Duplicate/)
 queue.push({Table:[['Test soil','1','D','Poor']]})
 A.equal((await D.soil([-86,36]))[0].group,'D')
 A.equal(D.convert({...f,properties:{FLD_ZONE:'AE'}},'flood',0).sfha,true)
 A.equal(D.convert({...f,properties:{FLD_ZONE:'X'}},'flood',0).sfha,false)
}
// Load production scripts with a minimal DOM. No remote services or external npm modules.
async function integration(){
 const ui={},saved={},get=id=>ui[id]??={id,style:{},value:'',showModal(){},close(){},click(){}}
 const document={body:{classList:{toggle(){}}},getElementById:get,querySelector:get,querySelectorAll:()=>[],addEventListener(){},createElement:get}
 let blob
 const ctx={document,console,TextDecoder,TextEncoder,AbortSignal,URLSearchParams,Blob,URL:{createObjectURL(b){blob=b;return 'blob:test'}},
  setTimeout:()=>0,clearTimeout(){},localStorage:{getItem:k=>saved[k],setItem:(k,v)=>saved[k]=v},
  FormData:class {constructor(form){return Object.entries(form.values)}},
  RecoveryMap:()=>({paint(){},jump(){},fit(){},bounds:()=>[-88,35,-85,38]}),
  fetch:async f=>{const buf=fs.readFileSync(path.join(site,f));return {ok:true,json:async()=>JSON.parse(buf),arrayBuffer:async()=>buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length)}}}
 ctx.window=ctx;ctx.self=ctx;vm.createContext(ctx)
 for(const f of ['vendor/turf.js','assets/fflate.js','assets/icons.js','recovery-core.js','plan-core.js','plan-data.js','plan.js']){
  let script=read(f)
  if(f==='plan.js')script=script.replace('start().catch','window.uiTest={show,act,setCounty,switchMode,state:()=>({data,code,regions,local,cell}),P};window.started=start().catch')
  vm.runInContext(script,ctx,{filename:f})
 }
 await ctx.started
 const {show,act,setCounty,switchMode,state}=ctx.uiTest
 const data=state().data
 A.equal(data.assets.length,42);A.equal(data.markets.length,21)
 A.equal(data.projects.filter(r=>r.id.startsWith('gtn-')).length,20)
 A.equal(P.valid(JSON.parse(JSON.stringify(data))).projects.length,data.projects.length)
 for(let i=0;i<10;i++){show(i);A.doesNotMatch(ui.panel.innerHTML,/undefined|NaN/)}
 A.equal(state().regions.length,13)
 setCounty('29207');A.equal(state().regions.length,8)
 act('exercise')
 for(let i=0;i<10;i++){show(i);A.match(ui.panel.innerHTML,/Fictional Gallatin/);A.doesNotMatch(ui.panel.innerHTML,/undefined|NaN/)}
 act('peer:47189');show(1);A.equal(state().code,'47165')
 act('traceSite');A.ok(state().cell>=0)
 act('export:full');const demo=await blob.text()
 ui.mode.value='work';switchMode();A.equal(state().code,'29207')
 async function load(content){await ui.file.onchange({target:{files:[{text:async()=>content}]}})}
 await load(demo);A.match(ui.message.textContent,/Exercise/)
 setCounty('47165');show(7)
 const entry=state().data.projects[0]
 act('project:0');act('editProject')
 const submit=values=>ui.edit.onsubmit({preventDefault(){},target:{values,querySelectorAll:()=>[]}})
 submit({date:'2020-01-01',status:'Permitted'});A.match(ui.formError.textContent,/date/)
 submit({date:'2026-12-28',status:'Permitted',permit:'TEST-1'})
 const edited=state().local.projects[0]
 A.equal(edited.history.at(-1).status,entry.status);A.equal(edited.permit,'TEST-1')
 A.equal(JSON.parse(saved['omniscope.planning.v7']).projects.length,1)
 show(0);act('work:0');submit({date:'2026-12-28',action:'Test',source:'Test'})
 A.equal(state().data.assets[0].history.at(-1).action,'Test')
 act('export:local');const local=await blob.text()
 act('export:results');await load(await blob.text());A.match(ui.message.textContent,/results report/)
 act('confirmClear');A.equal(state().local.projects.length,0)
 await load(local);A.equal(state().local.projects[0].permit,'TEST-1')
 act('export:full');const full=await blob.text();act('confirmClear');await load(full)
 A.equal(state().local.projects.length,data.projects.length)
 A.equal(state().local.assets.length,42)
 console.log('7.0 verified • 10 public and 10 exercise panels • '+data.projects.length+' listings • imports, maintenance, permits and history')
}
adapters().then(integration).catch(e=>{console.error(e);process.exitCode=1})
