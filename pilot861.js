'use strict'
window.Pilot861=(()=>{
 const cases={'latest':'Latest research issue','2024091000':'Francine · Sep 10, 2024','2024092600':'Helene · Sep 26, 2024','2024122600':'Winter storms · Dec 26, 2024','2025031400':'March storms · Mar 14, 2025','2025040200':'April storms · Apr 2, 2025','2025040400':'April storms · Apr 4, 2025','2025070300':'July floods · Jul 3, 2025','2025070500':'July floods · Jul 5, 2025'}
 const steps=[6,12,24,36,48,54,60,66,72],states=['TX','LA','TN']
 const pct=p=>p==null?'—':(p*100).toFixed(1)+'%',fmt=n=>n==null?'—':n.toLocaleString('en-US'),mph=g=>g==null?'—':Math.round(g*2.23694)+' mph'
 const when=t=>new Date(t*1000).toISOString().slice(0,16).replace('T',' ')+' UTC'
 const stamp=t=>esc(both(t,true)),num5=x=>x==null?'—':x.toFixed(5)
 const fetchP=async k=>{const r=await fetch('foresight/'+k+'.json',{cache:'no-cache'});if(!r.ok)throw Error(k);return r.json()}
 let geo,meta,keys,data,summary,context,serial=0,county='47165',region='All',lead=12,mode='own',which='latest',tab=0
 const local=s=>document.querySelector('#p861 '+s)
 const choices=(obj,value)=>Object.entries(obj).map(([k,t])=>'<option value="'+esc(k)+'" '+(value===k?'selected':'')+'>'+esc(t)+'</option>').join('')
 const band=(n,limits,colors)=>n==null?'#243447':colors[limits.filter(k=>n>=k).length]
 const ramp=['#193954','#226b86','#38aba9','#edbc63','#ed805c','#eb5675']
 const views={All:'0 0 900 492',TX:'0 22 620 470',LA:'410 170 250 192',TN:'545 18 355 130'}
 function projection([x,y]){return [(x+107.5)*33.1,(37.7-y)*39.2]}
 function path(g){
   const rings=g.type==='Polygon'?g.coordinates:g.coordinates.flat()
   return rings.map(a=>'M'+a.map(pt=>projection(pt).map(u=>u.toFixed(1)).join(',')).join('L')+'Z').join('')
 }
 const sizes=()=>keys.filter(f=>region==='All'||meta[f][1]===region)
 const area=f=>meta[f][0]+', '+meta[f][1]
 const replay=()=>data.mode==='replay'
 const live=()=>Date.now()/1000-data.issue<=7*3600
 const observed=(f,row)=>{
   if(replay())return row&&row[3]>=0?row[5]:null
   const s=context.signals[f]
   return s?.t&&Math.abs(context.checked-s.t)<=3600?s.n:null
 }
 function frame(){
   const rows=data.frames[lead]
   return Object.fromEntries(keys.map((f,i)=>[f,rows?.[i]||[]]))
 }
 function paint(f,row){
   if(mode==='wind'&&row[1]==null)return '#243447'
   if(mode==='out')return band(observed(f,row),[1,50,250,1000,5000],ramp)
   if(mode==='wind')return band(row[1]*2.23694,[10,20,30,40,55],ramp)
   return band(row[0],[.05,.1,.2,.4,.6],ramp)
 }
 function text(f,r){
   const n=observed(f,r)
   return mode==='own'?pct(r[0]):mode==='wind'?mph(r[1]):n==null?'Unknown':fmt(n)+' out'
 }
 function service(f){
   if(replay())return '<p>Current alerts and river data are hidden during historical replay.</p>'
   const s=context.signals[f]||{},water=context.gauges[f]||[],warnings=context.alerts[f]||[]
   const reading=a=>a&&esc(a[0]+' '+a[1]+' · '+String(a[3]||'').replaceAll('_',' ')+' · '+a[2])
   const sourceDate=stamp(context.checked)
   const flags=water.filter(x=>['minor','moderate','major'].includes(x[3]?.[3]))
   return '<div class="ey">Official context · NOAA</div><small>Retrieved '+sourceDate+'</small>'+
    (warnings.length?warnings.map(a=>'<p>'+linkOut(a[2],a[0])+' · expires '+stamp(a[1])+'</p>').join(''):'<p>'+(context.nwsOK?'No matching county alerts in this snapshot.':'NWS alerts unavailable.')+'</p>')+
    '<details><summary>NWPS · '+water.length+' gauges · '+flags.length+' forecast to flood</summary>'+
    (water.length?water.map(([id,name,o,a])=>'<p>'+linkOut('https://water.noaa.gov/gauges/'+encodeURIComponent(id),name)+'<br>'+(o?'Observed · '+reading(o)+'<br>':'')+(a?'Forecast · '+reading(a):'')+'</p>').join(''):'<p>No current station records for this area.</p>')+'</details>'+
    '<details><summary>Outage observations and changes</summary><p>'+(s.t?fmt(s.n)+' customers reported out · '+stamp(s.t)+(context.checked-s.t>3600?' · stale':''):'No county count available.')+'</p>'+
    '<p>Hourly change '+fmt(s.rate)+' · acceleration '+fmt(s.accel)+' per hour² · difference from the typical count '+fmt(s.delta)+'.</p><p>'+fmt(s.near??0)+' nearby counties reached 250 in the latest available hour. '+fmt(s.odin??0)+' ODIN incident records. '+(s.agreement||'')+' Missing measurements remain blank.</p></details>'
 }
 function detail(f,r){
   const [name,state,pop,bridges]=meta[f],p=r[0],s=summary.leads[lead],bin=s?.bins?.find(b=>p>=b[0]&&(p<b[1]||b[1]===1))
   const now=observed(f,r),visibleOutcome=mode==='out'&&replay()
   const binInfo=bin?'In the held-out test, '+pct(bin[4])+' of '+fmt(bin[2])+' scored windows in the '+pct(bin[0])+'–'+pct(bin[1])+' band reached 250. This is a group result.':'No scored comparison for this probability band.'
   const flood=!replay()&&(context.gauges[f]||[]).some(a=>['minor','moderate','major'].includes(a[3]?.[3]))
   const selectedHigh=p!=null&&p>=summary.cut
   const sample=summary.support?.[f]??0
   const peak=r[1]!=null?'NOAA '+(lead>48?'GFS':'HRRR')+' gust · '+mph(r[1])+' · '+stamp(data.run+(lead>48?lead+6:lead)*3600):'Weather guidance unavailable'
   return '<div class="ey">'+esc(state)+' · FIPS '+f+'</div><h1>'+esc(name)+'</h1>'+
    '<div class="p861figure">'+text(f,r)+'</div><small>'+(mode==='own'?'Estimated probability of 250+ customers out':mode==='wind'?'NOAA model guidance':visibleOutcome?'Reported peak in target window':'Latest county report at snapshot time')+'</small>'+
    '<div class="p861line"></div><div class="ey">Evidence</div><p>'+peak+'</p>'+
    (lead<=48&&p!=null?'<p>County baseline '+pct(r[2])+' · Omniscope '+pct(p)+'. The model uses local and neighboring gusts, the forecast horizon and the county’s January 2024 reporting history.</p>'+
     '<p>'+binInfo+'</p><p>'+fmt(sample)+' scored windows for this county across all test horizons.'+(sample<10?' Very limited local evidence.':'')+'</p>'+
     (s.skill<=0||summary.states[state].skill<=0?'<p class="p861warn">Below historical baseline in this state or horizon. Research use only.</p>':''):'<p>Outage probabilities stop at 48 hours. Later frames show wind guidance only.</p>')+
    (visibleOutcome?'<p>ORNL EAGLE-I · '+fmt(r[4])+'/24 readings. '+(now==null?'Insufficient coverage to score.':now>=250?'Threshold reached.':'Below threshold.')+'</p>':'')+
    '<div class="p861line"></div><div class="ey">Community exposure</div><p>'+fmt(pop)+' residents · '+(bridges?fmt(bridges):'No listed')+' bridge records. County totals describe exposure, not expected losses.</p>'+
    '<p>'+(flood?'Review access near forecast flood locations. ':'')+(selectedHigh?'Review backup power at service sites and access for restoration crews.':p==null?'No outage estimate at this lead.':'No outage review flag for this window.')+'</p>'+
    service(f)+'<div class="p861line"></div><button id="p861locate">Locate on main map ↗</button>'
 }
 function mapPanel(){
   const select=Object.fromEntries(sizes().sort((a,b)=>area(a).localeCompare(area(b))).map(f=>[f,area(f)]))
   if(!select[county])county=Object.keys(select)[0]
   const shape=geo.filter(([f])=>select[f]).map(([f,path])=>'<path fill-rule="evenodd" data-fips="'+f+'" d="'+path+'"><title></title></path>').join('')
   return '<div class="between"><div><div class="ey">Weather and power · 413 counties and parishes</div><h1>Community outage risk</h1></div><div class="controls"><select aria-label="Forecast issue" id="p861case">'+choices(cases,which)+'</select><select aria-label="State" id="p861region">'+choices({All:'All states',TX:'Texas',LA:'Louisiana',TN:'Tennessee'},region)+'</select><select aria-label="County or parish" id="p861county">'+choices(select,county)+'</select></div></div>'+
    '<div class="between"><span class="tag">'+(replay()?'Historical replay · simulated issue':live()?'Research issue · not an official warning':'Expired research issue · archived')+' · '+stamp(data.issue)+'</span><small>NOAA cycle · '+when(data.run)+'</small></div>'+
    '<div class="grid"><div><div class="box p861map"><div class="controls"><button data-plot="own">Omniscope probability</button><button data-plot="wind">NOAA gust</button><button data-plot="out">'+(replay()?'EAGLE-I outcome':'Reported outages')+'</button></div>'+
    '<div class="between"><b id="p861hover"></b><span id="p861tally"></span></div><svg id="p861svg" role="img" aria-label="County forecast map" viewBox="'+views[region]+'">'+shape+'</svg><div id="p861legend"></div></div>'+
    '<div class="box"><div class="between"><b id="p861valid"></b><button id="p861play">Play timeline</button></div>'+
    '<input type="range" min="0" max="8" step="1" value="'+steps.indexOf(lead)+'" aria-label="Future timeline" id="p861range"><div class="p861ticks">'+steps.map(h=>'<button data-h="'+h+'">+'+h+'</button>').join('')+'</div>'+
    '<p id="p861note"></p></div><div id="p861rank"></div></div>'+
    '<div class="box" id="p861details"></div></div>'
 }
 function update(){
   if(!local('#p861svg'))return
   const a=frame(),windOnly=lead>48
   if(windOnly&&(mode==='own'||mode==='out'&&replay()))mode='wind'
   local('#p861range').value=steps.indexOf(lead)
   local('#p861range').setAttribute('aria-valuetext',lead+' hours')
   local('#p861county').value=county
   local('#p861valid').textContent=mode==='out'&&!replay()?'Observed · snapshot '+when(context.checked):mode==='wind'?'+'+lead+' h · valid '+when(data.run+(windOnly?lead+6:lead)*3600):'+'+lead+' h · '+when(data.issue+(lead-6)*3600).slice(0,-4)+' – '+when(data.issue+lead*3600)
   local('#p861note').textContent=mode==='out'&&!replay()?'Only readings within an hour of snapshot collection are mapped. This view stays fixed as forecast time changes.':windOnly?'NOAA GFS guidance through 72 hours. The outage model has no estimates beyond 48 hours.':mode==='wind'?'HRRR gust sampled from nine grid points near the county center at the start of the window. This is model guidance, not a warning.':'Each stop shows a separate six-hour window ending at the selected lead. The target is 250 or more customers reported out. Gaps between sampled windows are not interpolated.'
   document.querySelectorAll('#p861 [data-h]').forEach(b=>b.classList.toggle('on',+b.dataset.h===lead))
   document.querySelectorAll('#p861 [data-plot]').forEach(b=>{b.classList.toggle('on',b.dataset.plot===mode);b.disabled=windOnly&&(b.dataset.plot==='own'||b.dataset.plot==='out'&&replay())})
   for(const el of local('#p861svg').querySelectorAll('[data-fips]')){
    const f=el.dataset.fips,r=a[f]
    el.setAttribute('fill',r.length||mode==='out'?paint(f,r):'#243447')
    el.querySelector('title').textContent=area(f)+' · '+text(f,r)
    el.classList.toggle('picked',f===county)
    if(f===county)el.parentNode.append(el)
   }
   const leg=mode==='out'?['0','1','50','250','1k','5k+']:mode==='wind'?['0','10','20','30','40','55+ mph']:['0','5','10','20','40','60%+']
   local('#p861legend').innerHTML=leg.map((l,i)=>'<span><i style="background:'+ramp[i]+'"></i>'+l+'</span>').join('')+'<span><i style="background:#243447"></i>Unknown</span>'
   const value=f=>mode==='own'?a[f][0]:mode==='wind'?a[f][1]:observed(f,a[f])
   const rank=sizes().filter(f=>value(f)!=null).sort((f,g)=>value(g)-value(f))
   local('#p861tally').textContent=mode==='own'?rank.filter(f=>value(f)>=.2).length+' at 20% or more':rank.length+' with data'
   local('#p861hover').textContent=area(county)+' · '+text(county,a[county])
   local('#p861rank').innerHTML='<div class="ey">Highest '+(mode==='own'?'probabilities':mode==='wind'?'gusts':'reported counts')+'</div>'+rank.slice(0,5).map(f=>'<button data-pick861="'+f+'">'+esc(area(f))+' · '+text(f,a[f])+'</button>').join('')
   local('#p861details').innerHTML=detail(county,a[county])
 }
 function scorecard(){
   const s=summary,o=s.overall,m=context.monitor
   const row=(n,r)=>'<tr><td>'+esc(n)+'</td><td>'+fmt(r.n)+'</td><td>'+fmt(r.events)+'</td><td>'+num5(r.brier)+'</td><td>'+num5(r.baseline)+'</td><td class="'+(r.skill>0?'p861good':'p861warn')+'">'+pct(r.skill)+'</td><td>'+fmt(r.hits)+'</td><td>'+fmt(r.false)+'</td><td>'+fmt(r.misses)+'</td></tr>'
   const tbl=rows=>'<div class="scroll"><table><thead><tr>'+['Slice','Scored','Events','Brier','History','Skill','Hits','False alarms','Misses'].map(k=>'<th>'+k+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table></div>'
   return '<div class="ey">Independent time holdout · September–December 2024</div><h1>Forecast scorecard</h1><p>Lower Brier scores are better. Positive skill means improvement over county history. Each row counts county windows, including repeat observations of the same storm.</p>'+
    '<div class="stats">'+[['Scored',fmt(o.n)],['Excluded',fmt(s.unscored)],['Skill',pct(o.skill)],['Median hit lead',o.lead+' h'],['Alert threshold','20%']].map(([t,v])=>'<div class="box"><small>'+t+'</small><h3>'+v+'</h3></div>').join('')+'</div>'+
    '<div class="box"><h3>Test results</h3>'+tbl(row('Overall',o)+Object.entries(s.leads).map(([h,r])=>row('+'+h+' h',r)).join('')+Object.entries(s.states).map(([z,r])=>row(z,r)).join('')+row('Francine · Sep 10 cycle',s.cases['2024091000'])+row('Helene · Sep 26 cycle',s.cases['2024092600']))+
    '<p>On '+fmt(o.pairedN)+' paired windows, the model scored '+num5(o.paired)+' against '+num5(o.persistence)+' for unchanged outage status. The +6 h model underperformed persistence. Alert lead measures time to the first qualifying reading in the window, which can include ongoing outages.</p></div>'+
    '<div class="cols"><div class="box"><h3>Calibration · predicted and observed</h3><p>Teal shows mean forecast probability. Gold shows how often the threshold was reported.</p>'+o.bins.map(b=>'<div class="p861bar"><span>'+fmt(b[2])+' cases</span><div><i style="width:'+b[3]*100+'%"></i><i style="width:'+b[4]*100+'%"></i></div><span>'+pct(b[3])+' / '+pct(b[4])+'</span></div>').join('')+'</div>'+
    '<div class="box"><div class="tag">Production withheld</div><h3>'+esc(s.winner)+'</h3><p>Selection Brier · '+Object.entries(s.selection).map(([k,v])=>esc(k)+' '+num5(v)).join(' · ')+'.</p><p>The model overestimated risk in several bands. Texas and the 48-hour lead fell below their historical baselines. No automatic promotion or public alerts.</p><p>'+fmt(s.validCounties)+' areas had scored observations across '+s.testedCycles+' test cycles. A window needs 18 distinct quarter-hour readings. Missing observations can bias these results toward areas with ongoing outages.</p><a class="action" download href="foresight/pilot-ledger.csv.gz">Download test ledger ↓</a></div></div>'+
    '<div class="box"><h3>Prospective scorecard</h3><p>'+fmt(m.total)+' issued · '+fmt(m.overall.n)+' scored · '+fmt(m.unscored)+' insufficient coverage · '+fmt(m.total-m.overall.n-m.unscored)+' pending. Verification waits six hours after the window closes.</p>'+(m.overall.n?tbl(row('Overall',m.overall)+Object.entries(m.leads).filter(([k,v])=>v.n).map(([k,v])=>row('+'+k+' h',v)).join('')):'')+'</div>'
 }
 function method(){
   return '<div class="ey">Foresight Engine 2.0 · 8.6.1 pilot</div><h1>What this probability means</h1><div class="cols"><div class="box"><h3>One specific outcome</h3><p>Will at least 250 customers be reported without power at any reading in this six-hour window? Weather informs the estimate. The outage records cannot establish cause, duration or the number of new outages.</p><p>ORNL EAGLE-I provides historical outcomes. January 2024 supplies the frozen county reference. Model inputs use archived NOAA HRRR gust guidance and its regional mean within about 80 km. No observed weather from the target window enters the model.</p><p>These estimates are conditional on sufficient outcome coverage. The historical sample includes additional storm dates. A high estimate is a reason to review evidence, not a public warning.</p></div><div class="box"><h3>Time-separated evaluation</h3>'+
   ['Feb–Apr · fit both models','May–Jun · select by Brier score','Jul–Aug · logistic recalibration','Sep–Dec · untouched test'].map((v,i)=>'<p>'+v+' · '+fmt(summary.rows[i])+' windows</p>').join('')+
   '<p>Selected 2024 cycles use the 00 UTC run with a six-hour publication allowance. Storm cases include multiple windows. Exposure, river forecasts and current warnings are context only. County counts are not predictions of losses or blocked bridges.</p></div></div>'+
   '<div class="box"><h3>Sources and timing</h3><p>The Muse job archives source snapshots and scores issued forecasts against subsequent county reports. Shared upstream data can make apparent corroboration misleading. An expired issue stays labeled until a new one is published.</p><div class="controls">'+
   [['https://doi.org/10.6084/m9.figshare.24237376.v4','ORNL EAGLE-I'],['https://registry.opendata.aws/noaa-hrrr-pds/','NOAA HRRR'],['https://registry.opendata.aws/noaa-gfs-bdp-pds/','NOAA GFS'],['https://water.noaa.gov/','NWPS'],['https://www.weather.gov/','NWS warnings'],['https://www.census.gov/programs-surveys/popest.html','Census 2024']].map(([a,b])=>linkOut(a,b)).join('')+'</div></div>'
 }
 let timer
 function stop(){clearInterval(timer);timer=null;const b=local('#p861play');if(b)b.textContent='Play timeline'}
 function render(){
   stop()
   const host=$('#p861')
   if(!host)return
   host.innerHTML='<nav>'+[[6,'Adaptive forecast'],[7,'Error intelligence'],[8,'Model trials'],[4,'Chaos &amp; predictability'],[5,'Coverage &amp; tests'],[0,'Future timeline'],[1,'8.6.1 scorecard'],[2,'Method and sources'],[3,'Other forecasts ↗']].map(([i,v])=>'<button data-tab861="'+i+'" class="'+(tab===i?'on':'')+'">'+v+'</button>').join('')+'</nav><article>'+(tab>=4?'<div id="chaos862">Loading paired forecasts…</div>':[mapPanel,scorecard,method][tab]())+'</article>'
   host.onclick=e=>{
    const t=e.target.closest('button,[data-fips]')
    if(!t)return
    const d=t.dataset
    if(d.tab861!=null){stop();if(+d.tab861===3)return SIX.open(0);tab=+d.tab861;render();return}
    if(tab>=6)return
    if(t.id==='p861play'){
     if(timer)return stop()
     if(lead===72)lead=6
     mode='own';update();t.textContent='Pause'
     timer=setInterval(()=>{if(!host.isConnected||lead===72)return stop();lead=steps[steps.indexOf(lead)+1];update()},1450)
     return
    }
    stop()
    if(d.fips||d.pick861)county=d.fips||d.pick861
    if(d.plot)mode=d.plot
    if(d.h){if(lead>48&&+d.h<=48)mode='own';lead=+d.h}
    if(t.id==='p861locate'){const f=county;closePanel();National.load('counties').then(rows=>{const b=rows.find(x=>x[0]===f)[3];fly((b[1]+b[3])/2,(b[0]+b[2])/2,9,area(f))});return}
    update()
   }
   if(tab>=6){
     Adaptive863.render({host:local('#chaos862'),tab,geo,area,meta,keys,cases,views,choices,when,pct,fmt,county,region,lead:Math.min(48,lead),
       sync:(f,s,h)=>{county=f;region=s;lead=h;mode='own'},switchTab:i=>{tab=i;render()}})
     return
   }
   if(tab>=4){
     Chaos862.render({host:local('#chaos862'),tab,geo,area,meta,keys,data,context,cases,which,views,choices,when,pct,fmt,county,region,lead:Math.min(48,lead),
       sync:(f,s,h)=>{county=f;region=s;lead=h;mode='own'},change:k=>{which=k;open(4)}})
     return
   }
   if(tab)return
   local('#p861region').onchange=e=>{region=e.target.value;render()}
   local('#p861case').onchange=e=>{which=e.target.value;mode='own';open(0)}
   local('#p861county').onchange=e=>{county=e.target.value;update()}
   local('#p861range').oninput=e=>{stop();const h=steps[+e.target.value];if(lead>48&&h<=48)mode='own';lead=h;update()}
   local('#p861svg').onpointerover=e=>{const f=e.target.dataset.fips;if(f)local('#p861hover').textContent=area(f)+' · '+text(f,frame()[f])}
   update()
 }
 async function open(start=6){
   stop();const n=++serial;tab=start
   show('FORESIGHT   /   8.6.3   /   POWER OUTAGES','<div class="six" id="p861"><article>Loading county forecasts…</article></div>',true)
   const host=$('#p861')
   try{
    const [shapes,areas,score,snapshot,issue]=await Promise.all([geo||Promise.all(states.map(s=>National.load('county/'+s+'.bin'))).then(x=>x.flat().map(([f,g])=>[f,path(g)])),fetchP('pilot-areas'),fetchP('pilot-score'),fetchP('pilot-context'),fetchP(which==='latest'?'pilot-latest':'replay-'+which)])
    if(n!==serial||!host.isConnected)return
    geo=shapes;meta=areas;keys=Object.keys(areas).sort();summary=score;context=snapshot;data=issue
    if(keys.length!==413||Object.values(data.frames).some(r=>r.length!==keys.length))throw Error('County data mismatch')
    render()
   }catch(err){console.warn(err);if(host.isConnected){host.innerHTML='<article>County forecast data unavailable. <button id="p861retry">Retry latest</button> <button id="p861old">Other forecasts</button></article>';local('#p861retry').onclick=()=>{which='latest';open()};local('#p861old').onclick=()=>SIX.open(0)}}
 }
 return {open}
})()
