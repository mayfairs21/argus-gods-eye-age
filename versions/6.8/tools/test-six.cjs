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
ctx.local=JSON.parse(zlib.gunzipSync(fs.readFileSync('foresight/'+data.countyFile)))
ctx.catalogs={counties:JSON.parse(zlib.gunzipSync(fs.readFileSync('assets/counties.bin')))}
for(const e of ctx.catalogs.counties)for(const a of e[5])for(let i=2;i<a.length;i++)a[i]+=a[i-2]
six('countyData=local;countyMode=true;tab=0')
let polygons=0
assert.equal(ctx.local.t,data.t)
for(const s of Object.keys(data.states)){
  ctx.st=s
  const plot=six('countyState=st;timeline()')
  const drawn=(plot.match(/<path data-six="county-/g)||[]).length
  assert.equal(drawn,Object.values(ctx.local.areas).filter(x=>x.state===s).length,s)
  assert(!plot.includes('NaN')&&!plot.includes('undefined'),s)
  polygons+=drawn
}
assert.equal(polygons,Object.keys(ctx.local.areas).length)
for(const k of ['road','flood'])for(let i=0;i<4;i++){
 const page=six('tab=0;countyState="TN";countyCode="47165";kind="'+k+'";h='+i+';timeline()')
 assert(page.includes('Sumner County, TN')&&page.includes('Local baseline')&&page.includes('Statewide comparison'))
 assert(six('tab=1;radar()').includes('Emerging signals'))
 assert(six('tab=4;scores()').includes('County replay'))
}
ctx.unavailable=Object.keys(ctx.local.areas).find(id=>!ctx.local.areas[id].flood)
assert(six('countyCode=unavailable;countyState=countyData.areas[unavailable].state;tab=0;timeline()').includes('Estimate withheld'))
console.log(polygons,'county polygons, county selectors, 8 horizons/types, withholding, radar and scores passed.')
assert(six('nationwide=false;countyCrime=true;crimeOutlook()').includes('No verified county series'))
ctx.crime.cards.push({...ctx.crime.cards[0],fips:'47165',area:'Sumner County, TN'})
assert(six('crimeOutlook()').includes('Sumner County, TN'))
