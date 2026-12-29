// Offline UI logic and real catalog regression suite. Node 18+
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict')
process.chdir(__dirname+'/../site')
const read=f=>fs.readFileSync(f,'utf8')
const src=f=>read(f+'.js')
const part=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);assert(i>=0&&j>i,a);return s.slice(i,j)+'\n'}
const elements={},$=key=>elements[key]??={classList:{toggle(){}}}
const ctx=vm.createContext({console,$,$$:()=>[],URL,document:{body:$('body')},setTimeout(){},clearTimeout(){},
  requestAnimationFrame(){}, AGE4:{rotate(){}},earth:{setPointerCapture(){},getBoundingClientRect(){return {top:0}}},
  inverse:null,show(title,html){ctx.content=html},enabled:()=>true,state:{},eventStyle:()=>({icon:'Radar'}),
  ready:true,stats:JSON.parse(read('data/stats.json')),cityList:JSON.parse(read('assets/cities.json')),archiveList:[],archiveTime:1798476000,
  saved:new Set(),localStorage:new Map()})
const run=s=>vm.runInContext(s,ctx)
const g=src('globe'),c=src('cartography'),a=src('app')
run('let flat=false,zoom=1,lat=0,lon=-86,radius=400,cx=600,cy=400,level=1,world=512,centerY=0,road={},styleMenu={},radarOn=false,drag=false,rotating=false,redrawTimer,prefs={},R=Math.PI/180,TAU=2*Math.PI; const draw=()=>{},clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),wrap=x=>(x+540)%360-180,merc=x=>x,unmerc=x=>x;inverse=()=>[lat,lon]')
run(part(c,'function mapMode(on)','let radarOn ='))
run(part(g,'function zoomBy(','function reset()')+part(g,'const dragY =','document.addEventListener(\'keydown\''))
const wheel=y=>ctx.earth.onwheel({deltaY:y,clientX:600,clientY:400,preventDefault(){}})
for(const r of [122,350,1200])for(const lat of [-75,0,36,79]){
  run('flat=false;zoom=1;lat='+lat+';radius='+r+';lon=-86')
  for(let i=0;i<20&&!run('flat');i++)wheel(-70)
  assert(run('flat'))
  wheel(1);assert(run('flat'),'no jitter')
  for(let i=0;i<50&&run('flat');i++)wheel(65)
  assert(!run('flat'));assert(Math.abs(run('lat')-lat)<1e-6);assert(Math.abs(run('lon')+86)<1e-6)
  assert.equal($('#region').textContent,'Global view')
  run('zoom=1.6;zoomBy(1.55)');assert(run('flat'));run('zoomBy(.5)');assert(!run('flat'))
}
run('radius=350;lat=36;zoom=1')
const ptr=(name,id,x)=>ctx.earth['onpointer'+name]({pointerId:id,clientX:x,clientY:400})
ptr('down',1,550);ptr('down',2,650);ptr('move',1,450);ptr('move',2,750);assert(run('flat'))
ptr('move',1,550);ptr('move',2,650);assert(!run('flat'))
run('pointers.clear();zoomBy(3)');ptr('down',1,450);ptr('down',2,750);ptr('move',1,550);ptr('move',2,650);assert(!run('flat'))
console.log('Wheel, zoom controls, pinch reversal and projection center passed.')
run(src('assets/icons'));run(src('routing'));run(src('health'));run(src('feeds'))
run(part(a,'const svg =','$$(\'[data-i]\')')+part(a,'const esc =','function pairMarkup')+part(a,'const regions =','function item(')+part(a,'function distance(','function detail(')+'const '+part(a,'btn = (id,','let pool ='))
run(part(src('live'),'const linkOut =','function savePublicItems'))
run(src('intel'));run(src('coverage'));run(src('reports'))
run(src('layerPanel').slice(src('layerPanel').indexOf('// Intelligence groups')))
run('intelligence()')
const titles=[...ctx.content.matchAll(/class="topicTitle67">([^<]+)<\/span><small>([^<]+)<\/small>/g)]
assert.equal(titles.length,77)
const css=read('omniscope.css')
for(const rule of ['minmax(min(100%,14rem)','white-space:normal','overflow-wrap:anywhere','height:auto','[hidden]','minmax(0,1fr)'])assert(css.includes(rule))
assert(titles.some(t=>/International military actions/.test(t[1])))
console.log('Intelligence titles and captions',titles.length)
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(titles.map(t=>t.slice(1))))
const html=e=>{ctx.event=e;return run('REPORTS.html(event,true)')}
const fire=run("normalize('fire',{features:[{id:'101',geometry:{coordinates:[-86,36]},properties:{IncidentTypeCategory:'WF',IncidentName:'<test>',IncidentSize:314,FireDiscoveryDateTime:1798470000000,PercentContained:0,TotalIncidentPersonnel:21}}]}, {},1798476000)[0]")
const f=html(fire)
for(const text of ['314 acres','0%','Personnel','&lt;test&gt;','UTC / ','CST','id="back"','id="bookmark"','id="nearCam"','id="around"','id="showMap"'])assert(f.includes(text),text)
assert(!f.includes('<test>'))
const simulated={id:'C',category:'crime',title:'Crime record',props:{routing_reason:'Text match',mentions:17,url:'javascript:alert(1)',geo_precision:'city'},lat:36,lon:-86}
const crime=html(simulated)
assert(crime.includes('Text match')&&crime.includes('17')&&!crime.includes('href="javascript:')&&!crime.includes('Street map'))
const alert=html({category:'weather_alert',title:'Storm',props:{expires:'2020-01-01T12:00:00-05:00',instructions:'Stay & check.'}})
assert(alert.includes('expiration time has passed')&&alert.includes('Stay &amp; check.')&&!alert.includes('id="showMap"'))
const data=JSON.parse(read('data/events-recent.json'))
const records=(data.age_parts?JSON.parse(Buffer.concat(data.age_parts.map(([b])=>fs.readFileSync('data/'+b)))):data).events
const seen=new Set()
for(const e of records){
  ctx.event=e
  if(['conflict_event','news','protest','security_story','conflict'].includes(e.category))run('ROUTE.apply(event)')
  if(seen.has(e.category))continue
  seen.add(e.category)
  const page=html(e)
  assert(page.includes('Source fields')&&page.includes('Copy report'),e.category)
  if(e.category==='earthquake')assert(page.includes('Depth')&&page.includes('eventpage/')&&!page.includes('Altitude'))
  if(e.category==='wildfire')assert(page.includes('Satellite heat detection'))
  assert(!page.includes('Invalid Date'),e.category)
}
for(const name of ['perimeters','firms','power-outages','disease','gdelt','gauges','milair']){
 const e=JSON.parse(read('data/'+name+'.json')).events[0]
 ctx.event=e
 if(name==='disease')run('HEALTH.apply(event)')
 if(name==='gdelt')run('ROUTE.apply(event)')
 assert(html(e).includes('Source fields'))
 assert(run('REPORTS.reportText(event)').includes(e.id))
}
console.log('Report markup passed for',seen.size,'catalog categories, 7 overlays and synthetic edge cases.')
// Exercise filtering against the real saved layer names and the modal event hooks.
const buttons=[...ctx.content.matchAll(/class="topicTile" data-topic="([^"]+)".*?class="topicTitle67">([^<]+)<\/span><small>([^<]+)<\/small>/gs)].map(m=>({dataset:{topic:m[1]},textContent:m[2]+' '+m[3]}))
assert.equal(buttons.length,titles.length)
ctx.$$=q=>q==='[data-topic]'?buttons:[]
$('#findTopics').oninput({target:{value:'international military'}})
assert(buttons.filter(b=>!b.hidden).length>=3&&buttons.some(b=>b.hidden))
$('#findTopics').oninput({target:{value:''}})
assert(buttons.every(b=>!b.hidden))
ctx.localStorage.getItem=k=>k==='argus-saved'?'["abc"]':null
assert.equal(run("read('saved',[])[0]"),'abc')
console.log('Intelligence filtering, reset and prior bookmark lookup passed.')
