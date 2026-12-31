'use strict'
const HIST=(()=>{
  const D=86400, loaded=new Map()
  const layers=[
    ['Storm reports','CloudLightning','#5ce7f3','storm_report'],
    ['Earthquakes','Activity','#ffab75','earthquake'],
    ['Lightning','Zap','#ffe673','lightning'],
    ['Weather alerts','TriangleAlert','#ff728e','weather_alert'],
    ['River levels','Waves','#7badff','river_height'],
    ['Storm tracks','Mountain','#d39fff','storm_track'],
    ['Nature','Flame','#6ae6b5','natural_event'],
    ['Power outages','Radio','#fea4e3','power_outage']
  ].map(([name,icon,c,kind])=>({name,icon,c,keys:[kind],on:true}))
  let index,active=false,trail=0,prior=true,lastImg='',config,token=0,readIndexAt=0
  const day=t=>iso(t).slice(0,10),mid=d=>Date.parse(d+'T00:00:00Z')/1000
  const label=k=>layers.find(l=>l.keys[0]===k)?.name||pretty(k)
  async function getIndex(force=false){
    if(!index||force||Date.now()-readIndexAt>900000){
      const r=await fetch('history/index.json',{cache:'no-cache'})
      if(!r.ok)throw Error('History index unavailable')
      const m=await r.json()
      if(m.format!==1||m.days.reduce((n,d)=>n+d.count,0)!==m.count||!m.days.length)throw Error('History index count mismatch')
      index=m;readIndexAt=Date.now()
    }
    return index
  }
  async function loadDay(d,kinds){
    if(kinds&&d.partKinds){
      if(d.parts.length!==d.partKinds.length)throw Error('Invalid layer index')
      const names=d.parts.filter((p,i)=>kinds.includes(d.partKinds[i]))
      const count=kinds.reduce((n,k)=>n+(d.counts[k]||0),0)
      d={...d,parts:names,count}
    }
    const key=d.parts.join(',')
    if(loaded.has(key)&&loaded.get(key).length===d.count)return loaded.get(key)
    const batch=[]
    for(const file of d.parts){
      if(!/^[a-f0-9]{64}\.gz$/.test(file))throw Error('Invalid part')
      const r=await fetch('history/'+file)
      if(!r.ok)throw Error('Missing history block for '+d.day)
      const bytes=new Uint8Array(await r.arrayBuffer())
      if(crypto.subtle){
        let hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
        if(file!==hash+'.gz')throw Error('Checksum failed for '+d.day)
      }
      const arr=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(fflate.gunzipSync(bytes)))
      for(const e of arr){
        const k=layers.findIndex(l=>l.keys.includes(e.category))
        if(k<0||day(e.ts)!==d.day)throw Error('Invalid report in '+d.day)
        e.historical=true;e.k=k
        e.q=[e.title,e.category,e.source,e.props?.county,e.props?.state,e.props?.remark,e.props?.event,e.props?.monitoring_location_id,e.id].join(' ').toLowerCase()
        batch.push(e)
      }
    }
    if(batch.length!==d.count)throw Error('Incomplete history for '+d.day)
    loaded.set(key,batch)
    if(loaded.size>65)loaded.delete(loaded.keys().next().value)
    return batch
  }
  async function rows(start,end,update,kinds){
    const idx=await getIndex(),days=idx.days.filter(d=>mid(d.day)<end&&mid(d.day)+D>start)
    const result=[]
    for(let i=0;i<days.length;i+=4){
      const pages=await Promise.all(days.slice(i,i+4).map(d=>loadDay(d,kinds)))
      for(const page of pages)for(const e of page)if(e.ts>=start&&e.ts<end&&(!kinds||kinds.includes(e.category)))result.push(e)
      update?.(Math.min(i+4,days.length),days.length)
    }
    return result.sort((a,b)=>b.ts-a.ts)
  }
  function leave(){
    if(!active)return
    active=false;token++;$('#replayTools').hidden=true
    document.body.classList.remove('replay')
    if(radarOn)toggleRadar(false)
    for(const e of events)if(!saved.has(e.id)&&idmap.get(e.id)===e)idmap.delete(e.id)
    if(flat&&imagery[style])requestAnimationFrame(paintTiles)
  }
  function start(list,a,b,hours,focus,play=false){
    if(!list.length){notice('No reports matched those filters');return}
    if(!active)prior=topicMode?.previous??liveMode
    closePanel()
    MON.reset();pause();leave()
    if(radarOn)toggleRadar(false)
    if($('#wind').getAttribute('aria-checked')==='true')$('#wind').click()
    AGE4.rotate(false)
    active=true;liveMode=false;topicMode=null;lastImg=''
    document.body.classList.remove('topicMap','publicMode')
    document.body.classList.add('replay')
    set('#topicBar','')
    $('#replayTools').hidden=false
    for(const k of ['liveMode','archiveMode'])$('#'+k).setAttribute('aria-pressed','false')
    $('#stamp').title='Return to end of history window'
    $('#stamp').setAttribute('aria-label',$('#stamp').title)
    selected=null;zone=null;minimum=0;disabled.clear();feedLayer=-1
    types=layers.map(t=>({...t,on:true}))
    events=[...list].sort((x,y)=>y.ts-x.ts)
    for(const e of events)idmap.set(e.id,e)
    cats=[...new Map(events.map(e=>[e.category,e.k]))].sort()
    trail=hours*3600;until=b-.001;span=(until-a)/3600;portion=1
    feedMode('new');refresh()
    if(focus)fly(focus.lat,focus.lon,focus.zoom||6,focus.name||'History')
    else draw()
    if(play)$('#play').click()
  }
  function tracks(){
    const traces=new Map()
    for(const e of byType[5]||[]){
      const key=e.props.event_id
      if(!traces.has(key))traces.set(key,[])
      traces.get(key).push(e)
    }
    ctx.save();ctx.strokeStyle='#f0d4ff';ctx.lineWidth=2;ctx.setLineDash([5,4])
    for(const line of traces.values()){
      let prev=null;ctx.beginPath()
      for(const e of line){
        const [x,y,z]=proj(e.lat,e.lon)
        if(z<=0){prev=null;continue}
        if(prev===null||Math.abs(x-prev)>(flat?world/2:radius*zoom))ctx.moveTo(x,y)
        else ctx.lineTo(x,y)
        prev=x
      }
      ctx.stroke()
    }
    ctx.restore()
  }
  function sync(force=false){
    if(!active)return
    if(selected?.historical&&(selected.ts>now||!inTrail(selected)))selected=null
    let repaint=false
    if(radarOn){
      const time=Math.floor(now/300)*300
      if(force||frames[0]?.time!==time){
        frames=[{time,layer:'ridge::USCOMP-N0Q-'+wxStamp(time)}];chosen=0
        $('#radarControls').hidden=true;repaint=true
      }
    }
    if(flat&&imagery[style]&&frameDate(style)!==lastImg){lastImg=frameDate(style);repaint=true}
    if(repaint&&flat)paintTiles()
  }
  function inTrail(e){return !trail||e.ts>now-trail}
  function changeHour(amount){
    pause();selected=null;portion=clamp(portion+amount/span,0,1);refresh(false)
  }
  $('#rewind').onclick=()=>changeHour(-1)
  $('#forward').onclick=()=>changeHour(1)
  $('#exitTime').onclick=()=>{changeMode(prior,true);draw()}
  function open(){
    const v=++token
    show('History','<div class="chronicle">Opening the history index…</div>',true)
    getIndex().then(idx=>{
      if(v!==token||!$('#body .chronicle:not(.mDesk)'))return
      const last=mid(idx.days.at(-1).day)
      config ||= {from:day(last-6*D),to:day(last),kind:'',term:'',trail:0}
      const strip=Array.from({length:30},(_,i)=>day(last-(29-i)*D))
      const meta=new Map(idx.days.map(d=>[d.day,d]))
      set('#body','<div class="chronicle">'+
       '<div class="hSummary"><div><small>Recorded observations</small><strong>'+num(idx.count)+'</strong></div><div><small>Dates with records</small><strong>'+num(idx.days.filter(d=>d.count).length)+'</strong></div><div><small>Latest UTC date</small><strong>'+day(last)+'</strong></div></div>'+
       '<div class="hLine"><b>Daily reports</b><span>Last 30 dates · log scale · select a day</span></div><div id="dayBars"></div><div class="hLine"><span>'+strip[0]+'</span><span>'+strip.at(-1)+'</span></div>'+
       '<div class="hForm"><label>Start · UTC<input type="date" id="hFrom"></label><label>End · UTC<input type="date" id="hTo"></label><label>Source layer<select id="hKind"><option value="">All eight layers</option>'+layers.map(l=>'<option value="'+l.keys[0]+'">'+l.name+'</option>').join('')+'</select></label><label>Show reports<select id="hTrail"><option value="0">Since start</option><option value="1">Last hour</option><option value="6">Last 6 hours</option><option value="24">Last 24 hours</option></select></label></div>'+
       (MON.areas.length?'<div class="hLine"><label for="hArea">Geographic filter</label><select id="hArea"><option value="">All locations</option>'+MON.areas.map(a=>'<option value="'+esc(a.id)+'" '+(config.area===a.id?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select></div>':'')+
       '<div class="hLine hSearch"><input type="search" id="hTerm" placeholder="Filter by town, county, source or keyword" aria-label="Filter history"><button data-days="1">1D</button><button data-days="7">7D</button><button data-days="30">30D</button><button data-days="all">All</button></div>'+
       '<div id="hInfo"></div><div class="bar">'+btn('hPlay','Play','Play window','primary')+btn('hMap','Map','Map results')+btn('hCompare','Activity','Compare periods')+btn('hExport','Download','JSON')+'</div><div id="hResult" role="status"></div>'+
       '<details><summary>Source coverage and timing</summary><p class="note">Days can be sparse. Missing observations do not mean zero activity. Weather alerts use issue time, power counts use county snapshot time and lightning uses the end of each satellite scan. Locations without coordinates remain in the feed. Radar uses 5-minute U.S. image requests. NASA daily mosaics represent whole UTC days. Provider images may be unavailable.</p>'+
       Object.entries(idx.health).map(([k,s])=>'<div class="hLine"><b>'+esc(k)+'</b><span>'+esc(s.status)+' · '+num(s.rows)+' received · '+esc(both(s.at,true))+'</span></div>').join('')+'</details></div>')
      const from=$('#hFrom'),to=$('#hTo'),kind=$('#hKind'),term=$('#hTerm'),hours=$('#hTrail')
      for(const el of [from,to]){el.min=idx.days[0].day;el.max=day(last)}
      from.value=config.from;to.value=config.to;kind.value=config.kind;term.value=config.term;hours.value=config.trail
      const dates=()=>[mid(from.value),mid(to.value)+D]
      const area=()=>MON.areas.find(a=>a.id===$('#hArea')?.value)
      const match=e=>(!kind.value||kind.value===e.category)&&(!term.value.trim()||e.q.includes(term.value.trim().toLowerCase()))
      const count=d=>!d?0:kind.value?d.counts[kind.value]||0:d.count
      let revision=0
      function update(){
        revision++
        config={area:area()?.id,from:from.value,to:to.value,kind:kind.value,term:term.value,trail:+hours.value}
        const [a,b]=dates(),batch=idx.days.filter(d=>mid(d.day)>=a&&mid(d.day)<b)
        const peak=Math.max(1,...strip.map(d=>count(meta.get(d))))
        set('#dayBars',strip.map(d=>{
          const n=count(meta.get(d))
          return '<button class="'+(d>=from.value&&d<=to.value?'inside':'')+'" data-day="'+d+'" title="'+d+' · '+num(n)+' reports" aria-label="'+d+' · '+num(n)+'"><i style="height:'+Math.max(2,Math.log1p(n)*100/Math.log1p(peak))+'%"></i></button>'
        }).join(''))
        $$('[data-day]').forEach(el=>el.onclick=()=>{from.value=to.value=el.dataset.day;update()})
        $('#hInfo').textContent=b>a?num(batch.reduce((n,d)=>n+count(d),0))+' reports before text and area filters · '+batch.filter(d=>count(d)).length+' of '+Math.round((b-a)/D)+' days represented':'Select a valid date range'
        set('#hResult','')
      }
      for(const el of [from,to,kind,term,hours,$('#hArea')].filter(Boolean))el.oninput=update
      $$('[data-days]').forEach(el=>el.onclick=()=>{to.value=day(last);from.value=el.dataset.days==='all'?idx.days[0].day:day(last-(+el.dataset.days-1)*D);update()})
      update()
      async function run(action){
        const [a,b]=dates(),out=$('#hResult'),rev=++revision
        if(!(a<b))return
        const busy=(i,n)=>{if(rev===revision)out.textContent='Verifying '+i+' / '+n+' dates…'}
        try{
          const watch=area(),inside=Patterns.region(watch),kinds=kind.value?[kind.value]:null
          const data=(await rows(a,b,busy,kinds)).filter(match).filter(inside)
          if(rev!==revision||!out.isConnected)return
          if(action==='compare'){
            const prev=(await rows(a-(b-a),a,busy,kinds)).filter(match).filter(inside)
            if(rev!==revision||!out.isConnected)return
            const datesIn=l=>new Set(l.map(e=>day(e.ts))).size
            out.innerHTML='<div class="hLine"><b>Previous · '+day(2*a-b)+' to '+day(a-1)+'</b><span>'+num(prev.length)+' reports · '+datesIn(prev)+' dates</span></div><div class="hLine"><b>Selected · '+day(a)+' to '+day(b-1)+'</b><span>'+num(data.length)+' reports · '+datesIn(data)+' dates</span></div><div class="hCompare">'+layers.map(l=>{
              const n=data.filter(e=>e.k===layers.indexOf(l)).length,m=prev.filter(e=>e.k===layers.indexOf(l)).length
              return n||m?'<div class="hLine"><span>'+l.name+'</span><b>'+num(m)+' → '+num(n)+'</b></div>':''
            }).join('')+'</div><p class="note">Counts reflect available reports. Coverage can differ between periods.</p>'
            out.scrollIntoView({block:'nearest'});return
          }
          if(!data.length){out.textContent='No matching reports. Try another period or keyword.';return}
          if(action==='export'){saveJSON(data);out.textContent=num(data.length)+' reports exported';return}
          const end=Math.min(b,idx.created+1)
          const stop=Math.max(data[0].ts+.01,end)
          start(data,a,stop,+hours.value,watch?{...watch,zoom:MON.zoomFor(watch.km)}:null,action==='play')
        }catch(e){out.textContent='History request stopped. '+e.message+' · Retry after checking the history files.'}
      }
      for(const action of ['Play','Map','Compare','Export'])$('#h'+action).onclick=()=>run(action.toLowerCase())
    }).catch(()=>{if(v===token&&$('#body .chronicle:not(.mDesk)'))set('#body','History files unavailable. Live and Archive remain available.')})
  }
  return {get active(){return active},layers,open,leave,rows,start,day,mid,getIndex,sync,inTrail,tracks,label}
})()
