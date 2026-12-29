const fs=require('fs'),assert=require('assert/strict'),vm=require('vm')
process.chdir(__dirname+'/../site')
const read=p=>fs.readFileSync(p,'utf8'),json=p=>JSON.parse(read(p))
const nodes=new Map(),$=k=>{if(!nodes.has(k))nodes.set(k,{value:'',isConnected:true,scrollIntoView(){},setAttribute(){},addEventListener(){}});return nodes.get(k)}
const ctx=vm.createContext({console,TAU:Math.PI*2,window:{},$,show:(t,html)=>$('#body').innerHTML=html,set:(k,h)=>$(k).innerHTML=h,drawPoints(){},setInterval(){},idmap:new Map(),AGE:{},fetch:async p=>({ok:true,json:async()=>json(p)}),linkOut:()=>"",country:()=>'',both:String,num:String,esc:String})
const run=s=>vm.runInContext(s,ctx)
for(let f of ['health','layers','monitor'])run(read(f+'.js'))
;(async()=>{
 await $('#healthHub').onclick()
 const orig=json('data/disease.json').events
 for(const [i,e] of ctx.AGE.disease.entries()){
   assert.equal(e.lat,orig[i].lat,e.title)
   assert.equal(e.lon,orig[i].lon,e.title)
   assert.equal(e.place,orig[i].place,e.title)
 }
 assert($('#body').innerHTML.includes('17 unplaced'))
 await $('#serviceHub').onclick()
 assert.equal(ctx.AGE.internet.length,236)
 assert($('#body').innerHTML.includes('Archived'))
 $('#filter66').value='Recovered';$('#filter66').onchange()
 assert.equal($('#matches66').innerHTML,'39 reports')
 await $('#lyr-internet').onclick()
 const hit=[]
 ctx.window.drawExtraLayers({beginPath(){},arc(){},stroke(){}},()=>[2,3,1],()=>true,hit)
 assert.equal(hit.length,197)
 assert(!read('index.html').includes('studio.js'))
 run(read('streams.js').replace('return {open}', 'return code=>eval(code)'))
 await $('#streamsHub').onclick()
 for(const [k,x] of Object.entries(json('foresight/streams.json'))){
    ctx.key=k;ctx.groupName=x.group
    run('STREAMS("group=groupName;current=key;render()")')
    assert($('#body').innerHTML.includes(x.name))
    assert(!$('#streamRows').innerHTML.includes('undefined'))
 }
 console.log('All stream panels passed.')
 console.log('Monitor filters, map markers and all 43 bulletin geocodes passed.')
})().catch(e=>{console.error(e);process.exitCode=1})
