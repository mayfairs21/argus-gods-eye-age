'use strict'
window.Chaos862=(()=>{
 const leads=[6,12,24,36,48]
 let mode='spread',study='2025'
 const percent=v=>v==null?'—':(v>0?'+':'')+(100*v).toFixed(2)+'%'
 const pp=v=>v==null?'—':(100*v).toFixed(1)+' pp'
 const value=v=>v==null?'—':v.toFixed(5)
 const stat=(name,n,detail)=>`<div class="box"><div>${name}</div><strong>${n}</strong><div>${detail}</div></div>`
 const table=(head,rows)=>`<div class="scroll"><table><thead><tr>${head.map(t=>'<th>'+t+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(t=>'<td>'+t+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`
 function audit({host,pct,fmt,context},score){
   const {groups:g,cycles}=score[study],a=g.All
   const color=v=>`<span class="${v==null?'':v>0?'p861good':'cWarn'}">${percent(v)}</span>`
   const titles={All:'Overall',TX48:'Texas · +48 h',March:'March 2025',April:'April 2025',July:'July 2025'}
   const rows=['All','TX','LA','TN',...leads,'TX48','West TX','Central TX','East TX','March','April','July'].filter(k=>g[k]).map(k=>{
      const z=g[k]
      return [titles[k]||(typeof k==='number'?'+'+k+' h':k),fmt(z.scored),pct(z.scored/z.total),fmt(z.empty),fmt(z.sparse),value(z.original.brier),value(z.mean.brier),color(z.mean.skill),pp(z.original.ece),pp(z.mean.ece),color(z.analog.skill),color(z.regional.skill)]
   })
   const models={original:'8.6.1 · unchanged',mean:'Eight-member mean',regional:'Regional adjustment',analog:'Historical analogs',main:'Weather · additive',cross:'Weather · interactions'}
   const live=Object.entries(context.paired862||{})
   host.innerHTML=`<div class="between"><div><div class="ey">Blindspot audit · research only</div><h1>Which forecasts could we verify?</h1></div>
     <div class="controls">${['2024','2025'].map(y=>`<button data-year="${y}" class="${study===y?'on':''}">${y==='2024'?'2024 · original test':'2025 · unseen events'}</button>`).join('')}</div></div>
     <p>${study==='2024'?'The original 24 test cycles were already reviewed during development.':'Five new forecast cycles cover three event groups. All fitting ended in August 2024. These selected storms cannot represent a full season.'} A county needs at least 18 of 24 quarter-hour readings. Missing windows stay unknown.</p>
     <div class="stats">${stat('Verified',pct(a.scored/a.total),fmt(a.scored)+' of '+fmt(a.total))}${stat('No readings',fmt(a.empty),'Unknown outcome') }${stat('1–17 readings',fmt(a.sparse),'Insufficient coverage') }${stat('Ensemble skill',color(a.mean.skill),'Relative to 8.6.1')}${stat('Outage events',fmt(a.yes),'Verified windows ≥250 out')}</div>
     <div class="box"><h3>Head-to-head on identical windows</h3>
     <p>Lower Brier and calibration error (ECE) are better. Positive skill means a lower Brier score than 8.6.1. Each regional adjustment is tested separately from the ensemble. Rows overlap. The Texas regions use county centers split at 100°W and 96°W.</p>
     ${table(['Sample','Scored','Coverage','None','Sparse','8.6.1','Ensemble','Skill','ECE 8.6.1','ECE new','Analog skill','Regional skill'],rows)}</div>
     <div class="box"><h3>Independent experiments</h3>
     ${table(['Estimate','Scored','Brier','ECE','Bias','Hits','False alarms','Misses'],Object.entries(models).map(([k,n])=>{const m=a[k];return [n,fmt(m.n),value(m.brier),pp(m.ece),pp(m.bias),fmt(m.hits),fmt(m.false),fmt(m.miss)]}))}
     <p>The last two models share the subset with soil moisture and rain. The interaction terms ${a.cross.brier<a.main.brier?'lowered':'did not lower'} Brier loss there. This comparison cannot establish a physical tipping point. Event counts use a 20% alert threshold.</p>
     <details><summary>Calibration by probability band</summary><div class="cols">${['original','mean'].map(k=>`<div><h3>${models[k]}</h3>${table(['Band','Cases','Predicted','Observed'],a[k].bins.map(([l,h,n,p,o])=>[pct(l)+'–'+pct(h),fmt(n),pct(p),pct(o)]))}</div>`).join('')}</div></details>
     <p>ECE is the count-weighted absolute gap between average prediction and observed rate across eight fixed probability bands. Bias is mean prediction minus observed rate. Repeated windows within a storm are correlated.</p>
     <details><summary>Initialization dates · 00 UTC</summary><p>${cycles.map(c=>String(c).slice(0,8)).join(' · ')}</p></details>
     <a href="foresight/chaos-pairs.csv.gz" download>Download paired windows and all eight member probabilities (.csv.gz)</a></div>
     <div class="box"><h3>Prospective verification · Muse</h3>${live.length?table(['Sample','Scored','8.6.1 Brier','Ensemble Brier'],live.map(([k,v])=>[k==='48'?'+48 h':k,fmt(v.n),value(v.original),value(v.mean)])):'No matched forward results in this snapshot. Historical replays are excluded.'}</div>`
   host.onclick=e=>{const y=e.target.dataset.year;if(y){study=y;audit({host,pct,fmt,context},score)}}
 }
 async function render(options){
   let {host,tab,geo,keys,data,context,cases,which,views,choices,when,pct,fmt,county,region,lead,area,meta,change,sync}=options
   const q=s=>host.querySelector(s)
   const menu=`<select aria-label="Weather cycle" id="cCase">${choices(cases,which)}</select>`
   host.onchange=e=>{if(e.target.id==='cCase')change(e.target.value)}
   try{
     const read=async(file,bin)=>{
       const r=await fetch('foresight/chaos-'+file,{cache:'no-cache'})
       if(!r.ok)throw Error('Missing forecast file')
       return bin?JSON.parse(new TextDecoder().decode(fflate.gunzipSync(new Uint8Array(await r.arrayBuffer())))):r.json()
     }
     const score=await read('score.json')
     if(!host.isConnected)return
     if(tab===5)return audit(options,score)
     const x=await read(which+'.bin',true)
     if(!host.isConnected)return
     if(x.run!==data.run||x.issue!==data.issue||x.members?.length!==8||leads.some(h=>x.frames[h]?.length!==keys.length))throw Error('No matching ensemble')
     const rows=Object.fromEntries(leads.map(h=>[h,Object.fromEntries(keys.map((f,i)=>[f,Object.fromEntries(x.cols.map((k,j)=>[k,x.frames[h][i][j]]))]))]))
     const replay=x.kind==='replay',yr=which.startsWith('2025')?'2025':'2024',coverage=score[yr].coverage
     const horizon=f=>leads.find(h=>rows[h][f].width>=.15)
     function flags(f){
       const z=rows[lead][f],out=[],[total,n]=coverage[f],signal=context.signals?.[f]
       if(replay){
         if(!x.inputCounts?.[keys.indexOf(f)])out.push('No readings 60–90 min before issue')
       }else{
         if(!signal?.t||signal.n==null)out.push('No current outage report')
         else if(Date.now()/1000-signal.t>3600)out.push('Outage observation over 1 h old')
         if(Date.now()/1000-data.issue>25200)out.push('Forecast over 7 h old')
       }
       if(n<10||n/total<.1)out.push('Limited verification')
       if(z.novelty>1)out.push('Unfamiliar weather and county history')
       if(Math.abs(z.mean-z.analog)>=.15)out.push('Analog gap ≥15 pp')
       if(z.neighbors<25)out.push('Few historical analogs')
       if(z.width>=.15)out.push('Wide member spread')
       if(z.soil==null||z.rain==null)out.push('Incomplete soil or rainfall data')
       return out
     }
     const modes={spread:'Predictability · spread',growth:'Spread change per hour',horizon:'First wide spread',coverage:'Verified windows · '+yr,flags:'Blindspot count'}
     const scales={
       risk:[[.05,.1,.2,.4,.6],['<5%','5–10','10–20','20–40','40–60','≥60%'],['#204368','#207693','#39b7ad','#efc566','#ed8855','#f55570']],
       spread:[[.02,.05,.1,.15],['<2 pp','2–5','5–10','10–15','≥15 pp'],['#167776','#46baaf','#b6becb','#b58aff','#d953b0']],
       growth:[[-.05,0,.05,.15],['<−.05','−.05–0','0–.05','.05–.15','≥.15'],['#128181','#4bc6af','#75869a','#b58aff','#e15394']],
       horizon:[[7,13,25,37,49],['6 h','12 h','24 h','36 h','48 h','No crossing'],['#ee587f','#e58375','#d8af69','#9c90d6','#538db4','#178584']],
       coverage:[[.1,.25,.5,.75],['<10%','10–25','25–50','50–75','≥75%'],['#9e405f','#da795c','#cca960','#319690','#54d6ba']],
       flags:[[1,2,3,4],['None','1','2','3','4+'],['#167776','#4989a8','#d4aa59','#e87e62','#dc4e79']]
     }
     function metric(f,k){
       const r=rows[lead][f]
       return {risk:r.mean,spread:r.width,growth:r.growth,horizon:horizon(f)||99,coverage:coverage[f][1]/coverage[f][0],flags:flags(f).length}[k]
     }
     const label=f=>area(f)+' · '+pct(rows[lead][f].mean)+' mean · '+pp(rows[lead][f].width)+' spread · '+flags(f).length+' flags'

     function map(k,shapes){
       const [cuts,names,palette]=scales[k]
       const color=v=>v==null?'#384257':palette[cuts.filter(t=>v>=t).length]
       return `<section class="box cMap"><div class="between"><h3>${k==='risk'?'Outage probability':'Predictability'}</h3>${k==='risk'?'<small>≥250 customers out · member mean</small>':'<select aria-label="Predictability view" id="cView">'+choices(modes,mode)+'</select>'}</div>
         <svg viewBox="${views[region]}" aria-label="${k==='risk'?'Probability':modes[k]} by county" role="img">${shapes.map(([f,path])=>`<path fill-rule="evenodd" d="${path}" fill="${color(metric(f,k))}" data-county="${f}"><title>${esc(label(f))}</title></path>`).join('')}<path class="cOutline" d="${shapes.find(([f])=>f===county)?.[1]||''}"/></svg>
         <div class="cKey">${k==='growth'&&lead===6?'Earlier lead unavailable at +6 h':names.map((n,i)=>`<span><i style="background:${palette[i]}"></i>${n}</span>`).join('')}</div></section>`
     }
     function draw(){
       const shapes=geo.filter(([f])=>meta[f]&&(region==='All'||meta[f][1]===region))
       const list=shapes.map(([f])=>f).sort((a,b)=>area(a).localeCompare(area(b)))
       if(!list.includes(county))county=list[0]
       sync(county,region,lead)
       const r=rows[lead][county],h=horizon(county),issues=flags(county),[total,n,empty]=coverage[county]
       const original=data.frames[lead][keys.indexOf(county)]
       const sample=score[yr].groups[region],loses=sample.mean.skill<0
       const notes={spread:'Wider bands mean less agreement. The band spans the 10th to 90th percentiles of eight member estimates.',growth:'Positive values mean widening spread since the previous sampled lead. Units are log change per hour.',horizon:'Earliest sampled lead with a band at least 15 percentage points wide. This is a display threshold.',coverage:'Retrospective share of windows with 18 or more readings. This measure never enters the forecasts.',flags:'Review missing evidence, unfamiliar weather, thin coverage and disagreement below. Equal counts can have different causes.'}
       host.innerHTML=`<div class="between"><div><div class="ey">Research only · ${replay?'Historical replay':x.kind==='shadow'?'Shadow issue':'Retrospective reconstruction'}</div>
        <h1>Chaos &amp; predictability</h1></div><div class="controls">${menu}
        <select aria-label="State" id="cRegion">${choices({All:'All states',TX:'Texas',LA:'Louisiana',TN:'Tennessee'},region)}</select>
        <select aria-label="County or parish" id="cCounty">${list.map(f=>`<option value="${f}" ${f===county?'selected':''}>${esc(area(f))}</option>`).join('')}</select></div></div>
        <div class="between cTimes"><div class="controls">${leads.map(t=>`<button data-lead="${t}" class="${t===lead?'on':''}">+${t} h</button>`).join('')}</div>
        <div>Window · ${when(data.issue+(lead-6)*3600).slice(0,-4)} – ${when(data.issue+lead*3600)}</div></div>
        <div class="cols">${map('risk',shapes)}${map(mode,shapes)}</div>
        <div class="between cNote"><b id="cHover">${esc(label(county))}</b><small>${notes[mode]}</small></div>
        <div class="between"><h3>${esc(area(county))} · +${lead} h</h3><span class="${loses?'cWarn':''}">${yr} · ${region} · ensemble skill ${percent(sample.mean.skill)} vs 8.6.1</span></div>
        <div class="stats">${stat('Mean estimate',pct(r.mean),'8.6.1 · '+pct(r.original))}${stat('Member band',pct(r.low)+' – '+pct(r.high),'Median · '+pct(r.median))}${stat('Highest estimate',pct(r.maximum),'Member '+(1+r.members.indexOf(r.maximum)))}${stat('Agreement',Math.round(8*r.agree)+' / 8','Within 5 pp of median')}${stat('First wide spread',h?'+'+h+' h':'None ≤48 h','Width ≥15 pp')}</div>
        <section class="box cAlert"><b>Most likely outcome</b> · ${r.mean===.5?'Even odds':r.mean>.5?'250 or more customers reported out':'Outage threshold not reached'}<br><b>Blindspots</b> · ${issues.length?issues.map(s=>'<span class="cWarn">'+s+'</span>').join(' · '):'No configured flags'}<br>
        <small>${yr} audit · ${n}/${total} verified · ${empty} without reports · ${total-n-empty} sparse. ${replay?'Selected outcome · '+(original[3]===1?'threshold reached':original[3]===0?'below threshold':'unknown')+' ('+original[4]+'/24 readings)':'Source snapshot · '+when(context.checked)}</small></section>
        <div class="cols"><section class="box"><h3>How quickly do the scenarios diverge?</h3>
        ${table(['Lead','Mean','10–90%','Width','Log change/h'],leads.map(t=>{const z=rows[t][county];return ['+'+t+' h',pct(z.mean),pct(z.low)+' – '+pct(z.high),pp(z.width),z.growth==null?'—':z.growth.toFixed(3)]}))}
        <p>Positive log change indicates expansion. A narrow band can still miss an event. Log change compares consecutive widths after adding one percentage point to each. The scenarios share a weather model and do not form a calibrated confidence interval.</p></section>
        <section class="box"><h3>Butterfly simulator · eight wind scenarios</h3>
        ${r.members.map((v,i)=>`<div class="cMember"><span>GEFS P0${i+1}</span><div><i style="width:${100*v}%"></i></div><b>${pct(v)}</b></div>`).join('')}
        <p>Local gust span · ${(2.23694*r.gustRange).toFixed(1)} mph. Each GEFS gust departure shifts local and neighboring HRRR guidance before the frozen trees run again.</p></section></div>
        <section class="box"><h3>What else does the evidence suggest?</h3>
        <p><b>Historical analogs · ${pct(r.analog)}</b> reached the outage threshold among ${r.neighbors} similar windows. The match uses county history, neighboring gusts and the first five hours of forecast change. Relative distance ${r.novelty.toFixed(2)}× the historical 95th percentile.</p>
        <p><b>Regional estimate · ${pct(r.regional)}</b> applies a separate calibration adjustment to 8.6.1. Texas has three longitude bands.</p>
        <p><b>Weather interactions · ${pct(r.cross)}</b> vs ${pct(r.main)} additive. GEFS P01 topsoil moisture ${pct(r.soil)} · six-hour rain ${r.rain==null?'unknown':r.rain.toFixed(1)+' mm'}. These estimates are separate experiments.</p>
        <small>Forecast issue · ${when(data.issue)} · NOAA initialization · ${when(data.run)}. Forecasts count ongoing outages. Use official warnings for safety decisions.</small></section>`
     }
     host.onchange=e=>{
       const {id,value}=e.target
       if(id==='cCase')return change(value)
       if(id==='cRegion')region=value
       if(id==='cCounty')county=value
       if(id==='cView')mode=value
       draw()
     }
     host.onclick=e=>{
       const t=e.target.closest('[data-lead],[data-county]')
       if(!t)return
       if(t.dataset.lead)lead=+t.dataset.lead
       if(t.dataset.county)county=t.dataset.county
       draw()
     }
     host.onpointerover=e=>{const f=e.target.dataset.county;if(f)q('#cHover').textContent=label(f)}
     host.onpointerout=e=>{if(e.target.dataset.county)q('#cHover').textContent=label(county)}
     draw()
   }catch(err){
     console.warn(err)
     if(host.isConnected)host.innerHTML=menu+'<p>Paired guidance unavailable for this issue. Choose another replay or open the original timeline.</p>'
   }
 }
 return {render}
})()

