'use strict'
const SIX=(()=>{
 let d,geo,tab=0,kind='road',h=1,state='',domain='International military actions and tensions',cell='',days=0,view='scores',ledger=[],page=0,regionFilter='',serial=0
 const tabs=['Future Timeline','Emerging Events Radar','Global Risk Index','Scenario Explorer','Forecast Scorecard','Learning','Crime outlook']
 const H=[1,6,24,72],key=k=>k==='road'?'Road disruption':'Flooding'
 const pc=p=>p==null?'—':(100*p).toFixed(1)+'%',fix=v=>v==null?'—':v.toFixed(4)
 const delta=n=>n==null?'No prior reading':(n>0?'+':'')+n
 const time=t=>both(t,true),link=(u,v)=>/^https:\/\//.test(u)?`<a rel="noreferrer" target="_blank" href="${esc(u)}">${esc(v)} ↗</a>`:esc(v)
 const button=(act,label,on=false)=>`<button data-six="${act}" class="${on?'on':''}">${label}</button>`
 const opt=(v,n,selected)=>`<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(n)}</option>`
 const table=(head,rows)=>`<div class="scroll"><table><thead><tr>${head.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
 const stats=list=>`<div class="stats">${list.map(([k,v])=>`<div class="box"><small>${k}</small><strong>${v}</strong></div>`).join('')}</div>`
 const colors=['#215072','#167b95','#159d93','#cc923d','#d7544a'],color=(p,global=false)=>p==null?'#172d41':colors[(global?[20,40,60,80]:[.02,.05,.1,.25]).filter(v=>p>=v).length]
 const legend=(global=false)=>`<div class="line">${(global?['0–19','20–39','40–59','60–79','80–100','No data']:['<2%','2–5%','5–10%','10–25%','≥25%']).map((x,i)=>`<small><i class="key" style="background:${colors[i]||'#172d41'}"></i>${x}</small>`).join('')}</div>`
 const options=()=>`<div class="controls">${['road','flood'].map(k=>button('k-'+k,key(k),k===kind)).join('')}<span style="flex:1"></span>${H.map((x,i)=>button('h-'+i,'+'+x+'h',i===h)).join('')}</div>`
 const val=s=>d.forecasts[kind][s].values[h][0]
 function trend(arr){
   if(arr.length<2)return '<p>Awaiting another issue.</p>'
   const a=arr.map(x=>x[h+1]),lo=Math.min(...a),hi=Math.max(...a)
   const path=a.map((v,i)=>`${i?'L':'M'}${400*i/(a.length-1)} ${hi===lo?35:65-60*(v-lo)/(hi-lo)}`).join(' ')
   return `<svg viewBox="0 0 400 72" class="chart" preserveAspectRatio="none"><path d="${path} V72 H0Z" fill="#69f0d518"/><path d="${path}" stroke="#6bead4" stroke-width="2" fill="none"/></svg><div class="between"><small>${pc(a[0])} → ${pc(a.at(-1))}</small><small>${a.length} readings</small></div><details><summary>Issue history</summary>${table(['Issue','Estimate'],arr.slice().reverse().map(x=>[time(x[0]),pc(x[h+1])]))}</details>`
 }
 function signals(k,s){
   const f=d.forecasts[k][s],road=k==='road'
   const context=d.context[s].filter(([src,title])=>src==='NWS'?(road?/wind|snow|fog|ice|flood|winter|storm|freeze|blizzard/i:/flood|rain/i).test(title):src==='USGS'?title.includes('+'):true)
   const input=f.rain||(road&&(f.ice||f.wind)),sources=[...new Set(context.map(r=>r[0]))]
   return {context,sources,radar:!f.recent&&input&&context.length,independent:sources.some(x=>x!=='NWS')}
 }
 function detail(){
   const r=d.forecasts[kind][state],v=r.values[h],arr=[...(d.trend[state+kind]||[]),[d.t,...r.values.map(x=>x[0])]]
   const facts=[],against=[]
   for(const [n,label] of [[r.recent,'matching impact'],[r.rain,'rain ≥0.5 in'],...(kind==='road'?[[r.ice,'winter weather or fog'],[r.wind,'wind or tornado']]:[])]){
     ;(n?facts:against).push(n?`${n} ${label} product${n===1?'':'s'}`:'No '+label+' products')
   }
   if(r.surge||r.accel)facts.push((r.surge?'Unusual increase':'Accelerating volume')+' across all report types')
   if(v[0]<v[1])against.push('Estimate below the regional baseline')
   return `<div class="ey">${key(kind)} · +${H[h]}H</div><div class="between"><h1>${d.states[state]}</h1><b class="tag">${r.recent?'Further reports':'Possible new report'}</b></div>
   <div class="between"><div class="big" style="color:var(--mint)">${pc(v[0])}</div><div>Baseline <b>${pc(v[1])}</b><br><small>${delta(+(100*(v[0]-v[1])).toFixed(1))} percentage points</small></div></div>
   <p>At least one new NWS local storm product reporting ${kind==='road'?'a possible road impact in its remarks':'flooding, including coastal or flash flooding'} anywhere in ${d.states[state]}.</p>
   <small>${time(d.t)}<br>through ${time(d.t+3600*H[h])}</small>
   <div class="between rule"><small>Selected model · ${esc(d.learning[kind].leader)}</small>${button('tab-5','Compare models →')}</div>
   <div class="rule"><b>${d.archived?'Reconstructed trend':'Issued estimates'}</b>${trend(arr)}</div>
   <div class="rule"><b>Evidence in the previous six hours</b><p>${facts.join(' · ')||'No recent supporting products. Estimate reflects historical rates.'}</p>
   <b>Counterevidence & gaps</b><p>${against.join(' · ')||'No counter-signal in these report types.'} Missing reports can reflect delays.</p>
   <small>All products in successive 2h blocks &nbsp; ${r.counts.join(' → ')}</small></div>
   <div class="notice">Confidence · ${r.n<70||v[2]<20?'Very limited':'Limited'}<br>${v[2]} of ${num(r.matches)} similar historical windows had reports. Regional time block · ${v[3]} of ${r.n}. Overlapping windows reduce independent evidence.</div>
   <details><summary>Storm product sources (${d.products[state].length})</summary><div class="rows">${d.products[state].map(([t,id,url])=>`<p>${link(url,id)}<br>${time(t)}</p>`).join('')||'No NWS storm products in these six hours.'}</div></details>
   <details><summary>Related observations & advisories (${d.context[state].length})</summary><p>The weighted model can use state-level advisories and river signals. The other models use storm products alone. A river crest can fall outside the selected window.</p>
   <div class="rows">${d.context[state].map(([src,title,t,url])=>`<p>${link(url,src+' · '+title)}<br>${time(t)}</p>`).join('')||'No context available'}</div></details>`
 }
 let countyData=null,countyCode='47165',countyMode=false,countyState='TN',countyLoading=false,countyError=''
 const cPct=p=>p==null?'Withheld':p>0&&p<.001?'<0.1%':pc(p)
 const cColor=p=>p==null?'#263444':colors[[.001,.005,.02,.1].filter(x=>p>=x).length]
 const countySwitch=()=>'<div class="controls">'+button('level-state','States',!countyMode)+button('level-county','Counties',countyMode)+button('homecounty','Sumner County, TN')+'</div>'
 async function loadCounties(){
   if(countyLoading||!d?.countyFile)return
   countyLoading=true;countyError=''
   const issue=d.t
   try{
     const response=await fetch('foresight/'+d.countyFile,{cache:'no-cache'})
     if(!response.ok)throw Error()
     const bytes=new Uint8Array(await response.arrayBuffer())
     const local=JSON.parse(new TextDecoder().decode(bytes[0]===31?fflate.gunzipSync(bytes):bytes))
     if(local.t!==issue||local.archived!==d.archived||!local.areas)throw Error()
     if(d.t===issue)countyData=local
     if(!catalogs.counties)await prepareBounds('counties')
   }catch{countyError='County file missing or out of sync with this issue.'}
   finally{
     countyLoading=false
     if(countyMode&&$('#countyPanel67')&&[0,1,4].includes(tab)){
       if(d.t!==issue)return loadCounties()
       render()
     }
   }
 }
 function countyMap(list){
   if(!catalogs.counties)return '<p>Boundaries unavailable. Choose from the county list.</p>'
   const names=new Map(list.map(([id,r])=>[r.name,id]))
   const shapes=catalogs.counties.filter(a=>a[1]===countyState&&names.has(a[0]))
   if(!shapes.length)return ''
   const fx=Math.cos(shapes.reduce((sum,a)=>sum+a[3],0)/shapes.length*Math.PI/180)
   let x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity
   const coords=shapes.map(([name,,,,,rings])=>{
     const id=names.get(name)
     const lines=rings.map(arr=>{
       const pts=[]
       for(let i=0;i<arr.length;i+=2){
         let x=arr[i]/100000,y=-arr[i+1]/100000
         x=(countyState==='AK'&&x>0?x-360:x)*fx
         x1=Math.min(x1,x);y1=Math.min(y1,y);x2=Math.max(x2,x);y2=Math.max(y2,y)
         pts.push([x,y])
       }
       return pts
     })
     return {id,name,lines}
   })
   const scale=Math.min(796/(x2-x1||1),440/(y2-y1||1))
   const px=x=>Math.round((x-x1)*scale+12),py=y=>Math.round((y-y1)*scale+12)
   const markup=coords.sort((a,b)=>Number(a.id===countyCode)-Number(b.id===countyCode)).map(({id,name,lines})=>{
     const p=countyData.areas[id][kind]?.values[h][0]
     const path=lines.map(line=>'M'+line.map(([x,y])=>px(x)+','+py(y)).join(' ')+'Z').join('')
     return '<path data-six="county-'+id+'" fill-rule="evenodd" class="'+(id===countyCode?'chosen':'')+'" fill="'+cColor(p)+'" d="'+path+'"><title>'+esc(name+' · '+cPct(p))+'</title></path>'
   }).join('')
   return '<svg role="img" aria-label="County report probabilities" class="map countyMap67" viewBox="0 0 '+(px(x2)+12)+' '+Math.max(84,py(y2)+12)+'">'+markup+'</svg>'+
     '<div class="line">'+['&lt;0.1%','0.1–0.5%','0.5–2%','2–10%','≥10%','Withheld'].map((s,i)=>'<small><i class="key" style="background:'+(colors[i]||cColor(null))+'"></i>'+s+'</small>').join('')+'</div>'
 }
 function countyScore(id){
   const [n,pos,brier,base]=countyData.scores[kind][id]?.[h]||[0,0,0,0]
   return '<div class="rule"><b>'+(countyData.archived?'County replay · last week':'County verification · issued forecasts')+'</b>'+
     (n?stats([['Scored windows',num(n)],['Positive outcomes',num(pos)],['Brier error',(brier/n).toPrecision(3)],['Baseline error',(base/n).toPrecision(3)]]):'<p>No eligible completed windows yet.</p>')+
     '<small>'+(countyData.archived?'Fit frozen before the test week. One test per day in the same UTC time block. Revised historical reports can differ from what was known at the time.':'Outcomes require covered dates and a 48-hour reporting delay.')+' Lower error is better. Small or overlapping samples cannot establish skill.</small></div>'
 }
 function countyPanel(){
   const title=['Future Timeline','Emerging Events Radar','','','Forecast Scorecard'][tab]
   const head='<div id="countyPanel67" class="ey">United States · county estimates</div><h1>'+title+'</h1>'+countySwitch()
   if(!countyData||countyData.t!==d.t){
     return head+'<div class="box">'+(!d.countyFile?'This issue predates county modeling.':countyError?countyError+' '+button('retrycounty','Retry'):'Reading county data…')+'</div>'
   }
   const list=Object.entries(countyData.areas).filter(([,r])=>r.state===countyState).sort((a,b)=>a[1].name.localeCompare(b[1].name))
   if(!list.length)return head+'<p>No areas available for this state.</p>'
   if(!list.some(([id])=>id===countyCode))countyCode=list.find(([,r])=>r[kind])?.[0]||list[0][0]
   const area=countyData.areas[countyCode],r=area[kind],v=r?.values[h],road=kind==='road'
   const controls='<div class="controls"><select id="countyState67" aria-label="State or territory">'+Object.keys(d.states).sort((a,b)=>d.states[a].localeCompare(d.states[b])).map(s=>opt(s,d.states[s],countyState)).join('')+'</select>'+
     '<select id="county67" aria-label="County or equivalent">'+list.map(([s,e])=>opt(s,e.name,countyCode)).join('')+'</select>'+button('locatecounty','Show on map')+'</div>'
   const order=[...list].sort((a,b)=>(b[1][kind]?.values[h][0]??-1)-(a[1][kind]?.values[h][0]??-1))
   const focus=tab===1?order.filter(([,a])=>{const x=a[kind];return x&&!x.recent&&(x.rain||(road&&(x.ice||x.wind)))&&(x.accel||x.surge||x.rain+(road?x.ice+x.wind:0)>=2)}):order
   const radar=tab===1?'<p>Weather signals and rising or repeated activity, without a matching impact product in the past six hours. One source family.</p>':''
   const left='<div class="box"><div class="between"><b>'+esc(d.states[countyState])+'</b><small>'+list.filter(([,e])=>e[kind]).length+' of '+list.length+' areas modeled</small></div>'+
     countyMap(list)+'<div class="rule between"><b>'+(tab===1?'Emerging signals · '+focus.length:'Counties by report probability')+'</b><small>Next '+H[h]+' hours</small></div>'+radar+
     '<div class="rack">'+focus.map(([id,a])=>'<button class="'+(id===countyCode?'pick':'')+'" data-six="county-'+id+'">'+esc(a.name)+'<span><i class="key" style="background:'+cColor(a[kind]?.values[h][0])+'"></i>'+esc(cPct(a[kind]?.values[h][0]))+'</span></button>').join('')+
     (focus.length?'':'<small>No counties meet this screen.</small>')+'</div></div>'
   let report='<div class="ey">'+key(kind)+' · +'+H[h]+'H</div><h1>'+esc(area.name)+', '+area.state+'</h1><small>FIPS '+countyCode+' · '+area.history+' local storm products in 30 days</small>'
   if(tab===4)report+=countyScore(countyCode)
   if(!r)report+='<div class="notice">Estimate withheld. A county needs at least one named local storm product in 30 days and 14 complete historical windows. Missing reports cannot establish low risk.</div>'
   else{
     report+='<div class="between"><div class="big">'+esc(cPct(v[0]))+'</div><div>Local baseline<br><b>'+esc(cPct(v[1]))+'</b></div></div>'+
     '<p>Chance of a new NWS storm product naming this county and reporting '+(road?'a possible road disruption in the remarks.':'flooding, including flash or coastal flooding.')+'</p>'+
     '<small>'+time(d.t)+'<br>through '+time(d.t+3600*H[h])+'</small>'+
     '<div class="notice">'+(area.history<10||v[2]<3?'Very limited local evidence':'Limited local evidence')+' · '+v[2]+' of '+r.n+' county windows had a matching product. '+num(v[3])+' of '+num(r.matches)+' comparable windows across counties had one.</div>'+
     '<div class="rule"><b>Local evidence · previous six hours</b><p>'+r.recent+' matching impact products · '+r.rain+' rain products ≥0.5 in'+(road?' · '+r.wind+' wind · '+r.ice+' winter or fog':'')+'</p>'+
     '<small>All products in successive 2h blocks · '+r.counts.join(' → ')+'</small></div>'+
     area.products.map(([t,p,url])=>'<p>'+link(url,p)+'<br>'+time(t)+'</p>').join('')
     if(!d.archived){
       const arr=countyData.prior.filter(([,batch])=>batch[countyCode]).map(([t,batch])=>[t,...batch[countyCode][kind].map(x=>x[0])])
       report+='<div class="rule"><b>Recent issues</b>'+trend([...arr,[d.t,...r.values.map(x=>x[0])]])+'</div>'
     }
   }
   if(tab!==4)report+=countyScore(countyCode)
   report+='<div class="rule">Statewide comparison · '+esc(d.states[countyState])+' · '+esc(cPct(val(countyState)))+'<p>This is the chance of a report anywhere in the state. County estimates use local history and pooled county rates.</p></div>'
   return head+controls+options()+'<div class="grid">'+left+'<div class="box" id="inspect6">'+report+'</div></div>'+
     '<details><summary>Coverage and method · '+num(countyData.eligible)+' of '+num(Object.keys(countyData.areas).length)+' areas modeled</summary><p>Source state and county names must identify one Census area. '+num(countyData.matched)+' report rows matched and '+num(countyData.unmatched)+' were excluded. Duplicate products count once per county and signal. Rates are smoothed toward the mean for counties in the state, then combined with similar six-hour signal patterns nationwide. Named reports are uneven and can arrive late. Estimates describe reporting activity, not street conditions or individual incidents.</p></details>'
 }

 function timeline(){
   if(countyMode)return countyPanel()
   let order=Object.keys(d.states).sort((a,b)=>val(b)-val(a))
   if(!state)state=order[0]
   const map=Object.entries(geo.states).sort(([a],[b])=>Number(a===state)-Number(b===state)).map(([s,[x,y,path]])=>`<path data-zone="${s}" class="${s===state?'chosen':''}" fill="${color(val(s))}" d="${path}"><title>${d.states[s]} · ${pc(val(s))}</title></path>`).join('')
   return `<div class="between"><div><div class="ey">United States · experimental estimates</div><h1>Future Timeline</h1>${countySwitch()}</div><select id="state6" aria-label="Region">${order.slice().sort((a,b)=>d.states[a].localeCompare(d.states[b])).map(s=>opt(s,d.states[s],state)).join('')}</select></div>
   ${options()}<div class="grid"><div><div class="box"><div class="between"><b>Chance of a new report</b><small>Next ${H[h]} hours · state level</small></div>
   <svg class="map" viewBox="0 0 820 460" role="img" aria-label="US state probability heatmap">${map}${Object.entries(geo.states).map(([s,[x,y]])=>['DC','RI','DE','NJ','VT','CT','MA','MD','NH'].includes(s)?'':`<text x="${x}" y="${y+4}">${s}</text>`).join('')}</svg>${legend()}
   <div class="rule between"><b>Forecasts by probability</b><small>${order.length} regions</small></div><div class="rack">${order.map(s=>`<button class="${s===state?'pick':''}" data-zone="${s}">${d.states[s]}<span><i class="key" style="background:${color(val(s))}"></i> ${pc(val(s))}</span></button>`).join('')}</div></div></div>
   <div class="box" id="inspect6">${detail()}</div></div>`
 }
 function radar(){
   if(countyMode)return countyPanel()
   let hits=[]
   for(const k of ['road','flood'])for(const s of Object.keys(d.states)){
     const v=signals(k,s),r=d.forecasts[k][s]
     if(v.radar)hits.push({s,k,v,r})
   }
   hits.sort((a,b)=>Number(b.v.independent)-Number(a.v.independent)||b.r.level-a.r.level)
   return `<div class="ey">Signal convergence · last six hours</div><h1>Emerging Events Radar</h1>${countySwitch()}<p>Weather products overlap with relevant active advisories or river signals in the same state, with no matching impact product in the prior six hours. An event may already exist. Shared NWS sources are marked.</p>
   <div class="grid"><div class="box"><h3>${hits.length} situations to review</h3>${hits.map(({s,k,v,r})=>`<button class="card" data-six="watch-${k}-${s}"><span class="tag">${v.independent?'Multiple source families':'Related sources · NWS'}</span><b>${d.states[s]} · ${key(k)} ↗</b><small>${r.rain} rain · ${r.ice} winter / fog · ${r.wind} wind · ${esc(v.sources.join(', '))} · ${r.accel?'accelerating':'2h counts '+r.counts.join(' → ')}</small><br>${esc(v.context[0][1])}</button>`).join('')||'<p>No unreported combinations met the criteria.</p>'}</div><div class="box"><h3>How to read this screen</h3><p>Each card needs at least one relevant precursor product and a separate advisory, rising gauge, or projected flood crest. The match is regional. It does not prove that the hazards intersect or that the sources are statistically independent.</p><p>Select a situation to inspect the estimate and source list. Confirmed observations stay in History.</p>${button('tab-2','Explore global indicators →')}</div></div>`
 }
 const cellName=c=>{const [i,j]=c.split('.').map(Number),a=i*20-90,b=j*20-180;return `${a}° to ${a+20}° lat · ${b}° to ${b+20}° lon`}
 function globalRisk(){
   const w=d.world,keys=Object.keys(w.domains),[channels,windows]=w.domains[domain]
   const risk=c=>w.cells[c]?.risk[domain],value=c=>days?risk(c)?.future[days-1]:risk(c)?.value
   const order=Object.keys(w.cells).filter(c=>risk(c)).sort((a,b)=>value(b)-value(a))
   if(!risk(cell))cell=order[0]||''
   const current=risk(cell),items=w.cells[cell]?.signals
   const world=order.map(c=>{let [i,j]=c.split('.').map(Number);return `<rect data-zone="${c}" x="${j*40}" y="${(8-i)*40}" width="40" height="40" fill="${color(value(c),true)}" opacity=".8" class="${c===cell?'chosen':''}"><title>${cellName(c)} · ${value(c)}</title></rect>`}).join('')
   return `<div class="ey">20° regional cells · pressure scale 0–100</div><h1>Global Risk Index</h1><p>Screening indicators reflect available source activity and reporting density. Values are not event probabilities. Uncolored regions lack usable readings.</p>
   <div class="controls"><select id="domain6" aria-label="Domain">${keys.map(k=>opt(k,k,domain)).join('')}</select>${['Latest',...windows.map(x=>'+'+x+' days')].map((n,i)=>button('days-'+i,n,i===days)).join('')}<small>${order.length} cells</small></div>
   <div class="grid"><div class="box"><svg class="map" viewBox="0 0 720 360" aria-label="Regional pressure" style="background:#071422"><path fill="#223c50" d="${geo.world}"/>${world}<path fill="none" stroke="#a6d8e8" stroke-opacity=".48" stroke-width=".5" pointer-events="none" d="${geo.world}"/></svg>${legend(true)}
   <div class="rack">${order.map(c=>`<button class="${cell===c?'pick':''}" data-zone="${c}">${cellName(c)}<span>${value(c)} / 100</span></button>`).join('')}</div></div>
   <div class="box" id="inspect6">${!current?'<h3>Insufficient regional data</h3>'+(domain==='Health'?'<p>Broad advisories stay in Health bulletins. This index needs verified local data.</p>':''):`<div class="ey">${domain} · ${days?'scenario projection':'observed signals'}</div><h3>${cellName(cell)}</h3><div class="big">${value(cell)} <small>/ 100</small></div>
   <p>${current.channels.length} of ${channels.length} channels · ${current.change===null?'No comparable prior snapshot':delta(current.change)+' since '+time(w.previous)}</p>
   <div class="notice">${current.change==null?'Persistence only. Without comparable readings, projections hold the current value.':'Projection uses a capped, fading change from the previous reading.'} ${domain==='International military actions and tensions'?'Only reports classified as international military actions or tensions contribute. A spike in coverage can reflect reporting alone.':domain==='Health'?'Bulletin activity alone cannot measure infections.':''}</div>
   ${channels.map(k=>{const v=items[k];return `<div class="rule"><b>${esc(k.replace(/[A-Z]/g,x=>' '+x.toLowerCase()))}</b> · ${v?Math.round(100*v[0])+'/100':'Unavailable'}${v?`<div class="meter"><i style="width:${100*v[0]}%"></i></div><small>${esc(v[3])} · ${esc(String(v[1]).replace(/^AGE economy$/,'Omniscope economy'))}<br>${time(v[2])}</small>`:''}</div>`}).join('')}
   <div class="rule"><b>Chance of an index increase of 10+ points</b>
   ${current.probabilities.map((a,i)=>`<p>+${windows[i]} days · ${a.p==null?'Withheld':pc(a.p)} · ${a.samples} comparable periods</p>`).join('')}
   <small>Requires 20 non-overlapping periods with the same inputs, similar starting pressure and at least three examples of each outcome. This measures changes in source indicators only.</small></div>
   <div class="controls">${button('scenario','Explore a cascade →')}</div>`}</div></div>
   <details><summary>How military reports were separated</summary><p>Only documented event locations can contribute to regional military news pressure. GDELT and UCDP source records before freshness checks on individual events and URL deduplication. Only the first category can contribute to this index.</p>${table(['Category','Source rows'],Object.entries({international_military:'International military actions and tensions',crime:'Crime',protest:'Protests and civil unrest',needs_review:'Needs review'}).map(([k,n])=>[n,num(w.routing?.[k]||0)]))}<p>Crime and ambiguous reports have their own map filters. The index does not forecast individual attacks.</p></details>
   <details><summary>Source freshness and coverage</summary>${Object.entries(w.health).map(([k,t])=>`<p>${esc(k)} · ${t?time(t):'Missing'} ${k==='last UCDP event'&&d.t-t>604800?'· excluded as stale':''}</p>`).join('')}</details>
   <details><summary>Seismic hazard & aftershock outlooks</summary><p>Only supplied agency hazard assessments and time-bounded aftershock probabilities appear here. Exact earthquake dates are never inferred.</p>${w.seismic.map(([c,k,v,source,start,end,note])=>`<p>${cellName(c)} · ${esc(k)} · ${k==='aftershockProbability'?pc(v):v} · ${esc(source)} · ${esc(note)} · ${time(start)} – ${time(end)}</p>`).join('')||'No current agency outlook supplied.'}</details>`
 }

 const cascades=[
   [['Drought','drought'],['Crop loss','cropLoss'],['Food prices','foodPrices'],['Economic stress','Economy'],['Humanitarian stress','Humanitarian']],
   [['Storm','Storm'],['Flood','Flood'],['Grid interruption','Grid'],['Port delays','Supply'],['Economic stress','Economy']],
   [['Regional tension','International military actions and tensions'],['Shipping delays','shippingDelays'],['Commodity costs','commodities'],['Displacement','displacement'],['Health pressure','Health']]]
 let chain=0,shock=65,transfer=55,band=20
 function measure(k){const c=d.world.cells[cell];return c?.risk[k]?.value??(c?.signals[k]?Math.round(c.signals[k][0]*100):null)}
 function simulations(){
   const stages=cascades[chain]
   return `<div class="stats">${['Best case','Central case','Worst case'].map((label,i)=>{
     let p=0,coef=Math.min(1,Math.max(0,(transfer+(i-1)*band)/100))
     return `<div class="box"><div class="ey">${label}</div><p>${pc(coef)} transmission</p>${stages.map(([name,k],j)=>{
       let base=measure(k)
       p=j?Math.round(p*coef+(base??20)*(1-coef)):Math.min(100,Math.max(0,shock+(i-1)*band))
       return `<div class="rule"><div class="between"><b>${name}</b><b>${p}</b></div><div class="meter"><i style="width:${p}%"></i></div><small>${j?(base==null?'Assumed background 20':'Source index '+base):'Starting assumption'}</small></div>`
     }).join('')}</div>`
   }).join('')}</div>`
 }
 function scenario(){
   const ordered=Object.keys(d.world.cells).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))
   if(!cell)cell=ordered.find(c=>d.world.cells[c].signals.drought)||ordered[0]||''
   return `<div class="ey">What if · hypothetical pressure points</div><h1>Scenario Explorer</h1>
   <p>Adjust a starting shock and follow it through five connected stages. The central case is an assumption, not an empirically established most-likely outcome. Scenarios never enter the forecast ledger.</p>
   <div class="controls"><select id="chain6" aria-label="Cascade">${['Drought → food security','Storm → infrastructure','Tension → displacement'].map((n,i)=>opt(i,n,chain)).join('')}</select><select id="cell6" aria-label="Regional context">${ordered.map(c=>opt(c,cellName(c),cell)).join('')}</select>${button('seed','Use initial indicator')}</div>
   <div class="stats">${[['Initial pressure',shock],['Transmission %',transfer],['Uncertainty ±',band]].map(([label,v],i)=>`<label class="box">${label} · <b id="level6${i}">${v}</b><input type="range" aria-label="${label}" data-slider="${i}" value="${v}" min="0" max="${i===2?50:100}"></label>`).join('')}</div><div id="sim6">${simulations()}</div>
   <div class="notice">Each stage blends the preceding pressure with a regional indicator or an assumed background of 20. Best and worst cases subtract or add the selected uncertainty to the initial pressure and transmission, bounded at 0–100. These are sensitivity tests without fitted causal effects or likelihoods.</div>`
 }
 const policies=['Reference','Recalibrated','Weighted']
 function learning(){
   const job=d.learning[kind],m=job.models[h],r=job.stats[h],name=job.leader
   if(!state)state='TN'
   const ranked=Object.entries(m.weights).filter(([k])=>!k.startsWith('region ')).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]))
   const weights=rows=>rows.length?table(['Factor','Training cases','Log-odds weight'],rows.map(([k,v])=>[esc(k),num(m.support[k]),delta(+v.toFixed(3))])):'<p>Weights will appear after training.</p>'
   const predictions=d.forecasts[kind][state].candidates[h]
   const desc=['The original regional and recent-signal model.','Corrects recurring probability errors by forecast band.','Learns regional effects, source weights and signal combinations.']
   return `<div class="between"><div><div class="ey">Adaptive Intelligence · weather report models</div><h1>Learning monitor</h1></div><select id="learnState" aria-label="Region">${Object.keys(d.states).sort().map(k=>opt(k,d.states[k],state)).join('')}</select></div>
   ${options()}<div class="grid"><div class="box"><div class="between"><div class="ey">${key(kind)} · ${H[h]}h · ${d.states[state]}</div><span class="tag">${d.archived?'Archive preview':m.ready?'Evaluating':'Collecting data'}</span></div>
   <p>${d.archived?'This release starts with no live learning history. The historical replay is kept separate.':'Last training check · '+time(job.fitted)}</p>
   ${policies.map((p,i)=>`<div class="rule"><div class="between"><span><b>${p}</b> ${p===name?'<span class="ey"> · selected</span>':'<small> · comparison</small>'}</span><strong>${i&&!m.ready?'—':pc(predictions[i])}</strong></div>
   <div class="meter"><i style="width:${i&&!m.ready?0:predictions[i]*100}%"></i></div><small>${desc[i]}</small></div>`).join('')}
   <div class="notice">${esc(job.reason)}. The selected model applies across all four horizons for this report type.</div>
   ${button('tab-4','Open scorecard →')}</div>
   <div class="box"><h3>Forward testing</h3><p>Only predictions recorded before outcomes count. Training uses at most 120 days and samples one issue per horizon length.</p>
   ${stats([['Training cases',num(m.n)],['Positive outcomes',num(m.hits)],['Compared windows',num(r.n)],['Weekly blocks',num(r.weeks)]])}
   <div class="rule"><b>${m.ready?'Training threshold met':'Waiting for enough examples'}</b><p>At least 300 scored cases over seven or more issue dates, with at least 20 cases of each outcome.</p></div>
   <div class="rule"><b>${r.drift?'Possible change in model performance':r.priorError==null?'Drift check pending':'No drift threshold crossed'}</b><p>${r.priorError==null?'Requires 12 scored issue times.':esc(job.evaluated)+' Brier error · '+fix(r.priorError)+' earlier → '+fix(r.recentError)+' in the last four issue times.'}</p></div></div></div>
   <div class="cols"><div class="box"><h3>Model comparison</h3><p>Lower Brier error is better. Each row uses the same scored cases. Weekly wins are measured against ${esc(job.evaluated)}.</p>
   ${table(['Policy','Brier','Weekly wins'],policies.map((p,i)=>[p,fix(r.scores[i]),!r.n||p===job.evaluated?'—':r.wins[i]+' / '+r.weeks]))}
   <details><summary>Requirements for automatic switching</summary><p>Each horizon needs eight or more issue times across at least three weekly blocks, with 20 positive and 20 negative results. A challenger needs more than 2% lower mean Brier error, no horizon more than 2% worse, and a majority of weekly wins on at least three horizons. Switches have a 14-day hold.</p></details>
   <details><summary>Change history</summary>${job.changes.map(([t,a,b,why])=>`<p>${time(t)} · ${esc(a)} → ${esc(b)}<br>${esc(why)}</p>`).join('')||'<p>No changes recorded.</p>'}</details></div>
   <div class="box"><h3>Learned signals</h3><p>Positive weights raise estimated odds, negative weights lower them. A pair indicates an association in this sample. It does not establish causation.</p>
   ${weights(ranked)}<details><summary>Regional effects</summary>${weights(Object.entries(m.weights).filter(([k])=>k.startsWith('region ')))}</details>
   <details><summary>Calibration adjustments</summary>${table(['Probability band','Log-odds change'],Object.entries(m.cal).map(([i,v])=>[i*10+'–'+(Number(i)+1)*10+'%',delta(+v.toFixed(3))]))}</details></div></div>`
 }


 function scores(){
   if(countyMode)return countyPanel()
   const m=d[view][kind][h],live=view==='audit',w=d.world
   return `<div class="ey">Verification · model ${d.version}</div><h1>Forecast Scorecard</h1>${countySwitch()}
   <div class="controls">${button('scores','Historical replay',!live)}${button('audit','Issued forecasts',live)}${button('export','Export matching rows')}</div>
   ${options()}${stats([['Scored windows',num(m.n)],['Positive outcomes',num(m.hits)],['Brier score',fix(m.brier)],['Baseline Brier',fix(m.baseline)],['Skill vs baseline',pc(m.skill)]])}
   <div class="notice">${live?`${num(d.pending)} weather forecasts pending across all horizons. A result requires closed date coverage and a 48-hour reporting delay.${d.archived?' Archived preview. No forward issues yet.':''}`:'Reference model only · rolling 12-day replay using NWS product timestamps and revised records. Windows overlap. The archive cannot reconstruct arrival delays. This is exploratory evidence only.'}</div>
   <p>Lower Brier scores mean smaller squared probability errors. Positive skill means improvement over the smoothed regional six-hour time-of-day baseline.</p>
   ${m.bins.filter(([i,n,p,y])=>n>=30&&Math.abs(p-y)>=.1).map(([i,n,p,y])=>`<div class="notice">Calibration gap in the ${i*10}–${(i+1)*10}% band · Forecasts averaged ${pc(p)}. Reports appeared in ${pc(y)} of ${num(n)} windows.</div>`).join('')}
   <div class="cols"><div class="box"><h3>Calibration</h3>${m.n?table(['Band','Cases','Mean forecast','Observed'],m.bins.map(([i,n,p,y])=>[i*10+'–'+(i+1)*10+'%',num(n),pc(p),pc(y)])):'Awaiting completed windows.'}</div>
   <div class="box"><h3>Across horizons</h3>${table(['Window','Scored','Model','Baseline','Skill'],d[view][kind].map((r,i)=>[H[i]+'h',num(r.n),fix(r.brier),fix(r.baseline),pc(r.skill)]))}</div></div>
   <div class="rule between"><h3>${live?'Issue ledger':'Reconstructed outcomes'}</h3><div class="line"><select id="filter6" aria-label="Filter records">${opt('','All regions',regionFilter)}${Object.entries(d.states).map(([s,n])=>opt(s,n,regionFilter)).join('')}</select>${live?`<select id="batch6" aria-label="Issue day">${d.ledger.map((n,i)=>opt(i,n.slice(7,17),batch)).join('')}</select>`:''}</div></div>
   <div id="ledger6">Reading records…</div>
   <details><summary>Regional projections · index error</summary><p>Mean absolute error in index points against unchanged pressure. Only unchanged channel sets observed within an hour after maturity qualify. The separate probability test evaluates index increases of at least 10 points.</p>${d.archived?'No prospective issues in this preview.':table(['Domain','Window','Scored','Issued','Error','Persistence'],w.scores.map(([k,h,n,p,b,total])=>[k,h+'d',n,total,fix(p),fix(b)]))}<h3>Regional increase probabilities</h3>${w.verification.length?table(['Domain','Window','Scored','Mean','Observed','Brier'],w.verification.map(([k,h,n,p,y,b])=>[k,h+'d',n,pc(p),pc(y),fix(b)])):'No qualified probability forecasts have matured.'}</details>`
 }
 let batch=0
 async function loadLedger(){
   const token=++serial,live=view==='audit',file=live?d.ledger[batch]:kind+'-replay.gz'
   ledger=[];page=0
   try{
     if(file){
       const r=await fetch('foresight/'+file,{cache:'no-cache'})
       if(!r.ok)throw Error()
       const json=JSON.parse(new TextDecoder().decode(fflate.gunzipSync(new Uint8Array(await r.arrayBuffer()))))
       if(serial!==token||!$('#ledger6'))return
       ledger=(live?json.filter(a=>a[2]===kind).map(([t,s,k,h,p,b,y,checked])=>[t,s,h,p,b,y,checked]):json.rows.slice().reverse()).filter(a=>a[2]===H[h]&&(!regionFilter||regionFilter===a[1]))
     }
     showRows()
   }catch{if($('#ledger6'))set('#ledger6','Could not verify the selected issue file. Check the deployment.')}
 }
 function showRows(){
   if(!ledger.length){set('#ledger6','No records for this selection.');return}
   set('#ledger6',table(['Window start','Region','Model','Baseline','Reported'],ledger.slice(page*30,page*30+30).map(([t,s,h,p,b,y])=>[time(t),s,pc(p),pc(b),y==null?'Pending':y?'Yes':'No']))+`<div class="controls">${button('prev','Previous')}<small>${page+1} / ${Math.ceil(ledger.length/30)} · ${num(ledger.length)} records</small>${button('next','Next')}</div>`)
 }
 let crimeData,agency='',offense=''
 let countyCrime=false,nationwide=true,usRegion='TN',usKind=1,usYear='2025'
 function stateOutlook(){
   const states=crimeData.states,all=Object.keys(states).sort((a,b)=>states[a].name.localeCompare(states[b].name))
   const r=states[usRegion],row=r.annual[usYear],kind=usKind===1?'Violent crime':'Property crime'
   const m=r.models[usKind-1],cuts=usKind===1?[200,300,400,500]:[1000,1500,2000,2500]
   function rate(k,y=usYear){const a=states[k].annual[y];return a?100000*a[usKind]/a[0]:null}
   const formatter=(v)=>v==null?'Missing':v.toFixed(1)
   const fill=k=>rate(k)==null?'#233140':colors[cuts.filter(v=>v<=rate(k)).length]
   const paths=all.map(k=>{
     const [x,y,path]=geo.states[k]
     return `<path data-zone="${k}" fill="${fill(k)}" class="${usRegion===k?'chosen':''}" d="${path}"><title>${states[k].name} · ${formatter(rate(k))}</title></path>`+(['DC','DE','RI','MA','CT','VT','NJ','NH','MD'].includes(k)?'':`<text x="${x}" y="${y+4}">${k}</text>`)
   }).join('')
   const years=Array.from({length:16},(_,i)=>String(2025-i))
   return `<div class="ey">United States · FBI estimates · 50 states and D.C.</div>
   <h1>Crime across the U.S.</h1><p>Compare annual estimates per 100,000 residents. Click a state for totals and reporting coverage. Separate forecast cards use historical counts.</p>
   <div class="controls">${button('violent','Violent crime',usKind===1)}${button('property','Property crime',usKind===2)}
   <select id="usYear66" aria-label="Year">${years.map(y=>opt(y,y,usYear)).join('')}</select>
   <select id="usRegion66" aria-label="State or district">${all.map(k=>opt(k,states[k].name,usRegion)).join('')}</select>
   <a download href="foresight/state-crime.csv">Export U.S. data ↓</a></div>
   <div class="grid"><div><div class="box"><div class="between"><b>${kind} · ${usYear}</b><small>Estimated offenses per 100,000</small></div>
   <svg viewBox="0 0 820 460" class="map" aria-label="Historical crime rates">${paths}</svg>
   <div class="line">${['Below '+cuts[0],...cuts.slice(1).map((v,i)=>cuts[i]+' to <'+v),cuts[3]+' +','Missing'].map((t,i)=>`<small><i class="key" style="background:${colors[i]||'#233140'}"></i>${esc(t)}</small>`).join('')}</div>
   <p>FBI estimates include adjustments for missing agencies. Rates can change as coverage, crime definitions and reporting practices change. Florida and North Dakota have limited 2025 data.</p></div>
   <details><summary>Compare all 51 jurisdictions · ${usYear}</summary>${table(['State','Offenses','Per 100k','Reporting'],all.map(k=>{let a=states[k].annual[usYear];return [button('usstate-'+k,states[k].name,k===usRegion),a?num(a[usKind]):'—',formatter(rate(k)),a?a[3]+'%':'—']}))}</details>
   </div><div id="inspect6"><div class="box"><div class="ey">Historical estimate · ${usYear}</div><h3>${r.name} · ${kind}</h3>
   ${row?`<div class="big">${num(row[usKind])}</div><p>${formatter(rate(usRegion))} per 100,000 · ${row[3]}% of agencies reporting</p>
   ${row[4]?'<div class="notice">Source flags limited coverage or reporting differences. Read the state notes before comparing years.</div>':''}`:'<p>Missing year. No zero imputed.</p>'}
   ${link('https://www.crimetally.com/state-crime-rates/'+usRegion.toLowerCase(),'FBI estimates via CrimeTally')}
   <details><summary>Seven offense categories · 2025</summary>${table(['Offense','Estimated'],Object.entries(r.detail).map(([n,v])=>[esc(n),num(v)]))}</details>
   <details><summary>Annual history · 2010 – 2025</summary>${table(['Year','Offenses','Per 100k','Reporting'],years.map(y=>{const a=r.annual[y];return [y+(a?.[4]?'*':''),a?num(a[usKind]):'—',formatter(rate(usRegion,y)),a?a[3]+'%':'—']}))}<small>* Source comparability note</small></details></div>
   <div class="box"><div class="tag">December 2026 study · forecast for ${crimeData.target}</div><h3>${r.name} · ${kind}</h3>
   ${m?`<strong>${num(m.point)} offenses</strong>${m.mae>=m.ref?'<div class="notice">The baseline performed as well or better in historical tests.</div>':''}<p>Historical error range · ${num(m.lo)} – ${num(m.hi)}<br>Last observation baseline · ${num(m.baseline)}</p>
   <p>Mean absolute error across ${m.n} historical tests · ${num(Math.round(m.mae))} versus ${num(Math.round(m.ref))} for the baseline. Lower is better.</p>
   <details><summary>Inspect backtest</summary>${table(['Year','Forecast','Baseline','FBI estimate'],[...m.tests].reverse())}</details>
   <small>Through 2025 · ${m.weight}% three-year average, ${100-m.weight}% last year. Range uses the 80th percentile of past absolute misses. Coverage is uncertain.</small>`:'<p>Withheld due to data gaps, limited coverage or stale history.</p>'}</div></div></div>`
 }
 function crimeOutlook(){
   if(!crimeData?.cards?.length)return '<h3>Crime data unavailable</h3><p>Check the crime export or run the forecast cycle.</p>'
   const toggle='<div class="controls" style="margin:0 0 18px">'+button('national','U.S. states',nationwide)+button('agencies','Police agencies',!nationwide&&!countyCrime)+button('countycrime','Counties',countyCrime)+'</div>'
   if(nationwide&&geo&&crimeData.states)return toggle+stateOutlook()
   const rows=crimeData.cards.filter(r=>!!r.fips===countyCrime)
   if(!rows.length)return toggle+'<h1>County crime outlook</h1><div class="notice">No verified county series in this issue. City police reports and statewide totals cannot establish county counts.</div><p>The county model uses monthly, non-overlapping county offense totals. It requires 48 consecutive months and withholds stale estimates. See FORESIGHT.md for the optional county import.</p>'
   const areas=[...new Set(rows.map(r=>r.area))]
   if(!areas.includes(agency))agency=areas[0]
   const group=rows.filter(r=>r.area===agency)
   const r=group.find(r=>r.category===offense)||group[0],m=r.model
   offense=r.category
   const history=r.series,annual=r.frequency===1,peak=Math.max(1,...history.map(x=>x[1]),m?.hi||0)
   const chart=history.slice(annual?-15:-36)
   const step=600/(chart.length+1),y=x=>147-130*x/peak
   const plot='<svg role="img" aria-label="Reported counts in blue and estimate with historical error range in gold" viewBox="0 0 600 164" style="width:100%">'+
     chart.map(([date,v],i)=>`<rect x="${i*step+1}" y="${y(v)}" width="${step*.72}" height="${147-y(v)}" rx="2" fill="#469aba"><title>${date} · ${v}</title></rect>`).join('')+
     (m?`<g transform="translate(${600-step*.6} 0)"><path d="M0 ${y(m.lo)}V${y(m.hi)}" stroke="#f6c579" stroke-width="3"/><circle cy="${y(m.point)}" r="6" fill="#ffcf85"><title>${r.target} · ${m.point}</title></circle></g>`:'')+'</svg>'
   const baseline=annual?'Last observed year':'Same month a year earlier'
   const stale=Date.now()-Date.parse(crimeData.asOf+'T00:00:00Z')>259200000
   return toggle+`<div class="between"><div class="ey">Reported offenses · ${countyCrime?'county totals':'agency totals'}</div><span class="tag">${crimeData.preview?'Bundled study':stale?'Older export':'Export'} · ${esc(crimeData.asOf)}</span></div>
   <h1>Crime outlook</h1><p>Reporting habits, enforcement and changes in coverage can move these counts. Use for broad planning only. No estimates for individuals, streets or neighborhoods.</p>
   ${crimeData.warnings.map(x=>'<div class="notice">'+esc(x)+'</div>').join('')}
   <div class="controls"><select id="agency66" aria-label="Reporting area and frequency">${areas.map(a=>opt(a,a,agency)).join('')}</select><select id="offense66" aria-label="Reported offense">${group.map(a=>opt(a.category,a.category,offense)).join('')}</select></div>
   <div class="grid"><div><div class="box"><div class="ey">${esc(r.status)} · through ${r.through}</div>
   <h3>${esc(offense)} · ${m?r.target:'Forecast withheld'}</h3>
   ${m?`<div class="big">${num(m.point)} <small>reported offenses</small></div>
   <p>Historical error range &nbsp; ${num(m.lo)} – ${num(m.hi)} &nbsp; · &nbsp; Baseline ${num(m.baseline)}</p>`:'<p>History is too short, incomplete or out of date.</p>'}
   ${plot}<div class="between"><small>${chart[0][0]} – ${r.through} · Observations</small><span class="tag">${m?'Estimate · '+r.target:''}</span></div>
   <div class="notice">${annual?'Small sample. This study uses complete 2015–2025 annual totals. It skips partial 2026 reports.':r.status==='Historical replay'?'Retrospective exercise using 2014–2024 monthly data. January 2025 is a past target.':'Experimental forecast for the next complete calendar month. Later revisions can change the source counts.'}</div>
   <small>Source · ${link(r.url,r.source)}</small></div>
   <details><summary>View all ${history.length} reported totals</summary>${table(['Period','Reports'],[...history].reverse())}</details></div>
   <div><div class="box"><h3>Does the model help?</h3>
   ${m?`<div class="ey">${m.n} historical tests</div>${stats([['Mean absolute error',m.mae.toFixed(2)],['Baseline error',m.ref.toFixed(2)]])}
   <p>${m.mae===m.ref?'Tied the baseline.':'Average error was '+Math.abs(m.mae-m.ref).toFixed(2)+(m.mae<m.ref?' lower':' higher')+' than the baseline.'} Lower is better.</p>
   <div class="rule"><b>How the estimate changes</b><p>${100-m.weight}% baseline · ${baseline}. ${m.weight}% smoothed history · ${annual?'three-year average':'recent six months blended with two prior seasonal values'}. Weights update from past errors.</p>
   <p>The range uses the 80th percentile of absolute errors from earlier forecasts at this lead time. Future coverage is unknown.</p>
   <details><summary>Inspect backtest</summary>${table(['Period','Model','Baseline','Actual'],[...m.tests].reverse())}</details></div>`:'No valid comparison for this series.'}</div>
   <div class="box"><h3>Forward verification</h3>${r.ledger.length?table(['Target','First issue','Model','Baseline','Reported'],r.ledger.map(([t,at,p,b,v])=>[t,time(at),p,b,v??'Pending'])):'<p>Waiting for a monthly feed. Saved estimates are scored against the first reported total for each target month.</p>'}
   <small>Monthly inputs · ${countyCrime?'county aggregate file':'Gallatin FBI feed or an agency totals file'}. Headlines and dispatches are excluded.</small></div></div></div>`
 }
 function render(){
   show('Omniscope   /   FORESIGHT',`<div class="six"><nav><button data-screen="foresight">Power pilot ↗</button>${tabs.map((a,i)=>button('tab-'+i,a,tab===i)).join('')}</nav><article>
   ${tab===6?'':`<div class="between" style="margin-bottom:16px"><span class="tag">${d.archived?'Archived simulation':Date.now()/1000-d.t>2100?'Stale issue':'Issued'} · ${time(d.t)}</span><small>Experimental · Use official alerts for safety decisions</small></div>`}
   ${[timeline,radar,globalRisk,scenario,scores,learning,crimeOutlook][tab]()}</article></div>`,true)
   $('#body .six nav .on')?.scrollIntoView({block:'nearest',inline:'nearest'})
   if(tab===4&&!countyMode)loadLedger()
   if(countyMode&&[0,1,4].includes(tab)&&d.countyFile&&countyData?.t!==d.t&&!countyError)loadCounties()
 }
 async function open(start){
   if(Number.isInteger(start))tab=start
   show('Omniscope   /   FORESIGHT','<div class="six"><article>Loading forecasts…</article></div>',true)
   let target=$('#body .six')
   try{
     const get=p=>fetch(p,{cache:'no-cache'}).then(x=>x.json()).catch(()=>null)
     const [data,map,crime]=await Promise.all([get('foresight/index.json'),geo||get('assets/risk-map.json'),get('foresight/crime.json')])
     if(!target.isConnected)return
     if(d?.t!==data?.t)countyError=''
     d=data;geo=map;crimeData=crime;batch=0;render()
   }catch(e){if(target.isConnected)target.textContent='Foresight data unavailable. Run the forecast cycle and check site/foresight.';console.error(e)}
 }
 function selectZone(s){
   if(tab===6)usRegion=s;else if(tab===0)state=s;else cell=s
   const top=$('#body').scrollTop;render()
   $('#body').scrollTop=top
   if(innerWidth<=850)$('#inspect6')?.scrollIntoView({block:'start'})
 }
 $('#body').addEventListener('click',e=>{
   let el=e.target.closest('[data-six],[data-zone]')
   if(!el)return
   if(el.dataset.zone)return selectZone(el.dataset.zone)
   const [k,a,b]=el.dataset.six.split('-')
   if(k==='level'){
     if(a==='county'&&!countyMode){countyState=state||'TN';if(countyState==='TN')countyCode='47165'}
     if(a==='state'&&countyMode)state=countyState
     countyMode=a==='county'
   }
   if(k==='homecounty'){countyMode=true;countyState='TN';countyCode='47165'}
   if(k==='county'){countyCode=a;render();if(innerWidth<=850)$('#inspect6')?.scrollIntoView({block:'start'});return}
   if(k==='retrycounty'){countyError='';return render()}
   if(k==='locatecounty'){
     const r=countyData.areas[countyCode],pt=catalogs.counties?.find(v=>v[0]===r.name&&v[1]===r.state)
     if(!pt){notice('County outline unavailable');return}
     closePanel();fly(pt[3],pt[2],9,r.name+', '+r.state);return
   }
   if(k==='tab'){tab=+a;if(tab!==6&&(!d||!geo))return open()}
   if(['national','agencies','countycrime'].includes(k)){
     nationwide=k==='national';countyCrime=k==='countycrime'
   }
   if(k==='usstate')return selectZone(a)
   if(k==='violent'||k==='property')usKind=k==='violent'?1:2
   if(k==='watch'){state=b;kind=a;tab=0}
   if(k==='k')kind=a
   if(k==='h')h=+a
   if(k==='scenario'){chain=domain==='International military actions and tensions'?2:['Storm','Grid','Supply','Flood'].includes(domain)?1:0;tab=3}
   if(k==='seed'){
     const v=measure(cascades[chain][0][1]);if(v==null){el.textContent='Unavailable in this cell';return}shock=v
   }
   if(k==='days')days=+a
   if(k==='scores'||k==='audit')view=k
   if(k==='prev'||k==='next'){page=Math.max(0,Math.min(Math.ceil(ledger.length/30)-1,page+(k==='next'?1:-1)));return showRows()}
   if(k==='export'){
     if(!ledger.length){el.textContent='No rows available';return}
     const url=URL.createObjectURL(new Blob([JSON.stringify({model:d.version,mode:view,kind,columns:['start_utc_epoch','state','hours','estimate','baseline','outcome','verified_epoch_if_available'],rows:ledger})],{type:'application/json'}))
     const a=document.createElement('a');a.href=url;a.download='Omniscope-'+kind+'-'+H[h]+'h-'+view+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);return
   }
   render()
 })
 $('#body').addEventListener('change',e=>{
   const {id,value:v}=e.target
   if(id==='countyState67'){countyState=v;countyCode=v==='TN'?'47165':'';return render()}
   if(id==='county67'){countyCode=v;return render()}
   if(id==='usYear66'){usYear=v;return render()}
   if(id==='usRegion66')return selectZone(v)
   if(id==='agency66'){agency=v;return render()}
   if(id==='offense66'){offense=v;return render()}
   if(id==='learnState'){state=v;return render()}
   if(id==='state6')return selectZone(v)
   if(id==='domain6'){domain=v;days=0;cell=''}
   else if(id==='chain6')chain=+v
   else if(id==='cell6')cell=v
   else if(id==='filter6'){regionFilter=v;return loadLedger()}
   else if(id==='batch6'){batch=+v;return loadLedger()}
   else return
   render()
 })
 $('#body').addEventListener('input',e=>{
   const i=e.target.dataset.slider
   if(i==null)return
   const v=+e.target.value
   if(i==='0')shock=v;else if(i==='1')transfer=v;else band=v
   set('#level6'+i,String(v));set('#sim6',simulations())
 })
 setInterval(()=>{if(!document.hidden&&$('#body [data-six]')&&tab!==3&&tab!==4)open()},900000)
 return {open}
})()

