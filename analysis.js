'use strict'
const MON=(()=>{
  const D=86400, areas=read('areas5',[]), seen=new Map(read('seen5',[]))
  let graph=null,draft=null, focus=null, timer, matches=new Map(), scope='', latest, tab='links'
  const actions=(id,title)=>'<button type="button" id="'+id+'">'+title+'</button>'
  const kinds={all:'All mapped feeds',weather:'Weather & marine alerts',quake:'Earthquakes',water:'River stations',fire:'Fires'}
  const liveMatch=(a)=>{
    const test=Patterns.region(a)
    return e=>e.severity>=a.minimum&&({all:true,weather:['marine_alert','weather_alert'].includes(e.category),quake:e.category==='earthquake',water:e.category.startsWith('river_'),fire:['prescribed_fire','fire_report'].includes(e.category)})[a.kind]&&test(e)
  }
  const key=(a,e)=>[a.id,e.id,e.ts,e.severity,e.lat,e.lon].join('|')
  function check(){
    const t=instant()
    matches=new Map()
    for(const [k,ts] of seen)if(ts<t-D)seen.delete(k)
    let unread=0
    if(areas.length){
      const items=keysFor('map').flatMap(k=>product(k)||[]).filter(e=>e.ts>t-D&&e.ts<=t&&(!e.props.expires||stampUTC(e.props.expires)>t)).sort((a,b)=>b.ts-a.ts)
      for(const a of areas){
        const found=a.paused?[]:items.filter(liveMatch(a))
        matches.set(a.id,found)
        unread+=found.filter(e=>!seen.has(key(a,e))).length
      }
    }
    $('#matches5').hidden=!unread
    $('#matches5').textContent=num(unread)
    $('#matches5').title='Unreviewed matches across active watch areas'
    if($('#mRefresh'))$('#mRefresh').textContent='Refresh · '+num(unread)+' unread'
  }
  function schedule(){clearTimeout(timer);if(areas.length)timer=setTimeout(check,450)}
  function reset(){
    graph=null;$('#graph5').hidden=true;$('#histEdit').hidden=false;focus=null;$('#clearArea').hidden=true
    if(draft)stopDrawing()
  }
  $('#clearArea').onclick=()=>{reset();refresh();draw()}
  function stopDrawing(){draft=null;document.body.classList.remove('drawing');$('#drawTools').hidden=true;drawPoints()}
  function draw(){
    if(graph&&HIST.active){
      const nodes=new Map(visible.map(e=>[e.id,e]))
      ctx.save();ctx.lineWidth=1.4;ctx.setLineDash([5,4]);ctx.globalAlpha=.64
      let count=0
      for(const link of graph){
        const a=nodes.get(link.storm),b=nodes.get(link.related)
        if(!a||!b)continue
        const [x,y,z]=proj(a.lat,a.lon),[u,v,w]=proj(b.lat,b.lon)
        if(z<=0||w<=0||flat&&Math.abs(x-u)>world/2)continue
        ctx.strokeStyle=HIST.layers[b.k].c
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();count++
      }
      ctx.restore()
      const label=num(count)+' pairs'
      if($('#graph5').textContent!==label)$('#graph5').textContent=label
    }
    if(!areas.length&&!draft)return
    ctx.save();ctx.lineWidth=2
    function outline(points,building){
      ctx.strokeStyle=building?'#ffcf73':'#6cf8cb'
      ctx.setLineDash(building?[]:[6,4]);ctx.beginPath()
      let last
      for(const [lng,lt] of points){
        const [x,y,z]=proj(lt,lng)
        if(z<=0){last=null;continue}
        if(last==null||(flat&&Math.abs(last-x)>world/2))ctx.moveTo(x,y)
        else ctx.lineTo(x,y)
        last=x
        if(building){ctx.fillStyle='#ffcf73';ctx.fillRect(x-4,y-4,8,8)}
      }
      ctx.stroke()
    }
    for(const a of areas)if(!a.paused)outline(a.path||(a.path=Patterns.shape(a).geometry.coordinates[0]))
    if(draft)outline(draft.ring,true)
    ctx.restore()
  }
  function redraw(){$('#pointCount').textContent=draft.ring.length+' points · tap map';drawPoints()}
  function takePoint(x,y){
    if(!draft)return false
    const xy=inverse(x,y)
    if(xy&&Math.abs(xy[0])<85){draft.ring.push([xy[1],xy[0]]);redraw()}
    return true
  }
  function persist(){
    write('areas5',areas.map(({path,...a})=>a))
    check();drawPoints();open('watch')
  }
  $('#cancelArea').onclick=()=>{stopDrawing();open('watch')}
  $('#undoArea').onclick=()=>{draft.ring.pop();redraw()}
  function sendArea(a){
    if(a.ring&&a.ring.length<3)return notice('Add at least three points')
    try{
      const zone=Patterns.shape(a),box=turf.bbox(zone)
      if(box[2]-box[0]>=180||turf.kinks(zone).features.length||turf.area(zone)<1)return notice('Draw a simple outline without crossings or the date line')
      sessionStorage.setItem('omniscope.area.watch',JSON.stringify({zone,name:a.name}))
      location.href='area.html?boundary=watch'
    }catch{notice('Cannot transfer this area. Check the shape and browser storage.')}
  }
  $('#reportDraft').onclick=()=>sendArea(draft)
  $('#endArea').onclick=()=>{
    const a=draft
    if(a.ring.length<3)return notice('Add at least three points')
    const shape=Patterns.shape(a),[w,s,e,n]=turf.bbox(shape)
    if(e-w>=180||turf.kinks(shape).features.length||turf.area(shape)<1)return notice('Draw a simple area without crossing edges or the date line')
    a.lon=(w+e)/2;a.lat=(s+n)/2;a.km=distance(a,{lon:e,lat:n})
    stopDrawing();areas.push(a);persist()
  }
  function watches(){
    check()
    const centers=[[lat,lon,'Map center'],[36.3884,-86.4467,'Gallatin, TN'],[36.7959,-89.9579,'Dexter, MO']]
    const found=areas.reduce((n,a)=>n+matches.get(a.id).length,0)
    set('#mOut','<div class="mHead"><b>'+num(found)+' live matches</b>'+actions('mRefresh','Refresh')+actions('mSeen','Mark listed areas read')+'</div>'+
      '<p>Last 24 hours of enabled live map feeds. Matches count once per area. Checks run here while the tab is active. A polygon can intersect an alert even if its center falls outside. Zone reference points can miss affected places.</p>'+
      areas.map((a,i)=>{
        const records=matches.get(a.id),count=records.filter(e=>!seen.has(key(a,e))).length
        return '<section class="mWatch"><div class="mHead"><b>'+esc(a.name)+'</b><span>'+(a.paused?'Paused':num(records.length)+' matches · '+num(count)+' new')+'</span></div><p>'+esc(kinds[a.kind])+' · '+(a.ring?a.ring.length+' vertices':a.km+' km radius')+' · '+coord(a.lat,a.lon)+' · priority ≥ '+a.minimum+'</p><div class="mHead">'+
          (records.length?actions('read'+i,'Review'):'')+(a.paused?'':actions('view'+i,'Live map'))+actions('study'+i,'Area report')+actions('look'+i,'Analyze history')+actions('pause'+i,a.paused?'Resume':'Pause')+actions('del'+i,'Remove')+'</div></section>'
      }).join('')+
      '<section class="mWatch"><b>New watch area</b><div class="mForm"><label>Name<input id="aName" maxlength="55" placeholder="Area name"></label><label>Center<select id="aCenter">'+centers.map((a,i)=>'<option value="'+i+'">'+a[2]+'</option>').join('')+'</select></label><label>Radius in km<input type="number" id="aRadius" min="1" max="2000" value="60"></label><label>Live feed<select id="aKind">'+Object.entries(kinds).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><label>Min. priority<select id="aMin">'+[0,3,5,7,9].map(v=>'<option>'+v+'</option>').join('')+'</select></label></div><div class="mHead">'+actions('aCircle','Save circle')+actions('aDraw','Draw polygon')+(areas.length?actions('aExport','Export GeoJSON'):'')+'</div><p>Draw uses the current map. Pan or zoom as needed. Your areas and review status stay in this browser.</p></section>')
    const snapshot=new Map(matches)
    function mark(a){snapshot.get(a.id).forEach(e=>seen.set(key(a,e),e.ts));write('seen5',[...seen]);check()}
    $('#mRefresh').onclick=watches
    $('#mSeen').onclick=()=>{areas.forEach(mark);watches()}
    areas.forEach((a,i)=>{
      const list=snapshot.get(a.id)
      if(list.length)$('#read'+i).onclick=()=>{
        for(const e of list)if(e.k==null)bindEvent(e)
        evidence({name:a.name,records:list},()=>open('watch'),a,()=>mark(a))
      }
      if(!a.paused)$('#view'+i).onclick=()=>{
        closePanel();changeMode(true,true)
        focus=liveMatch(a)
        $('#clearArea').hidden=false;$('#clearArea').textContent='× Clear area · '+a.name
        publicTypes.forEach(t=>t.on=t!==gaugesLive || !!extraOn.gauges);refresh();fly(a.lat,a.lon,zoomFor(a.km),a.name)
      }
      $('#study'+i).onclick=()=>sendArea(a)
      $('#look'+i).onclick=()=>{scope=a.id;open('links')}
      $('#pause'+i).onclick=()=>{a.paused=!a.paused;reset();refresh();persist()}
      $('#del'+i).onclick=()=>{if(confirm('Remove '+a.name+'?')){if(scope===a.id)scope='';areas.splice(i,1);reset();refresh();persist()}}
    })
    if(areas.length)$('#aExport').onclick=()=>{
      const features=areas.map(({path,ring,...a},i)=>({...Patterns.shape(areas[i]),properties:a}))
      download(turf.featureCollection(features),'Omniscope-areas.geojson')
    }
    function add(polygon){
      const [y,x,title]=centers[+$('#aCenter').value],km=+$('#aRadius').value
      const name=$('#aName').value.trim()||(polygon?'Polygon '+(areas.length+1):title)
      const a={lat:y,lon:x,km,name,kind:$('#aKind').value,minimum:+$('#aMin').value,id:Date.now().toString(36)}
      if(polygon){
        closePanel();reset();if(HIST.active)$('#exitTime').click()
        AGE4.rotate(false)
        if(compact()){collapse('Left',true);collapse('Right',true)}
        draft={...a,ring:[]};$('#drawTools').hidden=false;document.body.classList.add('drawing');redraw()
      }else{
        if(!(km>=1&&km<=2000)||Math.abs(x)+km/(111*Math.max(.01,Math.cos(y*R)))>=180||Math.abs(y)+km/111>85)return notice('Choose 1–2,000 km away from the poles and date line')
        areas.push(a);persist()
      }
    }
    $('#aCircle').onclick=()=>add(false);$('#aDraw').onclick=()=>add(true)
  }
  function download(value,name){
    const el=document.createElement('a')
    el.href=URL.createObjectURL(new Blob([JSON.stringify(value)],{type:'application/json'}));el.download=name;el.click()
    setTimeout(()=>URL.revokeObjectURL(el.href),2000)
  }
  const zoomFor=km=>Math.max(3,Math.min(13,Math.log2(17000/Math.max(1,km))))
  function pages(target,list,render,per=10,offset=0){
    function showPage(i){
      const root=$(target)
      root.innerHTML=list.slice(i,i+per).map((e,j)=>render(e,i+j)).join('')+(list.length>per?'<div class="mHead bottom"><button class="prev" '+(i?'':'disabled')+'>Previous</button><span>'+num(i+1)+'–'+num(Math.min(i+per,list.length))+' / '+num(list.length)+'</span><button class="next" '+(i+per>=list.length?'disabled':'')+'>Next</button></div>':'')
      if(list.length>per){
        root.querySelector('.prev').onclick=()=>{showPage(i-per);root.scrollIntoView({block:'start'})}
        root.querySelector('.next').onclick=()=>{showPage(i+per);root.scrollIntoView({block:'start'})}
      }
      root.dataset.offset=i
    }
    showPage(offset)
  }
  function spark(g){
    const max=Math.max(...g.values)
    return '<span class="mBars" aria-label="15 daily totals">'+g.values.map((n,i)=>'<i title="'+HIST.day(g.t-(14-i)*D)+' · '+num(n)+'" style="height:'+Math.max(2,100*n/max)+'%"></i>').join('')+'</span>'
  }
  function caption(g){
    return g.links?'Storm reports + '+g.types.map(HIST.label).join(' + ')+' · '+num(g.links.length)+' pairs':
      g.values?HIST.day(g.t)+' · '+HIST.label(g.k)+' · daily average '+g.mean.toFixed(1)+' · threshold '+g.limit.toFixed(1):'Enabled map feeds · last 24 hours'
  }
  function evidence(g,back,watch,mark,offset=0){
    const records=g.records, id=new Map(records.map(e=>[e.id,e]))
    const first=records.at(-1),last=records[0],start=g.t??first.ts,stop=g.t?g.t+D:last.ts+1
    const byId=k=>esc(id.get(k).title)
    show(g.name,'<div class="mDesk"><div class="mHead">'+actions('mBack','← Results')+'<b>'+num(records.length)+' observations</b>'+
      (watch?actions('mMark','Mark area read'):actions('mReplay','Replay')+actions('mShow','Map group'))+actions('mData','Export JSON')+'</div><p>'+esc(caption(g))+'</p><p>'+esc(both(first.ts,true))+' → '+esc(both(last.ts,true))+'</p>'+
      (g.values?'<div class="mHistory">'+spark(g)+'<p>14 prior UTC days and the selected day<br>'+g.values.map(num).join(' · ')+'</p></div>':'')+
      (g.links?'<details><summary>Inspect pairs · offsets from each storm report</summary><div id="mPairs"></div></details>':'')+
      '<div id="mRows"></div></div>',true)
    if(g.links)pages('#mPairs',g.links,l=>'<div class="mPair">'+byId(l.storm)+' → '+byId(l.related)+'<br><strong>'+(l.km==null?'Inside alert polygon':l.km.toFixed(1)+' km')+' · '+(l.seconds>=0?'+':'')+(l.seconds/60).toFixed(1)+' min</strong></div>',5)
    pages('#mRows',records,(e,i)=>item(e).replace('data-id=', 'data-row="'+i+'" data-key='),12,offset)
    $('#mRows').onclick=e=>{
      const r=e.target.closest('[data-row]')
      if(!r)return
      e.stopPropagation()
      const pos=+$('#mRows').dataset.offset
      detail(records[+r.dataset.row],()=>evidence(g,back,watch,mark,pos))
    }
    $('#mBack').onclick=back
    $('#mData').onclick=()=>download({...g,records:records.map(({q,k,rec,...e})=>e)},'Omniscope-evidence-'+HIST.day(start)+'.json')
    if(watch){$('#mMark').onclick=()=>{mark();back()};return}
    function map(play){
      const points=records.filter(e=>Number.isFinite(e.lon)&&Number.isFinite(e.lat))
      const center={lat:0,lon:0,name:g.name}
      for(const p of points){center.lat+=p.lat/points.length;center.lon+=p.lon/points.length}
      let km=30
      for(const p of points)km=Math.max(km,distance(p,center))
      center.zoom=zoomFor(km)
      HIST.start(records,start,stop,0,center,play)
      if(g.links){
        graph=g.links;$('#histEdit').hidden=true;$('#graph5').hidden=false
        $('#graph5').title='Dashed lines link candidate pairs. Open evidence.'
        $('#graph5').onclick=()=>evidence(g,back)
        drawPoints()
      }
    }
    $('#mShow').onclick=()=>map(false)
    $('#mReplay').onclick=()=>map(true)
  }
  async function open(mode=tab,offset=0){
    if(!ready)return notice('Wait for Omniscope to finish loading')
    if(draft)stopDrawing()
    tab=mode
    show('Analysis · Omniscope 7.1','<div class="mDesk chronicle"><div class="mHead mTabs">'+
      [['links','Connections'],['counts','Anomalies'],['watch','Watch areas']].map(([k,name])=>'<button data-tab5="'+k+'" aria-pressed="'+(tab===k)+'">'+name+'</button>').join('')+
      (tab==='watch'?'':'<select aria-label="History area" id="mScope"><option value="">All locations</option>'+areas.map(a=>'<option value="'+esc(a.id)+'" '+(a.id===scope?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select>')+
      '</div><div id="mOut">Checking history…</div></div>',true)
    $$('[data-tab5]').forEach(b=>b.onclick=()=>open(b.dataset.tab5))
    if(mode==='watch')return watches()
    $('#mScope').onchange=e=>{scope=e.target.value;open(mode)}
    const out=$('#mOut'),key=scope,links=mode==='links'
    try{
      const idx=await HIST.getIndex(),end=idx.created
      if(!out.isConnected)return
      if(latest?.idx!==idx||latest.key!==key)latest={idx,key}
      if(!latest[mode]){
        const a=areas.find(a=>a.id===key)
        const kinds=links?['storm_report','power_outage','lightning','weather_alert']:['storm_report','earthquake']
        const start=links?end-2*D-10800:Math.floor(end/D)*D-29*D
        const rows=await HIST.rows(start,end+.01,(n,t)=>{out.textContent='Verifying history · '+n+' / '+t+' dates'},kinds)
        if(!out.isConnected)return
        const slice=a?rows.filter(Patterns.region(a)):rows
        latest[mode]=links?Patterns.connect(slice,end):Patterns.anomalies(slice,idx)
      }
      const results=links?latest.links:latest.counts.groups
      const coverage=links?"":Object.entries(latest.counts.eligible).map(([k,arr])=>HIST.label(k)+' · '+arr.length+' eligible days').join(' / ')
      const notes=links?'Storm reports from the 48 hours ending at the recording time. Each pair is within 3 hours and either inside an NWS alert polygon or within 60 km of a lightning or outage record. Grouped by county, marine zone or reported place. Outages use county reference points and snapshot times. Proximity alone cannot establish cause.':
      'Last 15 completed UTC days. Counts are grouped by state or marine sector for coded storm reports and 5° cells for earthquakes. Each flag requires 14 prior covered days, at least five records, more than twice the mean and more than three scaled deviations above it. Volume can reflect reporting patterns. It does not measure danger.'
      out.innerHTML='<div class="mHead mTitle"><b>'+num(results.length)+(links?' connected areas':' unusual counts')+'</b><small>Recorded '+esc(both(end,true))+'</small></div>'+
        '<p>'+notes+'</p>'+(links?'':'<p class="mCover">'+coverage+'</p>')+
        (results.length?'<div id="mGroups"></div>':'<section class="mWatch">No qualifying results in the available history. Check coverage and the selected area.</section>')
      if(!results.length)return
      pages('#mGroups',results,(g,i)=>'<button class="mResult" data-group5="'+i+'"><span><b>'+esc(g.name)+'</b><small>'+esc(caption(g))+'</small></span>'+(links?'<span class="mDots">'+g.types.map(k=>'<i style="color:'+HIST.layers.find(l=>l.keys.includes(k)).c+'">'+svg(HIST.layers.find(l=>l.keys.includes(k)).icon)+'</i>').join('')+'</span>':spark(g))+'<strong>'+num(g.records.length)+' ›</strong></button>',9,Math.min(offset,Math.floor((results.length-1)/9)*9))
      $('#mGroups').onclick=e=>{
        const b=e.target.closest('[data-group5]')
        if(!b)return
        const pos=+$('#mGroups').dataset.offset
        evidence(results[+b.dataset.group5],()=>open(mode,pos))
      }
    }catch(e){out.textContent='Analysis stopped. '+e.message+' · Check the history files and retry.';console.error(e)}
  }
  return {open,areas,zoomFor,schedule,accept:e=>!focus||focus(e),reset,takePoint,draw}
})()
