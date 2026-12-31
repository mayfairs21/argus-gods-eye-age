'use strict'
window.Adaptive863=(()=>{
 const leads=[6,12,24,36,48],colors=['#244660','#206789','#26a997','#dab357','#e17a48','#d84e70']
 const human={mean:'8.6.2 ensemble',analog:'Analogs',regional:'Regional',specialist:'Specialist',prior:'Weighted blend',adaptive:'8.6.3 adaptive'}
 const dates={'2025012000':'Jan 20 · 2025','2025051600':'May 16 · 2025','2025062400':'Jun 24 · 2025','2025081000':'Aug 10 · 2025','2025100900':'Oct 9 · 2025','2025112300':'Nov 23 · 2025','2025121300':'Dec 13 · 2025'}
 const stat=(title,v,note)=>`<div class="box"><small>${title}</small><strong>${v}</strong><small>${note}</small></div>`
 const table=(header,rows)=>`<div class="scroll"><table><thead><tr>${header.map(t=>'<th>'+t+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`
 const num=(n,k=5)=>n==null?'—':n.toFixed(k)
 const skill=n=>n==null?'—':`<span class="${n>=0?'mint':'amber'}">${n>0?'+':''}${(100*n).toFixed(2)}%</span>`
 const slot=c=>c.slice(4,6)+'/'+c.slice(6,8)+'/'+c.slice(0,4)+' '+c.slice(8)+'Z'
 const get=async name=>{
   const r=await fetch('foresight/adaptive-'+name,{cache:'no-cache'})
   if(!r.ok)throw Error('Unavailable '+name)
   return name.endsWith('bin')?JSON.parse(new TextDecoder().decode(fflate.gunzipSync(new Uint8Array(await r.arrayBuffer())))):r.json()
 }
 const bar=v=>`<span class="aBar"><i style="width:${100*v}%"></i></span>`
 let cycle='latest',study='test',paint='adaptive',serial=0
 async function render(o){
   let {host,tab,geo,keys,meta,choices,area,county,region,lead,views,pct,fmt,sync,switchTab}=o
   const id=++serial
   const sel=(k,label,values,v)=>`<label>${label}<select id="a${k}">${choices(values,v)}</select></label>`
   const tabs=(k,values,v)=>'<div class="aTabs">'+Object.entries(values).map(([x,label])=>`<button data-${k}="${x}" class="${String(v)===x?'on':''}">${label}</button>`).join('')+'</div>'
   const header=(title,sub,right)=>`<div class="aHeader"><div><div class="ey">Foresight &nbsp; / &nbsp; County outages · research only</div><h1>${title}</h1><small>${sub}</small></div>${right}</div>`
   const menu=sel('Case','Issue',{...o.cases,...dates},cycle)
   const samples=tabs('study',{test:'7 new dates',legacy:'5 prior dates',live:'Muse · 30 days'},study)
   const q=s=>host.querySelector(s)
   const rerun=()=>{sync(county,region,lead);render({...o,county,region,lead})}
   host.onchange=e=>{
    const k=e.target.id,v=e.target.value
    if(k==='aCase')cycle=v
    if(k==='aState'){region=v;if(v!=='All'&&meta[county][1]!==v)county=keys.find(f=>meta[f][1]===v)}
    if(k==='aCounty')county=v
    rerun()
   }
   host.onclick=e=>{
     const b=e.target.closest('button,[data-county]')
     if(!b)return
     const d=b.dataset
     if(d.page)return switchTab(+d.page)
     if(d.case){cycle=d.case;sync(d.county,'All',+d.lead);return switchTab(6)}
     if(d.study)study=d.study
     if(d.county)county=d.county
     if(d.lead)lead=+d.lead
     if(d.paint)paint=d.paint
     rerun()
   }
   try{
    const [score,x,db,live]=await Promise.all([get('score.json'),tab===6?get(cycle+'.bin'):null,tab===6?get('customers.json'):null,study==='live'&&tab!==6?get('live.json'):null])
    if(!host.isConnected||id!==serial)return
    const display=s=>{host.innerHTML='<div id="a863">'+s+'</div>'}
    if(tab===6){
     if(!leads.every(h=>x.frames[h]?.length===keys.length))throw Error('No complete issue')
     if(cycle==='latest'){
       const pilot=await fetch('foresight/pilot-latest.json',{cache:'no-cache'}).then(r=>r.json())
       if(id!==serial||!host.isConnected)return
       if(pilot.run!==x.run||pilot.issue!==x.issue)throw Error('Stale issue')
     }
     const valid=x.issue+lead*3600,start=valid-21600
     const row=(i,h)=>Object.fromEntries(x.cols.map((k,j)=>[k,x.frames[h][i][j]]))
     const index=keys.indexOf(county),a=row(index,lead),r=score.training[a.regime]
     const year=new Date(x.issue*1000).getUTCFullYear()
     const vintage=Object.keys(db).sort().reverse().find(y=>+y<=year&&db[y][county])
     const base=db[vintage]?.[county]
     const scope=keys.filter(f=>region==='All'||meta[f][1]===region)
     const values=Object.fromEntries(keys.map((f,i)=>[f,row(i,lead)[paint]]))
     const paths=geo.filter(([f])=>scope.includes(f)).map(([f,path])=>`<path class="${f===county?'chosen':''}" data-county="${f}" d="${path}" fill="${colors[[.05,.1,.2,.4,.6].filter(v=>values[f]>=v).length]}"><title>${esc(area(f))} · ${pct(values[f])}</title></path>`).join('')
     const map=`<div class="box"><div class="between"><h3>Outage probability</h3>${tabs('paint',{adaptive:'8.6.3',mean:'8.6.2'},paint)}</div>
      <svg class="map863" viewBox="${views[region]}" role="img" aria-label="County outage probability">${paths}</svg>
      <div class="aScale">${['<5%','5–10%','10–20%','20–40%','40–60%','≥60%'].map((s,i)=>'<span><i style="background:'+colors[i]+'"></i>'+s+'</span>').join('')}</div>
      <div class="aLine between"><b>Six-hour window</b>${tabs('lead',Object.fromEntries(leads.map(h=>[h,'+'+h+'h'])),lead)}</div>
      <small>${esc(both(start,true))} → ${esc(both(valid,true))}</small>
      <p>At least 250 customers reported out at one reading. Includes ongoing outages. Select a county on the map or from the list.</p></div>`
     const mix=['specialist','analog','regional','mean'].map(k=>`<div class="aRow"><span>${human[k]}</span>${bar(a['w_'+k])}<b>${pct(a['w_'+k])}</b><b>${pct(a[k])}</b></div>`).join('')
     const obs=a.recent<0?'No eligible prior reading':fmt(a.recent)+' out at the prior reading'
     const outcome=a.readingCount!=null?`<div class="aLine"><div class="ey">Outcome · ${a.readingCount}/24 readings</div><h3>${a.outcome==null?'Unverified':a.outcome?'Threshold reached':'Below threshold'}</h3><p>${a.peak==null?'No readings':'Observed peak '+fmt(a.peak)} · ${a.analysis==null?'No gust check':'Analysis gust '+Math.round(a.analysis*2.237)+' mph'}</p><small>${esc((a.flags||'No flags').replaceAll('mean ','8.6.2 ').replaceAll('adaptive ','8.6.3 '))}</small></div>`:''
     const side=`<div class="box"><div class="between"><div class="ey">${esc(area(county))}</div><span class="tag">${a.regime} regime</span></div>
      <div class="between"><div class="aRisk">${pct(a.adaptive)}</div><small>8.6.2 &nbsp; ${pct(a.mean)}</small></div>
      <small>${a.temp==null?'Incomplete weather guidance':Math.round(a.temp*1.8+32)+'°F · '+Math.round(a.gust*2.237)+' mph gust · '+num(a.dbz,0)+' dBZ'}</small>
      <div class="aRow"><small>Model</small><span></span><small>Weight</small><small>Risk</small></div>${mix}
      <div class="aLine"><div class="between"><b>Bayesian update</b><b>${pct(a.prior)} → ${pct(a.adaptive)}</b></div><small>${obs} · 60–90 min before issue</small>
      ${a.revised==null?'':'<p>Revised planning estimate '+pct(a.revised)+' · '+esc(both(x.revisedAt,true))+'</p>'}</div>
      <p>${r?fmt(r.n)+' matching training windows across '+r.cycles+' cycles. '+(r.cycles<4||r.n<200?'Limited independent examples.':''):'No local weather classification. Using the incumbent as prior.'}</p>
      ${outcome}<button data-page="7">Inspect forecast errors →</button></div>`
     const fraction=base&&a.severity!=null&&a.severity<=base[0]?pct(a.severity/base[0]):'—'
     display(header('Adaptive forecast',esc(x.kind)+' · issued '+esc(both(x.issue,true)),menu)+
       `<div class="aControls">${sel('State','Region',{All:'All states',LA:'Louisiana',TN:'Tennessee',TX:'Texas'},region)}${sel('County','Area',Object.fromEntries(scope.map(f=>[f,area(f)])),county)}<span class="tag">8.6.2 remains champion</span></div>
       ${x.kind==='Development'?'<p class="amber">Development replay. This cycle contributed to fitting. Excluded from model trials.</p>':''}
       <div class="aCols">${map}${side}</div><div class="aGrid"><div class="box"><div class="ey">If the threshold is reached</div><h3>Estimated peak impact</h3><strong>${fmt(a.severity)} customers · ${fraction}</strong>
       <p>${base?fmt(base[0])+' customers · '+esc(base[1])+' · '+base[2]+(base[2]!==year?' · older reference, approximate share':''):'Customer denominator unavailable'}</p><small>Typical peak from the log-scale model. A missing or inconsistent total suppresses the share.</small></div>
       <div class="box"><div class="ey">Conditional recovery</div><h3>Chance of falling below 250 for one hour</h3>
       ${table(['1 h','3 h','6 h','12 h','24 h','48 h'],[[1,3,6,12,24,48].map(h=>pct(a['by'+h]))])}
       <p>Measured from the first threshold reading in this window. Full service restoration may take longer.</p></div></div>`)
     return
    }
    const panel=live||score[study]
    const heading=header(tab===7?'Error intelligence':'Champion & challenger',study==='live'?(live.asOf?'Through '+esc(both(live.asOf,true)):'Awaiting forward verification'):'Matched 2025 county windows · 20% review threshold',samples)
    if(!panel.groups)return display(heading+'<div class="box aSection">No verified Muse issues yet. The next eligible issue starts a separate forward record.</div>')
    const g=panel.groups,a=g.All,b=a.mean,c=a.adaptive
    const download='<a class="action" download href="foresight/adaptive-'+(live?'live':'ledger')+'.csv.gz">Download '+(live?'30-day':'full')+' ledger ↓</a>'
    const summary='<div class="stats">'+stat('Scored windows',fmt(a.n),fmt(a.total)+' offered')+stat('Brier skill',skill(c.skill),'vs 8.6.2')+stat('Misses',fmt(c.miss),fmt(b.miss)+' incumbent')+stat('False alarms',fmt(c.false),fmt(b.false)+' incumbent')+stat('Calibration error',pct(c.ece),pct(b.ece)+' incumbent')+'</div>'
    if(tab===7){
     const cover=(title,z)=>`<h3>${title} · ${fmt(z.total)}</h3><div class="aBar cov">${[z.n,z.sparse,z.empty].map((v,i)=>'<i style="background:'+['#7bf0cf','#ffcb86','#536982'][i]+';width:'+100*v/z.total+'%"></i>').join('')}</div><div class="between"><span class="mint">${fmt(z.n)} scored</span><span class="amber">${fmt(z.sparse)} sparse</span><span>${fmt(z.empty)} empty</span></div><p>${fmt(z.observedSparse)} sparse windows still showed a crossing. Excluded from both scores.</p>`
     const worst=panel.worst.map(z=>[live?esc(area(z.fips)):`<button class="eCase" data-case="${z.cycleUTC}" data-lead="${z.leadHours}" data-county="${z.fips}">${esc(area(z.fips))} ↗</button>`,slot(z.cycleUTC),z.leadHours+' h',pct(z.mean),pct(z.adaptive),z.outcome?'Event':'None',esc(z.flags.replaceAll('mean ','8.6.2 ').replaceAll('adaptive ','8.6.3 '))])
     display(heading+summary+`<div class="aGrid"><div class="box">${cover('Observation coverage',a)}${cover('Original 2024 sample',score.coverage['2024'].all)}
       <p>Scoring requires 18 of 24 distinct readings. Empty windows may represent either silence or missing reports. No zero filling.</p><div class="aLine"><h3>Where to investigate</h3>${table(['State','Coverage','Misses','False alarms','Skill'],['TX','LA','TN'].filter(k=>g[k]).map(k=>[k,pct(g[k].n/g[k].total),fmt(g[k].adaptive.miss),fmt(g[k].adaptive.false),skill(g[k].adaptive.skill)]))}</div></div>
       <div class="box"><h3>Signals across ${fmt(panel.failed)} errors</h3>${table(['Diagnostic flag','Windows'],Object.entries(panel.flags).map(([k,v])=>[esc(k),fmt(v)]))}<p>Flags can overlap. A gust discrepancy of at least 5 m/s compares the forecast with a later HRRR analysis at the window start. Group bias requires ≥40 verified cases and a gap above 5 points.</p></div></div>
       <div class="box aSection"><div class="between"><h3>Largest probability errors</h3>${download}</div>${table(['County or parish','Cycle UTC','Lead','8.6.2','8.6.3','Observed','Diagnostics'],worst).replaceAll('<td>8.6.','<td class="notes">8.6.')}
       <p>Ranked by absolute 8.6.3 error among misses and false alarms. Flags are diagnostic leads. The ledger includes unverified windows and both models’ failures.</p></div>`)
     return
    }
    const rows=Object.entries(human).map(([k,t])=>{const v=a[k];return [t,num(v.brier),skill(v.skill),pct(v.ece),pct(v.missRate),pct(v.falseRate),pct(v.far),num(v.lead,1),fmt(v.early)+' / '+fmt(v.eligible)]})
    const groups=Object.keys(g).filter(k=>k!=='All').sort((u,v)=>u.localeCompare(v,'en',{numeric:true})).map(k=>{
     const z=g[k],m=z.adaptive
     return [k.length===10?slot(k):/^\d+$/.test(k)?'+'+k+' h':k,fmt(z.n),pct(z.n/z.total),num(z.mean.brier),num(m.brier),skill(m.skill),pct(m.ece),pct(m.bias),pct(m.missRate),pct(m.falseRate),num(m.lead,1)]
    })
    display(heading+summary+`<div class="box aSection"><div class="between"><h3>Matched model results</h3>${download}</div>
     ${table(['Model','Brier ↓','Skill ↑','ECE ↓','Miss rate','False positive','False / flags','Lead h','≥6 h warning'],rows)}
     <p>Lead is the median time to first reported threshold among hits. Useful warnings count hits at least six hours ahead among events with a known below-threshold prior reading. ECE measures calibration error. All methods use the same verified windows.</p>
     <div class="tag">Promotion withheld · 8.6.2 remains the benchmark</div>
     <p>Review fresh storms, calibration, alert errors, lead time and group performance before promotion. Repeated county windows from one event are correlated.</p>
     <details><summary>What changes at a different review threshold?</summary>
     ${table(['8.6.3 threshold','Misses','False alarms','≥6 h warnings'],(a.thresholds||[]).map(([cut,m,f,w])=>[pct(cut),fmt(m),fmt(f),fmt(w)]))}
     <p>Exploratory only. Changing the threshold after reviewing these results would require another independent test.</p></details>
     <details><summary>Reliability by probability band</summary>${table(['Band','N','8.6.3 average','Observed'],c.bins.map(([l,h,n,p,y])=>[pct(l)+'–'+pct(h),fmt(n),pct(p),pct(y)]))}</details>
     <p>Conditional peak mean absolute error · ${num(a.peakMAE,0)} customers (n=${fmt(a.severityN)}). Six-hour recovery Brier · ${num(a.recoveryBrier)} (n=${fmt(a.recoveryN)}).</p></div>
     <div class="box"><h3>State, forecast horizon, weather regime and issue</h3>${table(['Group','Scored','Coverage','8.6.2','8.6.3','Skill','ECE','Bias','Miss rate','False positive','Lead h'],groups)}</div>
     <div class="box"><h3>Specialist training · Sep–Dec 2024</h3>${table(['Regime','Windows','Events','Cycles'],Object.entries(score.training).map(([k,v])=>[k,fmt(v.n),fmt(v.positive),fmt(v.cycles)]))}
     <p>Routing uses forecast temperature, reflectivity, gust and tropical context. Regime labels are proxies. Some specialists have few independent examples. A missing regime in the trial has no test evidence.</p></div>`)
   }catch(e){
     console.warn(e)
     if(id===serial&&host.isConnected)host.innerHTML='<div id="a863">'+menu+'<p>Adaptive data unavailable for this issue. Check the snapshot and retry or select another cycle.</p><button data-page="6">Retry</button></div>'
   }
 }
 return {render}
})()
