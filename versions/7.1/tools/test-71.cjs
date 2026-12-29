'use strict'
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict')
const read=f=>fs.readFileSync(path.join(__dirname,'../site',f))
const nodes={},get=id=>nodes[id]??={style:{},classList:{toggle(){}},value:id==='purpose'?'site':'',addEventListener(){},focus(){},getContext:()=>new Proxy({},{get:()=>()=>{}})}
const ctx={console,TextDecoder,TextEncoder,URLSearchParams,AbortSignal,location:{search:''},localStorage:{getItem(){}},document:{getElementById:get,querySelector:get,createElement:get,addEventListener(){}},setTimeout(){},clearTimeout(){},RecoveryMap:()=>({paint(){},fit(){},dates:[]}),fetch:async f=>({ok:true,json:async()=>JSON.parse(read(f)),arrayBuffer:async()=>read(f)})}
ctx.self=ctx.window=ctx;vm.createContext(ctx)
for(const f of ['vendor/turf','assets/fflate','plan-core','plan-data','recovery-core','recovery-data','area-core','area-data','area-report','area']){
 const code=read(f+'.js').toString().replace('start().catch','window.api={draw,click,finish,exercise,state:()=>report};window.started=start().catch')
 vm.runInContext(code,ctx,{filename:f})
}
ctx.started.then(()=>{
 const a=ctx.api,d=a.state()
 console.log(d.name,d.counts,d.errors,d.context.length)
 assert.equal(d.context.length,20);assert.equal(d.errors.length,0);assert.equal(d.regions.length,1)
 a.draw();for(const p of [[-86.46,36.38],[-86.44,36.38],[-86.44,36.4],[-86.46,36.4]])a.click(p)
 a.finish();assert.equal(a.state().name,'Custom study area')
 a.exercise(true);const ex=a.state()
 console.log('Exercise',ex.counts,ex.errors)
 assert(ex.change&&ex.estimate&&ex.coverage.sfha);assert.equal(ex.errors.length,0)
 assert.doesNotMatch(nodes.panel.innerHTML,/undefined|NaN/)
 assert.throws(()=>vm.runInContext('AreaCore.boundary(turf.polygon([[[0,0],[1,1],[1,0],[0,1],[0,0]]]))',ctx))
 console.log('7.1 report checks passed')
})
