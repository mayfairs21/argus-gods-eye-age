'use strict'
;(()=>{
const $=x=>document.querySelector(x),id=x=>document.getElementById(x),html=(k,s)=>id(k).innerHTML=s
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const num=x=>Number.isFinite(x)?Math.round(x).toLocaleString('en-US'):'Unknown',day=t=>new Date(t*1000).toISOString().slice(0,10)
const stamp=t=>new Date(t*1000).toISOString().slice(0,16).replace('T',' ')+' UTC',local=t=>new Date(t*1000).toLocaleString('en-US',{timeZone:'America/Chicago',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
const load=async p=>{const r=await fetch(p,{cache:'no-cache'});if(!r.ok)throw Error(p+' unavailable');if(!/\.(bin|gz)$/.test(p))return r.json()
let b=new Uint8Array(await r.arrayBuffer());return JSON.parse(new TextDecoder().decode(b[0]===31?fflate.gunzipSync(b):b))}
const tabs=['Pulse','Confidence','Replay','Digital twin','Analyst','Changes','Recovery'],symbols=['Activity','ShieldAlert','History','Layers','Search','ScanLine','HeartPulse']
const icon=k=>'<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round">'+icons[k]+'</svg>'
const link=(h,t)=>'<a href="'+h+'">'+t+' ↗</a>',aside=$('aside'),canvas=$('canvas'),ctx=canvas.getContext('2d'),earth=new Image()
earth.src='assets/earth-night.jpg'
let archiveDates=[],tab=0,county,areas,byId,states,markets,bridges,towns,history,ledgers,rows=[],events=[],groups=[],cursor=0,start=0,end=0,live=false,timer,serial=0,ready=false,mode='latest',data={events:[],metrics:[]},remote=[],published=[],lastFetch=0
let question='Which Tennessee counties are best positioned for industrial growth?',filter='',limit=30,scenario='Flood',share=25,hours=48,pop='',markers=[],pins=[],bounds,view,ranking=[],kind='road',baseTs=0,preTs=0
const msg=s=>id('message').textContent=s,store='omniscope.73.inputs',grid=new Map(),cache=new Map()
const locKey=(x,y)=>Math.floor(x)+','+Math.floor(y)
function locate(x,y){
 const k=x+','+y
 if(!cache.has(k))cache.set(k,(grid.get(locKey(x,y))||[]).find(c=>{
 const [a,b,d,e]=c.box
 if(x<a||x>d||y<b||y>e)return false
 try{return turf.booleanPointInPolygon([x,y],AreaCore.countyShape(c))}catch{return false}
 })?.id)
 return cache.get(k)
}
function choose(c,zoom=true){
 if(!c)return
 county=c;id('county').value=c.name;id('report').href='area.html?county='+c.id
 pop='';baseTs=preTs=0
 if(zoom)fit(c.box)
}
function fit(box){
 bounds=box
 const [a,b,c,d]=box
 view={x:(a+c)/2,y:(b+d)/2,w:Math.max(.02,c-a)*1.12,h:Math.max(.02,d-b)*1.15,z:1}
 draw()
}
const usa=[-125,24,-66,50]
let project,scale,ratio
const streets=new Map()
function drawStreets(w,h,sx,sy){
 const level=Math.log2(scale*360/256)
 id('osmCredit').hidden=level<12
 if(level<12)return
 const z=Math.min(19,Math.round(level)),n=2**z
 const row=y=>Math.floor(n*(1-Math.asinh(Math.tan(Math.max(-85.05112,Math.min(85.05112,y))*Math.PI/180))/Math.PI)/2)
 const north=j=>sy(Math.atan(Math.sinh(Math.PI*(1-2*j/n)))*180/Math.PI)
 const a=Math.floor((view.x+180-w/2/scale)*n/360),b=row(view.y+h/2/scale/ratio)
 const end=row(view.y-h/2/scale/ratio)
 for(let i=a;sx(i*360/n-180)<w;i++)for(let j=b;j<=end;j++){
   const url='https://tile.openstreetmap.org/'+z+'/'+((i%n+n)%n)+'/'+j+'.png'
   let im=streets.get(url)
   if(!im){
     im=new Image();im.onload=()=>{if(!streetFrame)streetFrame=requestAnimationFrame(()=>{streetFrame=0;draw()})}
     streets.set(url,im);im.src=url
     if(streets.size>400)streets.delete(streets.keys().next().value)
   }
   if(im.naturalWidth)ctx.drawImage(im,sx(i*360/n-180),north(j),scale*360/n+.5,north(j+1)-north(j)+.5)
 }
}
let streetFrame
function draw(){
 if(!view)return
 const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,devicePixelRatio)
 canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr)
 ratio=1/Math.max(.4,Math.cos(view.y*Math.PI/180))
 scale=Math.min(w/view.w,h/view.h/ratio)*view.z
 const sx=x=>w/2+(x-view.x)*scale,sy=y=>h/2-(y-view.y)*scale*ratio
 project=(x,y)=>[sx(x),sy(y)]
 ctx.fillStyle='#081623';ctx.fillRect(0,0,w,h)
 if(earth.naturalWidth&&scale<140){ctx.globalAlpha=.53;ctx.drawImage(earth,sx(-180),sy(90),360*scale,180*scale*ratio);ctx.globalAlpha=1}
 function outline(c,color,fill,width){
 const [a,b,d,e]=c.box
 if(sx(a)>w||sx(d)<0||sy(e)>h||sy(b)<0)return
 ctx.beginPath()
 for(const r of c.row[5]){
 ctx.moveTo(sx(r[0]/1e5),sy(r[1]/1e5))
 for(let i=2;i<r.length;i+=2)ctx.lineTo(sx(r[i]/1e5),sy(r[i+1]/1e5))
 ctx.closePath()}
 if(fill){ctx.fillStyle=fill;ctx.fill('evenodd')}
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
 }
 if(scale>40)for(const c of areas)outline(c,'#355165','#142b38',.7)
 drawStreets(w,h,sx,sy)
 for(const c of states)outline(c,'#7597a9',null,.85)
 if(tab===4)ranking.forEach((r,i)=>outline(r.c,'#51e0c9','rgba(51,230,190,'+(.75/(1+i*.24))+')',1))
 outline(county,'#74ffe0','#39e2b51d',2)
 if(scale>60){
 ctx.font='12px Inter';ctx.fillStyle='#b5cedc';ctx.textAlign='center'
 for(const c of areas)if(sx(c.row[2])>0&&sx(c.row[2])<w&&sy(c.row[3])>0&&sy(c.row[3])<h&&(c.id===county.id||scale>140))ctx.fillText(c.row[0],sx(c.row[2]),sy(c.row[3]))
 }
 pins=[]
 function dot(x,y,color,r,g){
 if(x<0||x>w||y<0||y>h)return
 ctx.fillStyle=color+'30';ctx.beginPath();ctx.arc(x,y,r*2,0,7);ctx.fill()
 ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill()
 if(g)pins.push({x,y,g})
 }
 if(tab===3){
 for(const r of bridges)if(locate(r.lon,r.lat)===county.id)dot(sx(r.lon),sy(r.lat),'#80bfff',2.5)
 for(const [name,s,x,y] of towns)if(s===county.row[1]&&locate(x,y)===county.id){dot(sx(x),sy(y),'#ffffff',3);ctx.fillStyle='white';ctx.fillText(name.replace(/ city| town/g,''),sx(x),sy(y)-9)}
 }
 for(const g of [...markers].reverse())dot(sx(g.anchor.lon),sy(g.anchor.lat),g.score?'#54f4c5':'#ffb367',g.score?5:2.8,g)
 if(tab===4)ranking.slice(0,10).forEach(({c},i)=>{ctx.fillStyle='white';ctx.font='bold 14px Inter';ctx.textAlign='center';ctx.fillText(i+1,sx(c.row[2]),sy(c.row[3]))})
}
let drag
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.offsetX,e.offsetY,view.x,view.y]}
canvas.onpointermove=e=>{if(drag){view.x=drag[2]-(e.offsetX-drag[0])/scale;view.y=Math.max(-85,Math.min(85,drag[3]+(e.offsetY-drag[1])/scale/ratio));draw()}}
canvas.onpointerup=e=>{
 if(!drag)return
 const x=e.offsetX,y=e.offsetY,moved=Math.hypot(x-drag[0],y-drag[1]);drag=null
 if(moved>5)return
 const hit=pins.slice().reverse().find(p=>Math.hypot(p.x-x,p.y-y)<8)
 if(hit)return detail(hit.g)
 const c=byId.get(locate(view.x+(x-canvas.clientWidth/2)/scale,view.y-(y-canvas.clientHeight/2)/scale/ratio))
 if(c){choose(c);render()}
}
canvas.onpointercancel=()=>drag=null
function zoom(f){view.z=Math.min((256*2**19/360)*view.z/scale,Math.max(.1,view.z*f));draw()}
canvas.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?.8:1.25)}
id('plus').onclick=()=>zoom(1.6);id('minus').onclick=()=>zoom(.625)
id('reset').onclick=()=>fit([0,1,2].includes(tab)?usa:county.box)
id('world').onclick=()=>fit([-180,-80,180,80])
new ResizeObserver(draw).observe(canvas)
earth.onload=draw
function modal(s){stop();$('article').innerHTML=s;$('dialog').showModal();$('dialog').scrollTop=0}
const age=t=>{const n=Math.floor((cursor-t)/60);return n<60?n+'m':Math.floor(n/60)+'h '+n%60+'m'}
function detail(g){
 const a=g.anchor
 modal('<small>INTELLIGENCE CONFIDENCE CENTER</small><h2>'+esc(a.title)+'</h2><p>'+g.score+'/100 corroboration · '+g.origins.size+' named origins. +35 per additional origin, capped at 100. Proximity suggests a connection. It cannot establish cause or independence.</p>'+
 (a.fips?link('area.html?county='+a.fips,'County report'):'County unknown')+' <button id="focus">Locate</button>'+
 g.items.map(r=>'<div class="card"><strong>'+r.state+'</strong> · '+age(r.ts)+' before clock<b>'+esc(r.title)+'</b>'+esc(r.source)+' · '+esc(r.category)+'<br><small>'+stamp(r.ts)+' / '+local(r.ts)+'<br>'+r.lat.toFixed(3)+', '+r.lon.toFixed(3)+' · '+esc(r.precision)+' · '+Pulse.dist(a,r).toFixed(1)+' km from first point</small><br>'+(/^https?:\/\//i.test(r.url)?link(esc(r.url),'Source'):'Source link missing')+'</div>').join(''))
 id('focus').onclick=()=>{if(a.fips)choose(byId.get(a.fips),false);fit([a.lon-.4,a.lat-.3,a.lon+.4,a.lat+.3]);$('dialog').close();render()}
}
function stop(){clearInterval(timer);timer=null;id('play').textContent='▶'}
async function frame(selected){
 stop();mode=selected;const token=++serial;msg('Loading observations…')
 const latest=selected==='latest'
 const imported=[...data.events,...data.metrics,...published], newest=imported.reduce((t,r)=>Math.max(r.ts,t),Math.max(history.created,lastFetch,archiveDates.length?Math.min(Date.now()/1000,Date.parse(archiveDates.at(-1)+'T23:59:59Z')/1000):0))
 const date=latest?day(newest):selected
 const d=history.days.find(d=>d.day===date)
 const midnight=Date.parse(date+'T00:00:00Z')/1000
 const jobs=(d?.parts||[]).map(p=>load('history/'+p));if(archiveDates.includes(date))jobs.push(load('pulse-history/'+date+'.gz'));const pages=await Promise.allSettled(jobs)
 if(token!==serial)return
 mode=selected;live=latest&&!!lastFetch
 start=midnight;end=latest?newest:midnight+86399
 const raw=pages.flatMap(p=>Array.isArray(p.value)?p.value:[])
 rows=[...raw,...remote,...data.events].filter(r=>r.ts>=start&&r.ts<=end).map(Pulse.normalize).filter(Boolean)
 for(const r of rows)r.fips=locate(r.lon,r.lat)
 cursor=end;id('slider').max=end-start;id('slider').value=end-start
 id('date').value=date;id('latest').classList.toggle('active',latest)
 msg(pages.some(p=>p.status==='rejected')?'Some archive segments could not load. Results are incomplete.':'')
 limit=30;refresh()
}
function refresh(){
 events=rows.filter(r=>r.ts<=cursor)
 groups=Pulse.group(events)
 const exercise=data.events.some(e=>e.source?.toString().startsWith('Exercise '))||data.metrics.some(m=>m.source.startsWith('FICTIONAL'))
 id('status').textContent=(exercise?'EXERCISE LOADED · ':'')+(cursor<end||mode!=='latest'?'REPLAY':live?'FEED SNAPSHOT':'SAVED SNAPSHOT')+' · '+day(cursor)
 $('output').textContent=stamp(cursor).slice(11)+' / '+local(cursor)+' Gallatin'
 render()
}
function dates(){
 const ds=new Set([...archiveDates,...history.days.map(d=>d.day)])
 for(const r of [...remote,...data.events,...published,...data.metrics])ds.add(day(r.ts))
 if(lastFetch)ds.add(day(lastFetch));ds.add(day(history.created))
 html('date',[...ds].sort().reverse().map(d=>'<option>'+d+'</option>').join(''))
}
async function sync(){
 const files=await Promise.allSettled([...['events-recent','events-geo','streams','pulse','stats'].map(k=>load('data/'+k+'.json')),load('pulse-history/index.json')])
 const ok=files.map(x=>x.value)
 archiveDates=Array.isArray(ok[5])?ok[5].filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)):[];remote=ok.slice(0,4).flatMap(d=>Array.isArray(d?.events)?d.events:[]).filter(r=>r&&Number.isFinite(r.ts)&&r.ts<=Date.now()/1000+60)
 published=[]
 try{if(ok[3]?.metrics?.length)published=Pulse.validate({metrics:ok[3].metrics}).metrics}catch{msg('Invalid published metrics')}
 lastFetch=remote.length?Math.max(Number(ok[4]?.generated)>0&&Number(ok[4]?.generated)<4102444800?Number(ok[4].generated):0,remote.reduce((a,r)=>Math.max(a,r.ts),0)):0
 dates()
 if(mode==='latest'&&!timer&&cursor===end&&(lastFetch||published.length||archiveDates.length))await frame('latest')
 else id('date').value=day(cursor)
}
const stats=(...a)=>html('stats',a.map(([v,t])=>'<div><small>'+t+'</small><b>'+v+'</b></div>').join(''))
const foot=(t,s)=>html('foot','<h3>'+t+'</h3><p>'+s+'</p>')
const options=(a,v)=>a.map(k=>'<option '+(k===v?'selected':'')+'>'+esc(k)+'</option>').join('')
const field=(t,k,v)=>'<label for="'+k+'">'+t+'</label><input id="'+k+'" type="number" min="0" value="'+(v??'')+'">'
const historyFor=c=>[...new Map([...published,...data.metrics].filter(r=>r.fips===c.id&&r.ts<=cursor).map(r=>[r.ts,r])).values()].sort((a,b)=>a.ts-b.ts)
const inCounty=c=>events.filter(e=>e.fips===c.id)
const bar=v=>'<progress max="100" value="'+Math.max(0,Math.min(100,v))+'"></progress>'
function render(){
 if(!ready)return
 $('h1').textContent=tabs[tab]
 document.title='Omniscope 7.4 • '+tabs[tab]
 document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',+b.dataset.tab===tab))
 const localRows=inCounty(county),market=markets.find(m=>m.id===county.id),records=historyFor(county),latest=records.at(-1)||{}
 markers=tab<3?groups:groups.filter(g=>g.items.some(r=>r.fips===county.id))
 html('key','<span class="hot">● Multiple origins</span>　<span class="tag">● Single / unknown</span>')
 stats([num(groups.length),'Incidents'],[num(events.length),'Signals'],[num(groups.filter(g=>g.score).length),'Multi-source'])
 foot('Coverage · '+county.name,localRows.length+' local signals in the selected UTC day through '+stamp(cursor)+'. Orange points can include unverified reports. Select a marker for evidence or a county to focus. '+(lastFetch?'VM export dated '+stamp(lastFetch):'No VM export connected.')+' '+events.filter(r=>/broadcast|transcript|radio/i.test(r.category)).length+' authorized transcript signals across all regions.')
 if(tab<2){
 const choices=['All incidents','Multiple origins','Selected county','Weather','Power','Road','Flood','Quake','Fire','Service','Report','River','Predictions']
 markers=groups.filter(g=>!filter||filter===choices[0]||(filter===choices[1]?g.score:filter===choices[2]?g.items.some(r=>r.fips===county.id):filter==='Predictions'?g.anchor.state==='Prediction':g.kinds.has(filter)))
 if(tab===1){
 const missing=events.filter(r=>r.precision==='unknown').length
 stats([num(events.filter(r=>r.state==='Verified by source').length),'Verified'],[num(events.filter(r=>r.state==='Prediction').length),'Predictions'],[num(missing),'Unclear location'])
 foot('How to read the score','35 points per additional named origin, up to 100. Repeated reports from one origin add no points. Source verification applies to individual records. Geographic estimates and missing evidence are listed inside each incident.')
 }
 aside.innerHTML='<div class="row"><h2>'+(tab?'Evidence review':'Developing incidents')+'</h2><strong>'+num(markers.length)+'</strong></div><p>Sorted by corroboration, then signal types and time.</p><select aria-label="Filter incidents" id="filter">'+options(choices,filter)+'</select>'+
 (markers.slice(0,limit).map((g,i)=>'<button class="card" data-group="'+i+'"><div class="row"><span class="tag '+(g.score?'hot':'')+'">'+[...g.kinds].join(' + ')+'</span><small>'+age(g.last)+' ago</small></div><b>'+esc(g.anchor.title.slice(0,115))+'</b><small>'+g.items.length+' signals · '+g.origins.size+' origins · '+g.score+'/100</small>'+(tab?bar(g.score)+'<small>'+g.anchor.state+' · '+esc(g.anchor.precision)+'</small>':'')+'</button>').join('')||'<p>No matching signals for this window. Try another date or filter.</p>')+(limit<markers.length?'<button id="more">Show more</button>':'')
 id('filter').onchange=e=>{filter=e.target.value;limit=30;render()}
 if(id('more'))id('more').onclick=()=>{limit+=30;render()}
 }else if(tab===2){
 const state=county.row[1],ledger=ledgers[kind].rows.filter(r=>r[1]===state&&r[0]<=cursor&&r[2]===6),closed=ledger.filter(r=>r[0]+21600<=cursor&&r[5]!=null)
 const positive=closed.filter(r=>r[5]),lift=positive.filter(r=>r[3]>r[4])
 const pct=x=>(100*x).toFixed(2)+'%'
 foot('Historical replay · '+id('date').options.length+' available dates','Choose a UTC date and press play. The clock advances 15 minutes per tick. Incident layers use available observations since midnight. Reference maps and market profiles are static. Explorer and linked reports use separate clocks.')
 const bins=Array(24).fill(0);events.forEach(r=>bins[Math.floor((r.ts-start)/3600)]++)
 aside.innerHTML='<h2>Signal timeline</h2><p>'+day(cursor)+' · all regions, hourly UTC</p><div style="display:flex;align-items:end;gap:2px;height:70px">'+bins.map((n,i)=>'<button data-hour="'+i+'" aria-label="'+i+' UTC, '+n+' signals" title="'+i+' UTC · '+n+'" style="background:'+(n?'#56d9bd':'#2c4354')+';flex:1;padding:0;height:'+(3+95*n/Math.max(1,...bins))+'%"></button>').join('')+'</div><p>00　　　　　　　　　12　　　　　　　23</p><h2>Foresight · '+state+'</h2><select id="kind" aria-label="Foresight model">'+options(['road','flood'],kind)+'</select><p>Retrospective six-hour state windows. Model above baseline is a diagnostic, not an issued warning. Outcomes appear only after each window closes.</p><strong>'+lift.length+' of '+positive.length+' positive windows above baseline</strong><p>'+closed.filter(r=>!r[5]&&r[3]>r[4]).length+' of '+(closed.length-positive.length)+' negative windows also above baseline. Overlapping windows can share events.</p>'+
 (ledger.slice(-12).reverse().map(([t,s,h,p,b,y])=>'<div class="card"><small>'+stamp(t)+'</small><b>'+pct(p)+' vs '+pct(b)+' baseline</b>'+(t+21600>cursor||y==null?'Outcome hidden':y?'Reported':'No report')+'</div>').join('')||'<p>No prior windows for this state.</p>')
 id('kind').onchange=e=>{kind=e.target.value;render()}
 }else if(tab===3){
 const count=bridges.filter(b=>locate(b.lon,b.lat)===county.id).length
 const n=pop!==''?Number(pop):records.filter(r=>r.population!=null).at(-1)?.population??market?.pop
 const power=localRows.filter(r=>r.category==='power_outage').sort((a,b)=>b.ts-a.ts)[0]?.props
 const affected=n*share/100
 stats([num(n),'Population'],[num(affected),'Exposed'],[num(affected*hours),'Person-hours'])
 html('key','● Towns　<span style="color:#80bfff">● Bridge records</span>　<span class="tag">● Signals</span>')
 foot(county.name+' · reference inventory',(count||'No')+' mapped bridge records · '+num(power?.customers_tracked??latest.customers)+' tracked power accounts · '+num(power?.customers_out)+' reported out · '+num(latest.services)+' public service sites · '+localRows.filter(r=>['Flood','Weather'].includes(r.kind)).length+' weather or flood signals. Missing inventories remain unknown.')
 aside.innerHTML='<h2>Regional digital twin</h2><p>'+county.name+' · proportional scenario</p><select id="scenario" aria-label="Scenario">'+options(['Flood','Prolonged power outage'],scenario)+'</select>'+field('Population · scenario override','pop',pop||n)+
 '<label>Assumed exposed share · '+share+'%</label><input aria-label="Exposed share" type="range" id="share" min="0" max="100" value="'+share+'"><label>Duration · '+hours+' hours</label><input aria-label="Duration" type="range" id="hours" min="1" max="336" value="'+hours+'">'+
 ['Residents','Power accounts','Public service sites',scenario==='Flood'?'Bridge records':'Road segments'].map((k,i)=>'<div class="card"><div class="row">'+k+'<strong>'+num([n,power?.customers_tracked??latest.customers,latest.services,scenario==='Flood'?count||NaN:latest.roads][i]*share/100)+'</strong></div>'+bar(share)+'</div>').join('')+
 '<p>Uniform exposure across each inventory. Person-hours assume constant exposure for the full duration. Flood exposure does not model water depth. Power exposure does not establish facility failure. '+(market?'Population reference from selected QuickFacts profiles.':'Enter population or import metrics.')+'</p>'+link('recovery.html','Field tools')
 for(const k of ['scenario','pop','share','hours'])id(k).onchange=e=>{const v=e.target.value;if(k==='scenario')scenario=v;if(k==='pop')pop=v===''?'':String(Math.max(0,+v));if(k==='share')share=+v;if(k==='hours')hours=+v;render()}
 }else if(tab===4)analyst()
 else tracking(records,market,localRows)
 draw()
}
function analyst(){
 const q=question.toLowerCase(),tn=/tennessee|\btn\b/.test(q),mo=/missouri|\bmo\b/.test(q),state=tn?'TN':mo?'MO':null
 const namedState=states.find(c=>q.includes(c.row[0].toLowerCase()))
 const matches=areas.filter(c=>q.includes(c.row[0].toLowerCase()))
 const pool=areas.filter(c=>(!(state||namedState)||c.row[1]===(state||namedState.row[1]))&&(!matches.length||matches.includes(c)))
 const type=/health|hospital|clinic|medical/.test(q)?'health':/growth|industrial|business|workforce/.test(q)?'growth':/overlap|disrupt|outage|closure/.test(q)?'overlap':/incident|signal|event|alert|flood|weather/.test(q)?'events':''
 ranking=[]
 const buckets=new Map()
 for(const r of events){if(!buckets.has(r.fips))buckets.set(r.fips,[]);buckets.get(r.fips).push(r)}
 for(const c of pool){
 const m=markets.find(m=>m.id===c.id),a=buckets.get(c.id)||[]
 let score,why
 if(type==='growth'&&m&&[m.labor,m.broadband,m.p20,m.pop].every(Number.isFinite)&&m.p20){
 const growth=100*(m.pop/m.p20-1)
 score=.4*m.labor+.3*m.broadband+.3*Math.min(100,Math.max(0,50+2*growth))
 why=m.labor+'% labor · '+m.broadband+'% broadband · '+growth.toFixed(1)+'% population change'
 }else if(type==='health'){
 const r=historyFor(c).filter(r=>r.population>0&&Number.isFinite(r.unserved)&&r.unserved<=r.population).at(-1)
 if(r){score=100*r.unserved/r.population;why=num(r.unserved)+' underserved of '+num(r.population)+' · '+esc(r.source)+' · '+day(r.ts)}
 }else if(type==='overlap'){
 const r=a.filter(r=>['Power','Road','Service'].includes(r.kind)&&r.state!=='Prediction').sort((a,b)=>a.ts-b.ts)
 let best=[]
 for(let i=0;i<r.length;i++){let kinds=[...new Set(r.slice(i).filter(x=>x.ts-r[i].ts<=10800).map(x=>x.kind))];if(kinds.length>best.length)best=kinds}
 if(best.length>=2){score=best.length;why=best.join(' + ')+' within three hours'}
 }else if(type==='events'){
 score=a.filter(r=>/flood/.test(q)?r.kind==='Flood':/weather/.test(q)?r.kind==='Weather':true).length
 if(!score)continue
 why='matching signals since midnight UTC'
 }
 if(Number.isFinite(score))ranking.push({c,score,why})
 }
 ranking.sort((a,b)=>b.score-a.score)
 const ranked=new Set(ranking.map(x=>x.c.id));markers=type==='growth'||type==='health'?[]:groups.filter(g=>g.items.some(r=>ranked.has(r.fips)))
 stats([num(pool.length),'Counties in scope'],[ranking.length,'With results'],[ranking.length?ranking[0].score.toFixed(1):'—','Top value'])
 const notes={growth:'Screening score = 40% labor participation + 30% broadband + 30% growth index (50 + twice percent population change since 2020, bounded 0–100). Selected QuickFacts profiles only. No zoning or utility capacity test.',health:'Percent of residents reported underserved. Import county metrics with population and unserved for the same period and definition.',overlap:'Distinct disruption types reported within three hours in one county. Sparse data can hide overlaps.',events:'Counts geolocated signals within county boundaries. Report density varies.'}
 foot('Analyst · '+(state||namedState?.row[1]||'United States')+' · '+(matches.length?'named counties':'county comparison'),notes[type]||'Try a suggested question. Supported regions include Tennessee, Missouri, named counties and the US.')
 html('key','Green shading · ranked counties　Numbers · top ten')
 aside.innerHTML='<h2>Omniscope Analyst</h2><p>Ask about growth, service disruptions, healthcare or incident counts.</p><textarea id="ask" aria-label="Research question" rows="3">'+esc(question)+'</textarea><button class="active" id="run">Ask Analyst</button> <button id="examples">Examples</button><div id="suggest" hidden>'+['Which Tennessee counties are best positioned for industrial growth?','Where are communities experiencing overlapping infrastructure disruptions?','Which areas have the greatest unmet need for healthcare access?','Show events in '+county.name].map(t=>'<button class="card" data-q>'+t+'</button>').join('')+'</div>'+
 (ranking.slice(0,limit).map(({c,score,why},i)=>'<div class="card"><strong>'+(i+1)+' · '+c.name+'　'+score.toFixed(1)+(type==='health'?'%':'')+'</strong><p>'+why+'</p><button data-c="'+c.id+'">Map</button> '+link('area.html?county='+c.id,'Area report')+'</div>').join('')||'<p>No matching records. Unmeasured areas cannot be ranked.</p>')+(ranking.length>limit?'<button id="more">More results</button>':'')
 if(id('more'))id('more').onclick=()=>{limit+=30;render()}
 id('examples').onclick=()=>id('suggest').hidden=!id('suggest').hidden
 id('run').onclick=()=>{question=id('ask').value;limit=30;render();fitRanking()}
 id('ask').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();id('run').click()}}
}
function fitRanking(){
 const boxes=ranking.map(x=>x.c.box)
 fit(boxes.length?boxes[0].map((_,i)=>(i<2?Math.min:Math.max)(...boxes.map(b=>b[i]))):usa)
}
function tracking(records,m,signals){
 const change=tab===5,metrics=change?{developed:'Developed hectares',forest:'Forest hectares',permits:'Permits per period',jobs:'Jobs',firms:'Businesses',damaged:'Damaged structures'}:{power:'Accounts served',water:'Water connections served',roads:'Open road segments',housing:'Habitable homes',aid:'Aid slots available',needs:'Households needing help'}
 const baseline=records.find(r=>r.ts===baseTs)||records[0],now=records.at(-1)
 const compare=baseline&&now.ts>baseline.ts
 const valid=Object.keys(metrics).filter(k=>compare&&Number.isFinite(baseline[k])&&Number.isFinite(now[k]))
 const prev=records.find(r=>r.ts===preTs)||records.filter(r=>r.ts>baseline.ts&&r.ts<now.ts)[0]
 const pick=(key,sel,list)=>'<select aria-label="'+key+'" id="'+key+'">'+list.map(r=>'<option value="'+r.ts+'" '+(r===sel?'selected':'')+'>'+stamp(r.ts)+' · '+esc(r.source)+'</option>').join('')+'</select>'
 const power=signals.filter(r=>r.category==='power_outage').sort((a,b)=>b.ts-a.ts)[0]
 stats([records.length,'Observations'],[valid.length,'Comparable'],[Object.keys(metrics).length-valid.length,'Missing pairs'])
 foot(county.name,change?'Compare matched periods and aligned imagery. Development, land loss and damage flags require review. Changes in season, light or image alignment can produce false positives.':'Baseline is the earliest available record by default. Choose a pre-disaster observation and an impact observation. Recovery is measured from impact toward baseline. '+(power?'MassOutage snapshot · '+num(power.props?.customers_out)+' accounts out at '+stamp(power.ts):'No outage count in this window.'))
 aside.innerHTML='<h2>'+(change?'Change detection':'Recovery dashboard')+'</h2><p>'+county.name+'</p>'+
 (compare?'<label>Baseline</label>'+pick('base',baseline,records.slice(0,-1))+(change?'':prev&&prev.ts>baseline.ts?'<label>Impact</label>'+pick('pre',prev,records.filter(r=>r.ts>baseline.ts&&r.ts<now.ts)):'<p>Add an intermediate impact record to measure restoration.</p>')+'<p>Current · '+stamp(now.ts)+' · '+esc(now.source)+'</p>':'<p>Import at least two dated observations for this county. The latest at the dashboard clock becomes current.</p>')+
 '<button id="add">Add observation</button> <button id="save">Export JSON</button>'+
 Object.entries(metrics).map(([k,t])=>{
 const a=baseline?.[k],b=now?.[k],i=prev?.[k],delta=b-a
 const restored=!change&&prev?.ts>baseline?.ts&&Number.isFinite(i)&&(k==='needs'?i>a:i<a)
 return '<div class="card"><div class="row">'+t+'<strong>'+(valid.includes(k)?(delta>0?'+':'')+Number(delta.toFixed(2)):'Unknown')+'</strong></div><small>'+(compare?(a??'—')+' → '+(b??'—'):'Latest · '+(b??'—'))+'</small>'+
 (restored&&valid.includes(k)?bar(100*(b-i)/(a-i))+'<small>Impact '+i+' · '+num(100*(b-i)/(a-i))+'% recovered · '+num(Math.max(0,(a-b)*(k==='needs'?-1:1)))+' gap</small>':'')+'</div>'
 }).join('')+(change?'<h3>Satellite image comparison</h3><p>Choose co-registered images of the same extent. Pixel differences are highlighted in coral.</p><label>Earlier image<input type="file" accept="image/*" id="before"></label><label>Later image<input type="file" accept="image/*" id="after"></label><label>RGB threshold<input type="range" min="1" max="200" value="40" id="threshold"></label><button id="compare">Compare images</button><div id="diff"></div>'+(m?'<p>QuickFacts population · 2010 to 2020<br>'+num(m.p10)+' → '+num(m.p20)+'</p>':''):link('recovery.html','Recovery field map'))
 if(id('base'))id('base').onchange=e=>{baseTs=+e.target.value;preTs=0;render()}
 if(id('pre'))id('pre').onchange=e=>{preTs=+e.target.value;render()}
 id('add').onclick=()=>observation(metrics)
 id('save').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));a.download='omniscope-local.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
 if(change)id('compare').onclick=compareImages
}
async function compareImages(){
 const box=id('diff')
 try{
 const [a,b]=await Promise.all(['before','after'].map(k=>createImageBitmap(id(k).files[0])))
 if(a.width!==b.width||a.height!==b.height)throw Error('Use matching pixel dimensions.')
 const c=document.createElement('canvas'),factor=Math.min(1,1200/Math.max(a.width,a.height)),w=c.width=Math.max(1,Math.round(a.width*factor)),h=c.height=Math.max(1,Math.round(a.height*factor)),z=c.getContext('2d',{willReadFrequently:true})
 function read(im){z.clearRect(0,0,w,h);z.drawImage(im,0,0,w,h);im.close();return z.getImageData(0,0,w,h)}
 const x=read(a).data,out=read(b),y=out.data,threshold=+id('threshold').value
 let count=0,n=0
 for(let i=0;i<x.length;i+=4){
 if(x[i+3]<255||y[i+3]<255)continue
 n++
 if((Math.abs(x[i]-y[i])+Math.abs(x[i+1]-y[i+1])+Math.abs(x[i+2]-y[i+2]))/3>=threshold){count++;y[i]=255;y[i+1]=83;y[i+2]=94}
 }
 z.putImageData(out,0,0)
 box.innerHTML='<p>'+(n?(100*count/n).toFixed(2)+'% changed · '+w+' × '+h+' · threshold '+threshold:'No opaque overlap')+'</p><img alt="Changed pixels" src="'+c.toDataURL()+'">'
 }catch(e){box.textContent=e.message.startsWith('Use matching')?e.message:'Choose two readable images.'}
}
function observation(fields){
 modal('<h2>'+county.name+'</h2><label>Date and time (UTC)<input type="datetime-local" id="when" value="'+stamp(cursor).slice(0,16).replace(' ','T')+'"></label><label>Source <input id="source"></label>'+Object.entries({...fields,population:'Population',unserved:'Residents underserved by healthcare',services:'Public service sites',customers:'Tracked accounts'}).map(([k,t])=>field(t,k)).join('')+'<p>Blank means unknown. Matching county and timestamp updates supplied fields.</p><button id="commit">Save locally</button><p id="err"></p>')
 id('commit').onclick=()=>{
 const ts=Date.parse(id('when').value+'Z')/1000,r={...data.metrics.find(m=>m.ts===ts&&m.fips===county.id),ts,source:id('source').value.trim(),fips:county.id}
 for(const el of document.querySelectorAll('article input[type=number]'))if(el.value!=='')r[el.id]=+el.value
 try{if(Object.keys(r).length===3)throw Error('Enter at least one value.');merge({metrics:[r]});$('dialog').close();frame('latest')}catch(e){id('err').textContent=e.message}
 }
}
function merge(d){
 Pulse.validate(d)
 if(d.metrics?.some(r=>!byId.has(r.fips)))throw Error('Unknown county FIPS.')
 const combine=(k,key)=>[...new Map([...data[k],...(d[k]||[])].map(r=>[key(r),r])).values()]
 const next={events:combine('events',r=>JSON.stringify([r.source,r.ts,r.id||r.title||r.transcript,r.lat,r.lon])),metrics:combine('metrics',r=>r.fips+'-'+r.ts)}
 localStorage.setItem(store,JSON.stringify(next));data=next;dates()
}
function goto(n){
 stop();tab=n;limit=30;aside.scrollTop=0
 render()
 if(n===4)fitRanking()
 else fit(n>=3?county.box:usa)
}
async function boot(){
 ;[history,areas,states,markets,bridges,towns,ledgers]=await Promise.all([load('history/index.json'),Promise.all([load('assets/counties.bin'),load('assets/geocodes.json')]).then(([b,g])=>AreaCore.counties(b,g.counties).filter(c=>c.id)),load('assets/states.bin').then(b=>AreaCore.counties(b,{})),load('planning/markets.json'),load('planning/bridges.json'),load('recovery/places.bin'),Promise.all(['road','flood'].map(k=>load('foresight/'+k+'-replay.gz'))).then(([road,flood])=>({road,flood}))])
 byId=new Map(areas.map(c=>[c.id,c]))
 for(const c of areas){
 const [a,b,d,e]=c.box
 for(let i=Math.floor(a);i<=d;i++)for(let j=Math.floor(b);j<=e;j++){
 const k=locKey(i,j);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(c)
 }}
 html('areas',areas.map(c=>'<option value="'+esc(c.name)+'">'+c.id+'</option>').join(''))
 choose(byId.get('47165'),false);fit(usa)
 id('county').onchange=e=>{
 const v=e.target.value.toLowerCase().trim(),found=areas.filter(c=>c.name.toLowerCase().startsWith(v))
 const c=byId.get(v)||found.find(c=>c.name.toLowerCase()===v)||(found.length===1?found[0]:null)
 if(!c)return msg('Choose a county and state from the list, or enter five-digit FIPS.')
 msg('');choose(c);render()
 }
 id('county').onfocus=e=>e.target.select()
 $('nav').innerHTML=tabs.map((t,i)=>(i===0?'<small>Monitor</small>':i===3?'<small>Analyze</small>':'')+'<button data-tab="'+i+'">'+icon(symbols[i])+t+'</button>').join('')+'<small>Explore</small>'+link('index.html',icon('Earth')+'Globe & radio')+link('planning.html',icon('Map')+'Planning')+link('area.html',icon('Crosshair')+'Area report')+'<button id="help">'+icon('CircleHelp')+'Data guide</button>'
 $('nav').onclick=e=>{const b=e.target.closest('[data-tab]');if(b)goto(+b.dataset.tab)}
 aside.onclick=e=>{
 const b=e.target.closest('button');if(!b)return
 const d=b.dataset
 if('group'in d)detail(markers[+d.group])
 if('hour'in d){stop();id('slider').value=Math.min(end-start,+d.hour*3600+3599);cursor=start+Number(id('slider').value);refresh()}
 if('q'in d){id('ask').value=b.textContent;id('run').click()}
 if(d.c){choose(byId.get(d.c));render()}
 }
 id('help').onclick=()=>{modal('<h2>Using Omniscope</h2><p>Latest opens the newest available UTC day. Choose another date to replay its observations. Select any point for its evidence. Choose Selected county in Pulse to narrow the list.</p><p>Import local JSON with events or metrics. Authorized transcripts require event coordinates and authorized set to true. Local observations stay in this browser. Export them from Recovery.</p>'+'<button id="exercise">Load fictional exercise</button> '+link('sample.json','Example JSON')+' '+link('README-7.4.txt','Data format')+'<p>Local inputs · '+data.events.length+' events and '+data.metrics.length+' observations</p><button id="clear">Remove local inputs</button>');id('exercise').onclick=async()=>{if(data.metrics.length||data.events.length){$('dialog').close();msg('Exercise needs an empty local dataset. Keep your existing observations by using a separate browser profile.');return}merge(await load('sample.json'));$('dialog').close();choose(byId.get('47165'));filter='';await frame('latest');goto(0);fit(county.box)};id('clear').onclick=()=>{if(confirm('Delete all local 7.3 events and metrics?')){localStorage.removeItem(store);location.reload()}}}
 id('date').onchange=e=>frame(e.target.value)
 id('latest').onclick=()=>frame('latest')
 id('slider').oninput=e=>{stop();cursor=start+Number(e.target.value);refresh()}
 id('play').onclick=()=>{
 if(timer)return stop()
 if(cursor>=end)cursor=start
 id('play').textContent='Ⅱ'
 timer=setInterval(()=>{cursor=Math.min(end,cursor+900);id('slider').value=cursor-start;refresh();if(cursor>=end)stop()},750)
 }
 id('upload').onclick=()=>id('input').click()
 id('input').onchange=async e=>{try{merge(JSON.parse(await e.target.files[0].text()));await frame('latest');msg('Imported locally. Choose the record date to replay.')}catch(err){msg('Import failed. '+err.message)}finally{e.target.value=''}}
 try{data=JSON.parse(localStorage.getItem(store))||data}catch{}
 ready=true;dates();await frame('latest');sync();setInterval(sync,900000)
}
boot().catch(e=>{msg('Dashboard could not load. Serve the site over HTTP. '+e.message);console.error(e)})
})()
