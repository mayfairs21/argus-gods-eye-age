// Real layer loaders and archive event binding with local data and minimal control stubs.
const fs=require('fs'),vm=require('vm'),zlib=require('zlib'),assert=require('assert/strict')
process.chdir(__dirname+'/../site')
const file=f=>fs.readFileSync(f,'utf8')
const data=async n=>JSON.parse(file('data/'+n+'.json'))
const el=new Map()
const $=k=>{if(!el.has(k))el.set(k,{setAttribute(){}});return el.get(k)}
const ctx=vm.createContext({console,setTimeout,$,data,AGE:{},window:{},num:String,country:()=>'',drawPoints(){},URL})
const run=s=>vm.runInContext(s,ctx)
const app=file('app.js')
run(file('routing.js'))
run(app.slice(app.indexOf('let types = ['),app.indexOf('const satIdx'))+'; const archiveTypes=types')
run(app.slice(app.indexOf('let idmap = new Map()'),app.indexOf('const modal =')))
run(file('layers.js'))
;(async()=>{
 await Promise.all(['crime','international_military','protest','needs_review'].map(k=>$('#lyr-'+k).onclick()))
 const counts={}
 for(const [k,rows] of Object.entries(ctx.AGE)){
    if(!rows.length)continue
    counts[k]=rows.length
    assert(rows.every(e=>e.category===k&&e.props.routing_reason&&e.k>=8))
 }
 assert.equal(Object.keys(counts).length,4)
 assert.equal(Object.values(counts).reduce((a,b)=>a+b),13620)
 assert.deepEqual(counts,JSON.parse(file('foresight/index.json')).world.routing)
 await $('#lyr-international_military').onclick()
 assert(run('!extraOn.international_military&&extraOn.crime&&!extraOn.firms&&!extraOn.milair'))
 const packed=await data('events-recent')
 const rows=JSON.parse(Buffer.concat(packed.age_parts.map(([name])=>fs.readFileSync('data/'+name)))).events
 const grouped={}
 for(const row of rows.filter(e=>['conflict_event','conflict','protest','news','security_story'].includes(e.category))){
   const src=row.category
   const e=run('bindEvent')(row)
   assert(!['conflict_event','conflict'].includes(e.category))
   grouped[src]??={};grouped[src][e.category]=(grouped[src][e.category]||0)+1
 }
 console.log('Layer isolation passed.',counts,grouped)
})().catch(e=>{console.error(e);process.exitCode=1})
