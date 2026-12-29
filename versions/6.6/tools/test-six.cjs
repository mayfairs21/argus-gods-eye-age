// Exercise rendered markup with real history and forecast payloads. No DOM needed.
const fs=require('fs'),vm=require('vm'),zlib=require('zlib'),assert=require('assert')
process.chdir(__dirname+'/../site')
const read=p=>JSON.parse(fs.readFileSync(p)),idx=read('history/index.json')
const data=read('foresight/index.json'),map=read('assets/risk-map.json')
const stub={addEventListener(){},scrollIntoView(){},isConnected:true}
const ctx=vm.createContext({console,read:(k,f)=>f,$:()=>stub,modal:stub,setInterval(){},set(){},num:String,show(){},both:String,esc:String,
 MON:{areas:[]},Patterns:{region:()=>()=>true},HIST:{day:t=>new Date(t*1000).toISOString().slice(0,10),label:String}})
const run=s=>vm.runInContext(s,ctx)
ctx.data=data;ctx.map=map
for(const f of ['six']){
 const src=fs.readFileSync(f+'.js','utf8')
 run(src.replace('return {open}',"return code=>eval(code)"))
}
const six=s=>run('SIX('+JSON.stringify(s)+')')
six('d=data;geo=map')
for(let k of ['road','flood'])for(let i=0;i<4;i++){
 let t=six('kind="'+k+'";h='+i+';timeline()')
 assert(t.includes('Tennessee')&&!t.includes('NaN'))
 assert(six('scores()').includes('Brier score'))
 assert(six('learning()').includes('Model comparison'))
 for(const s of Object.keys(data.states))assert(!six('state="'+s+'";detail()').includes('undefined'))
}
assert(six('radar()').includes('situations to review'))
for(let k of Object.keys(data.world.domains))for(let i=0;i<=2;i++){
 let m=six('domain="'+k+'";days='+i+';globalRisk()')
 assert(!m.includes('NaN')&&!m.includes('undefined'))
}
for(let i=0;i<3;i++)assert(six('chain='+i+';scenario()').includes('Central case'))
ctx.crime=read('foresight/crime.json')
for(const row of ctx.crime.cards){
 ctx.current=row
 const html=six('crimeData=crime;nationwide=false;agency=current.area;offense=current.category;crimeOutlook()')
 assert(html.includes(row.target)&&html.includes('Historical error range')&&!html.includes('undefined')&&!html.includes('NaN'))
}
console.log('All 416 weather estimates, three cascades, domain menus and crime outlook passed.')

for(const region in ctx.crime.states)for(const kind of [1,2]){
 ctx.region=region;ctx.usType=kind
 const view=six('nationwide=true;usRegion=region;usKind=usType;crimeOutlook()')
 assert(view.includes('Crime across the U.S.')&&!view.includes('NaN')&&!view.includes('undefined'))
}
console.log('All 51 jurisdictions and both offense groups passed.')
