'use strict'
const STUDIO=(()=>{
 let records,stamp,films=[],tab=0,story=0,pos=0,playing=false,timer,frame,texture,selection=[],query='floods in Tennessee',area='',picked=''
 const D=86400,mapped=r=>Number.isFinite(r.lat)&&Number.isFinite(r.lon)
 const tabs=['Documentaries','Personal briefing','Create story','Compare imagery']
 const btn=(id,title,on=false)=>`<button data-film="${id}" class="${on?'on':''}">${esc(title)}</button>`
 const notes=r=>{let p=r.props||{};if(r.category==='earthquake')return `The USGS catalog places this earthquake at a depth of ${p.depth_km} km. Catalog status · ${p.status}.`
   return (p.remark||'').replace(/^&&$/,'').trim()||[p.source,p.county,r.source].filter(Boolean).join(' · ')}
 function choose(list,n){
   if(list.length<=n)return list.slice()
   return Array.from({length:n},(_,i)=>list[Math.round(i*(list.length-1)/(n-1))])
 }
 function build(){
   const storms=records.filter(r=>r.category==='storm_report'&&mapped(r)),tn=storms.filter(r=>r.props.state==='TN'),mid=storms.filter(r=>['MD','DE','VA'].includes(r.props.state)&&r.ts>stamp-D)
   const q=records.filter(r=>r.category==='earthquake'&&mapped(r)&&r.props.magnitude>=6)
   function sample(group,kinds){
     const a=[]
     for(const re of kinds){
       const item=group.find(e=>re.test(e.q)&&!a.includes(e)&&notes(e).length>30)
       if(item)a.push(item)
     }
     for(const e of choose(group,kinds.length))if(a.length<kinds.length&&!a.includes(e))a.push(e)
     return a.sort((a,b)=>a.ts-b.ts)
   }
   films=[
    {name:'Tennessee · Water across the road',rows:sample(tn,[/snow /,/water over/,/impassable/,/trees down/,/signal mountain/]),intro:'Local observers describe how weather changed conditions on Tennessee roads.'},
    {name:'Mid-Atlantic · Wind, snow and tides',rows:sample(mid,[/snow /,/tree down/,/peak wind/,/coastal flood/]),intro:'A day of observations along the Mid-Atlantic coast and inland.'},
    {name:'The restless Earth · M6+',rows:choose(q,5),intro:'Separate earthquakes in the USGS catalog. The sequence is chronological and does not imply a causal link.'}
   ].filter(f=>f.rows.length)
   const byId=new Map(records.map(e=>[e.id,e]))
   for(const x of read('films6',[])){
     let rows=x.ids.map(id=>byId.get(id)).filter(Boolean)
     if(rows.length)films.push({name:x.name,rows,custom:true,intro:`Saved selection · ${rows.length} of ${x.ids.length} chapters available`})
   }
   if(!films.length&&records.some(mapped))films.push({name:'Archive highlights',rows:choose(records.filter(mapped),6),intro:'A selection of dated observations.'})
   story=Math.min(story,films.length-1);pos=Math.min(pos,(films[story]?.rows.length||1)-1)
 }
 async function earth(){
   if(texture)return texture
   const a=document.createElement('canvas');a.width=2048;a.height=1024
   const c=a.getContext('2d',{willReadFrequently:true})
   for(const [src,weight] of [['earth-day.jpg',1],['earth-night.jpg',.38]]){
     const img=new Image();img.src='assets/'+src;await img.decode();c.globalAlpha=weight;c.drawImage(img,0,0,2048,1024)
   }
   return texture=c.getImageData(0,0,2048,1024).data
 }
 let lastGlobe=null
 async function globe(r){
   const canvas=$('#filmGlobe');if(!canvas)return
   const tex=await earth();if(!canvas.isConnected)return
   const ctx=canvas.getContext('2d'),w=canvas.width=560,center=w/2,im=ctx.createImageData(w,w),buf=im.data
   const begin=performance.now(),from=lastGlobe||[r.lat-8,r.lon-40],lonDelta=((r.lon-from[1]+540)%360)-180
   const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
   function paint(clock){
     if(!canvas.isConnected)return
     const u=reduced?1:Math.min(1,Math.max(0,(clock-begin)/1750)),v=u*u*(3-2*u)
     const lat=(from[0]+(r.lat-from[0])*v),lon=from[1]+lonDelta*v
     lastGlobe=[lat,lon]
     const cos=Math.cos(lat*Math.PI/180),sin=Math.sin(lat*Math.PI/180),radius=center*(.76+.225*v)
     for(let j=0,k=0;j<w;j++){
       const y=(center-j)/radius
       for(let i=0;i<w;i++,k+=4){
         const x=(i-center)/radius,s=1-x*x-y*y
         if(s<0){buf[k+3]=0;continue}
         const z=Math.sqrt(s),a=y*cos+z*sin,b=z*cos-y*sin
         const X=Math.floor((lon/360+.5+Math.atan2(x,b)/(2*Math.PI))*2048)&2047,Y=Math.max(0,Math.min(1023,Math.floor((.5-Math.asin(Math.min(1,Math.max(-1,a)))/Math.PI)*1024)))
         const l=(Y*2048+X)*4,glow=(1-z)**3,light=.66+.52*z+.24*y+.12*x
         buf[k]=tex[l]*light+35*glow;buf[k+1]=tex[l+1]*light+123*glow;buf[k+2]=tex[l+2]*light+205*glow;buf[k+3]=255
       }
     }
     ctx.putImageData(im,0,0)
     if(u<1)frame=requestAnimationFrame(paint);else if($('.cross6'))$('.cross6').hidden=false
   }
   frame=requestAnimationFrame(paint)
 }
 function stop(){clearTimeout(timer);cancelAnimationFrame(frame);playing=false}
 modal.addEventListener('close',stop)
 function movie(){
   const film=films[story],r=film.rows[pos]
   return `<div class="between"><div class="ey">Recorded observations · chapter ${pos+1} / ${film.rows.length}</div><select id="filmPick" aria-label="Documentary">${films.map((f,i)=>`<option value="${i}" ${i===story?'selected':''}>${esc(f.name)} (${f.rows.length})</option>`).join('')}</select></div>
   <div class="grid"><div><div class="scene"><canvas id="filmGlobe" height="560" width="560"></canvas><i class="cross6" hidden></i><div class="script"><div class="tag">${esc(r.source)} · ${esc(HIST.label(r.category))}</div><h1>${esc(r.title)}</h1><p>${esc(notes(r).slice(0,260))}</p><small>${both(r.ts,true)}<br>${r.lat.toFixed(3)}°, ${r.lon.toFixed(3)}°</small></div></div>
   <div class="controls">${btn('prev','←')}${btn('play',playing?'Pause':'Play',true)}${btn('next','→')}${btn('evidence','Inspect evidence')}${btn('map','Open on map')}${btn('tab-3','Compare imagery')}</div><div id="source6"></div></div>
   <div class="box"><h3>${esc(film.name)}</h3><p>${esc(film.intro)}</p><div class="rows">${film.rows.map((e,i)=>`<button data-film="chapter-${i}" class="card ${i===pos?'pick':''}"><small>${String(i+1).padStart(2,'0')} · ${both(e.ts,true)}</small><b>${esc(e.title)}</b></button>`).join('')}</div><p>Earth texture for orientation. Open the evidence to see the original report fields.</p>${film.custom?btn('remove','Remove saved story'):''}</div></div>`
 }
 function areas(){
   return [{name:'Gallatin, TN · 80 km',lat:36.388,lon:-86.446,km:80,id:'tn'},{name:'Dexter, MO · 80 km',lat:36.79,lon:-89.96,km:80,id:'mo'},...MON.areas]
 }
 function briefing(){
   const list=areas();area=area||read('brief6',MON.areas[0]?.id||'tn')
   const obj=list.find(a=>a.id===area)||list[0],rows=records.filter(Patterns.region(obj)).filter(mapped)
   selection=rows.slice().reverse()
   const recent=rows.filter(e=>e.ts>=stamp-D),older=rows.filter(e=>e.ts>=stamp-2*D&&e.ts<stamp-D)
   const c=new Map()
   for(const e of recent)c.set(e.category,(c.get(e.category)||0)+1)
   return `<div class="ey">As recorded · ${both(stamp,true)}</div><h1>Personal briefing</h1><div class="controls"><select id="area6" aria-label="Saved watch area">${list.map(a=>`<option value="${esc(a.id)}" ${obj.id===a.id?'selected':''}>${esc(a.name)}</option>`).join('')}</select>${btn('areas','Manage areas')}${rows.length?btn('create','Create story',true):''}</div>
    <div class="stats">${[['Last 24h',recent.length],['Previous 24h',older.length],['31-day archive',rows.length]].map(([n,v])=>`<div class="box"><small>${n}</small><strong>${num(v)}</strong></div>`).join('')}</div>
    <div class="grid"><div class="box"><h3>Latest observations</h3>${cards()}</div><div class="box"><h3>In the past day</h3>${[...c].sort((a,b)=>b[1]-a[1]).map(([k,n])=>`<div class="between"><span>${HIST.label(k)}</span><b>${num(n)}</b></div><div class="meter"><i style="width:${n/recent.length*100}%"></i></div>`).join('')||'No matching records.'}<p>Based on available mapped history within the saved boundary, including paused areas. Some layers only have one snapshot. Forecasts cover much larger areas and are kept separate.</p>${btn('future','Open Foresight')}</div></div>`
 }
 function cards(){
   return `<div class="rows">${selection.slice(0,40).map((e,i)=>`<button class="card" data-film="record-${i}"><small>${both(e.ts,true)} · ${esc(e.source)}</small><b>${esc(e.title)}</b></button>`).join('')||'<p>No matching records.</p>'}</div>${selection.length>40?'<small>Showing the latest 40. Map results includes every match.</small>':''}${selection.length?btn('mapAll','Map results'):''}`
 }
 function search(){
   return `<div class="ey">31 days of mapped observations · through ${both(stamp,true)}</div><h1>Create a story</h1><div class="controls"><input id="phrase6" type="search" aria-label="Search recorded observations" style="flex:1" value="${esc(query)}">${btn('find','Find',true)}</div>
    <div class="controls">${['floods in Tennessee','earthquakes above 6','snow in Missouri','wind last 48 hours'].map((x,i)=>btn('example-'+i,x)).join('')}</div><div id="matches6"></div>`
 }
 async function find(){
   const el=$('#matches6');if(!el)return
   if(!el.isConnected)return
   let q=query.toLowerCase(),min=+q.match(/(?:above|over|at least|magnitude|m)\s*(\d+(?:\.\d+)?)/)?.[1]||0
   const after=q.match(/last (\d+) (hours?|days?)/)
   const from=after?stamp-after[1]*(after[2].startsWith('d')?D:3600):0
   const names=await fetch('foresight/index.json').then(r=>r.json()).then(a=>a.states).catch(()=>({}))
   let state=Object.keys(names).sort((a,b)=>(names[b]?.length||0)-(names[a]?.length||0)).find(k=>names[k]&&q.includes(names[k].toLowerCase()))
   if(state)q=q.replace(names[state].toLowerCase(),'')
   const words=q.replace(/last \d+ (hours?|days?)|(?:above|over|at least|magnitude|m)\s*\d+(?:\.\d+)?|\b(show|the|me|all|reports?|in|near|of|from|during|for|and|with)\b/g,' ').replace(/earthquakes?|quakes?/g,'earthquake').replace(/floods?|flooding/g,'flood').trim().split(/\s+/)
   const matched=records.filter(e=>mapped(e)&&e.ts>=from&&(!state||e.props.state===state)&&(!min||((/above|over/i.test(query))?+e.props.magnitude>min:+e.props.magnitude>=min))&&words.every(w=>e.q.includes(w))).reverse()
   if(!el.isConnected)return
   const days=Array.from({length:31},(_,i)=>HIST.day(stamp-(30-i)*D)),counts=days.map(day=>matched.filter(e=>HIST.day(e.ts)===day).length)
   selection=picked?matched.filter(e=>HIST.day(e.ts)===picked):matched
   el.innerHTML=`<div class="grid"><div class="box"><div class="between"><h3>${num(matched.length)} matches</h3>${btn('clear','All dates')}</div><div class="bar6">${days.map((day,i)=>`<button data-film="day-${i}" title="${day} · ${counts[i]}" class="${picked===day?'pick':''}" style="height:${Math.max(4,counts[i]*100/Math.max(1,...counts))}%"></button>`).join('')}</div><div class="between"><small>${days[0]}</small><small>${days.at(-1)}</small></div><p>Choose a UTC date to narrow the selection. State names match coded storm reports. Magnitude filters use the numeric source field.</p>
    <div class="controls"><input id="storyName6" placeholder="Story name" maxlength="90" aria-label="Story name">${selection.length?btn('create','Create story',true):''}</div><p>Stories sample up to 12 chapters across the selected period. Saved locally on this browser.</p></div><div class="box"><h3>${picked||'All dates'} · ${num(selection.length)}</h3>${cards()}</div></div>`
 }
 function compare(){
   const r=films[story].rows[pos],z=5,n=2**z,x=Math.floor((r.lon+180)/360*n),y=Math.floor((1-Math.asinh(Math.tan(Math.max(-85,Math.min(85,r.lat))*Math.PI/180))/Math.PI)/2*n)
   const dates=[HIST.day(r.ts-D),HIST.day(r.ts)]
   return `<div class="ey">NASA GIBS · daily VIIRS imagery</div><h1>${esc(r.title)}</h1><p>Compare the same satellite tile on two UTC dates. Clouds, missing imagery and daily mosaics limit interpretation. Network access required.</p><div class="controls">${dates.map((d,i)=>`<label>${i?'After':'Before'} <input type="date" value="${d}" id="date6${i}"></label>`).join('')}${btn('tiles','Load imagery',true)}${btn('tab-0','Back to story')}</div><div id="pic6" data-tile="${z}/${y}/${x}"></div>`
 }
 function tiles(){
   const dates=[$('#date60').value,$('#date61').value]
   if(!dates[0]||!dates[1]||dates[0]>=dates[1])return set('#pic6','Choose two dates in order.')
   const suffix=$('#pic6').dataset.tile
   set('#pic6',`<div class="split6"><img alt="After"><img alt="Before" style="clip-path:inset(0 50% 0 0)"></div><input type="range" id="swipe6" aria-label="Reveal earlier image" value="50"><div class="between"><small>${dates[0]}</small><small>${dates[1]}</small></div><div id="tileMsg6">Loading two images…</div>`)
   const imgs=$$('#pic6 img'),msg=$('#tileMsg6')
   $('#swipe6').oninput=e=>imgs[1].style.clipPath='inset(0 '+(100-e.target.value)+'% 0 0)'
   Promise.all(imgs.map((img,i)=>{img.src='https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/'+imagery.viirs[0]+'/default/'+dates[1-i]+'/GoogleMapsCompatible_Level9/'+suffix+'.jpeg';return img.decode()})).then(()=>msg.textContent='Drag to compare.').catch(()=>{msg.textContent='Imagery unavailable. Choose another date or check network access.';imgs.forEach(img=>img.hidden=true)})
 }
 function render(){
   clearTimeout(timer);cancelAnimationFrame(frame)
   show('ARGUS   /   STORIES',`<div class="six"><nav>${tabs.map((n,i)=>btn('tab-'+i,n,i===tab)).join('')}</nav><article>${[movie,briefing,search,compare][tab]()}</article></div>`,true)
   if(tab===0){
     globe(films[story].rows[pos]).catch(()=>{})
     if(playing)timer=setTimeout(()=>{if(!$('#filmGlobe'))return;if(pos===films[story].rows.length-1)playing=false;else pos++;render()},8500)
   }
   if(tab===2){find();$('#phrase6').onkeydown=e=>{if(e.key==='Enter'){query=e.target.value;picked='';find()}}}
 }
 function toMap(rows){
   stop();const r=rows[0]
   HIST.start(rows,Math.min(...rows.map(e=>e.ts))-60,Math.max(...rows.map(e=>e.ts))+60,0,{lat:r.lat,lon:r.lon,zoom:6,name:r.title})
 }
 $('#body').addEventListener('change',e=>{
   if(e.target.id==='filmPick'){story=+e.target.value;pos=0;stop();render()}
   if(e.target.id==='area6'){area=e.target.value;write('brief6',area);render()}
 })
 $('#body').addEventListener('click',e=>{
   const b=e.target.closest('[data-film]');if(!b)return
   const [a,i]=b.dataset.film.split('-'),film=films[story],r=film.rows[pos]
   if(a==='play'){
     if(playing){clearTimeout(timer);playing=false;b.textContent='Play';return}
     playing=true;if(pos===film.rows.length-1)pos=0
   }else stop()
   if(a==='map')return toMap([r])
   if(a==='mapAll')return toMap(selection)
   if(a==='record')return toMap([selection[+i]])
   if(a==='areas')return MON.open('watch')
   if(a==='future')return SIX.open()
   if(a==='tiles')return tiles()
   if(a==='tab')tab=+i
   if(a==='chapter')pos=+i
   if(a==='prev'||a==='next')pos=(pos+(a==='prev'?-1:1)+film.rows.length)%film.rows.length
   if(a==='find'||a==='example'){query=a==='find'?$('#phrase6').value:b.textContent;picked='';$('#phrase6').value=query;return find()}
   if(a==='day'||a==='clear'){picked=a==='day'?HIST.day(stamp-(30-i)*D):'';return find()}
   if(a==='create'){
     const name=$('#storyName6')?.value.trim()||(tab===1?$('#area6').selectedOptions[0].textContent:query)||'My story'
     const f={name,rows:choose([...selection].reverse(),12),intro:'Selected from recorded history',custom:true}
     films.push(f);write('films6',[...read('films6',[]),{name,ids:f.rows.map(r=>r.id)}])
     story=films.length-1;tab=pos=0
   }
   if(a==='remove'){
     const saved=read('films6',[]),index=saved.findIndex(f=>f.name===film.name&&f.ids.includes(film.rows[0].id))
     if(index>=0)saved.splice(index,1)
     write('films6',saved);films.splice(story,1);story=pos=0
   }
   render()
   if(a==='evidence'){
     set('#source6',`<div class="rule">${/^https:\/\//.test(r.url)?`<a target="_blank" rel="noreferrer" href="${esc(r.url)}">Open source ↗</a>`:''}<pre>${esc(JSON.stringify(r.props,null,2))}</pre></div>`)
     $('#source6').scrollIntoView({block:'nearest'})
   }
 })
 async function open(){
   stop();show('ARGUS   /   STORIES','<div class="six"><article>Verifying recorded observations…</article></div>',true)
   const target=$('#body .six')
   try{
     const idx=await HIST.getIndex()
     if(!records||stamp!==idx.created){const r=await HIST.rows(HIST.mid(HIST.day(idx.created))-30*D,idx.created+1);records=r.reverse();stamp=idx.created}
     if(!target.isConnected)return
     build();if(!films.length)throw Error('No mapped observations')
     render()
   }catch(e){if(target.isConnected)target.textContent='Cannot open stories. '+e.message;console.error(e)}
 }
 return {open}
})()

