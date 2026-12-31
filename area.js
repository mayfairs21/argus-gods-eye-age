'use strict'
;(()=>{
  const $=id=>document.getElementById(id),A=AreaCore,D=AreaData,V=AreaReport,T=turf
  const {esc,num}=V
  let archive,db,zone,report,county,draft=null,hover,focus,timer,epoch=0,results={},busy=false,demo=false
  const map=RecoveryMap($('surface'),()=>{hover=null},click)
  map.dates=['2019-07-12','2025-07-12']
  map.overlay=overlay
  const tools=document.querySelector('.topmap')
  const aside=document.querySelector('aside')
  function say(s){
    $('message').textContent=s;$('message').hidden=false
    clearTimeout(timer);timer=setTimeout(()=>$('message').hidden=true,5500)
  }
  function dialog(content){$('content').innerHTML=content;$('dialog').showModal()}
  function peek(rec){
    focus=rec;$('peek').hidden=!rec
    if(rec){
      $('peek').innerHTML='<button id="dismiss" aria-label="Close">×</button>'+V.item(rec)
      $('dismiss').onclick=()=>peek(null)
    }
    map.paint()
  }
  function fit(){
    if(zone)map.fit(T.bbox(zone),19)
  }
  function overlay(ctx,{xy,path,box,picks}){
    const trace=(g,color,width,fill)=>{
      ctx.beginPath();path(ctx,g)
      if(fill){ctx.fillStyle=fill;ctx.fill('evenodd')}
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
    }
    function mark(r,selected=false){
      if(!Recovery.overlap(r.box,box))return
      const g=r.geometry,col=selected?'#ffffff':V.color(r.kind)
      if(g.type==='Point'){
        const [x,y]=xy(g.coordinates),rad=selected?8:map.z>12?6:4
        ctx.beginPath();ctx.arc(x,y,rad+3,0,Math.PI*2);ctx.fillStyle=col+'35';ctx.fill()
        ctx.beginPath();ctx.arc(x,y,rad,0,Math.PI*2);ctx.fillStyle=col;ctx.fill()
        ctx.strokeStyle='#08131e';ctx.lineWidth=1.5;ctx.stroke()
        picks.push({x,y,f:r})
      }else trace(g,col,selected?4:g.type.includes('Line')?2:1,col+(selected?'52':g.type.includes('Line')?'00':r.kind==='population'?'0a':'23'))
    }
    if(!draft&&report){
      for(const r of report.matches)if(r.geometry.type!=='Point')mark(r)
      trace(zone.geometry,'#071f2c',5,'#41eeb515')
      trace(zone.geometry,'#72f6ce',2.5)
      for(const r of report.matches)if(r.geometry.type==='Point')mark(r)
      if(focus)mark(focus,true)
    }else if(draft){
      const pts=hover?[...draft,hover]:draft
      if(pts.length>1){
        trace({type:'LineString',coordinates:pts},'#ffd283',2.4,'#ffce7524')
        if(pts.length>2){
          ctx.setLineDash([5,5]);trace({type:'LineString',coordinates:[pts.at(-1),pts[0]]},'#ffd283',1.6);ctx.setLineDash([])
        }
      }
      draft.forEach((p,i)=>{
        ctx.beginPath();ctx.arc(...xy(p),i===0?7:4,0,Math.PI*2)
        ctx.fillStyle=i===0?'#62ffda':'#ffdb8e';ctx.fill()
        ctx.lineWidth=2;ctx.strokeStyle='#0c1620';ctx.stroke()
      })
    }
  }
  function updateDraw(){
    const active=!!draft
    $('draw').hidden=active
    for(const k of ['undo','finish','cancel','hint'])$(k).hidden=!active
    $('surface').style.cursor=active?'crosshair':'grab'
    $('undo').disabled=!draft?.length
    $('finish').disabled=!(draft?.length>=3)
    $('legend').hidden=active||!report
    $('online').disabled=demo||active||busy||!zone
    $('tools').hidden=active||!report
    if(active){
      $('hint').textContent=draft.length+' corners · '+(draft.length<3?'Click to add points. Drag to pan.':'Click the first corner or finish above.')
      $('panel').innerHTML='<div class="eye">Area intelligence / Draw</div><h1>Outline the study area</h1><p>Place corners around the property, neighborhood or corridor. Zoom for more detail and drag to move. Close the shape with the first corner or press Enter.</p><p>Backspace removes the last corner. Escape cancels. Use Streets or US aerial for online context.</p>'+
        (draft.length>=3?'<div class="money">'+num(T.area(T.polygon([[...draft,draft[0]]]))/4046.8564,3)+' acres · draft</div>':'')
    }
    map.paint()
  }
  function draw(){
    if(!db)return
    peek(null);draft=[];hover=null;updateDraw();aside.scrollTop=0;$('surface').focus()
  }
  function click(pt,rec){
    if(!db)return
    if(!draft){
      if(!rec&&report)rec=report.matches.find(r=>/Polygon/.test(r.geometry.type)&&T.booleanPointInPolygon(pt,r.geometry))
      return peek(rec)
    }
    if(!Plan.coord(pt))return say('Click within the world map.')
    if(draft.length>=3){
      const px=40075000*Math.cos(pt[1]*Math.PI/180)/(256*2**map.z)
      if(T.distance(pt,draft[0])*1000<px*10)return finish()
    }
    if(!draft.length||T.distance(pt,draft.at(-1))>.00001)draft.push(pt)
    hover=null;updateDraw()
  }
  function finish(){
    if(!draft||draft.length<3)return
    try{select(A.boundary(T.polygon([[...draft,draft[0]]])),'Custom study area')}
    catch(e){say(e.message)}
  }
  function cancel(){draft=null;hover=null;updateDraw();render()}
  function render(){
    if(draft)return
    if(!zone){
      $('panel').innerHTML='<div class="eye">Area intelligence</div><h1>Choose a study area</h1><p>Draw a polygon, open a GeoJSON boundary or select a county.</p>'
      return
    }
    const data=D.combine(db,results)
    const d=A.summarize(zone,data,$('purpose').value)
    d.name=$('name').value.trim()||'Study area'
    d.exercise=demo
    report=d
    $('panel').innerHTML=V.render(d)
    if(!demo)AtlasReport81.mount($('panel'),zone,d)
    $('legend').innerHTML='<span><i class="dot" style="background:#72f6ce"></i>Boundary</span>'+V.groups.filter(g=>g[2].some(k=>d.counts[k])).map(([s,c])=>'<span><i class="dot" style="background:'+c+'"></i>'+s+'</span>').join('')
    map.osm=!!results.osm?.items
    updateDraw()
    aside.scrollTop=0
  }
  function select(z,name,zoom=true){
    epoch++;results={};busy=false;$('online').textContent='Add public layers'
    zone=z;draft=null;hover=null;peek(null)
    $('name').value=name||'Study area'
    render()
    if(zoom)fit()
  }
  function choose(c,full){
    if(!c)return say('Select a county or enter a five-digit FIPS code.')
    county=c;map.county=c.name;$('place').value=c.name
    if(full)select(A.countyShape(c),c.name)
    else{map.fit(c.box);say('View moved. Draw a new area or choose Use county.')}
  }
  function locate(full=false){
    const q=$('place').value.toLowerCase().trim()
    const c=db.counties.find(r=>r.id===q||r.name.toLowerCase()===q)
    if(c)return choose(c,full)
    const a=q.split(',').map(x=>x.trim()?Number(x):NaN).reverse()
    if(!full&&a.length===2&&Plan.coord(a)){map.jump(a,15);return}
    say('Choose a county from the list or enter a five-digit FIPS code.')
  }
  function download(geometry){
    if(!report)return
    const a=document.createElement('a')
    const payload=geometry?{...zone,properties:{name:report.name,exercise:demo}}:report
    a.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:geometry?'application/geo+json':'application/json'}))
    a.download=(demo?'EXERCISE-':'')+(report.name.replace(/[^a-z0-9_-]+/gi,'-').slice(0,75)||'Area')+(geometry?'.geojson':'-Omniscope-8.6.3.json')
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  function online(){
    dialog('<h2>Public layers</h2><p>These optional queries send the bounding rectangle of this study area to the listed providers. The report clips the results to your polygon. Choose a small area for detailed layers. Larger requests may be rejected.</p>'+
      Object.entries(D.online).map(([k,label])=>'<label><input type="checkbox" value="'+k+'" '+(['bridge','road','flood','wetland','population'].includes(k)?'checked':'')+'> '+label+
        (results[k]?.items?' · '+results[k].items.length+' retrieved':'')+'</label>').join('')+
      '<p>Each run replaces previous online results. Public and local records can describe the same asset.</p><div class="bar"><button class="primary" id="fetch">Update report</button><button id="reset">Remove online data</button></div>')
    $('reset').onclick=()=>{$('dialog').close();results={};peek(null);render()}
    $('fetch').onclick=async()=>{
      const keys=[...$('content').querySelectorAll('input:checked')].map(e=>e.value)
      if(!keys.length)return
      $('dialog').close()
      const run=++epoch,b=T.bbox(zone),batch={}
      busy=true;$('online').disabled=true
      let left=keys.length
      $('online').textContent='Loading '+left+' layers…'
      await Promise.all(keys.map(async k=>{
        try{batch[k]=await D.request(k,b)}catch(e){batch[k]={error:e.message}}
        if(run===epoch)$('online').textContent='Loading '+(--left)+' layers…'
      }))
      if(run!==epoch)return
      busy=false;$('online').textContent='Add public layers';results=batch;peek(null)
      render();updateDraw()
      const failed=keys.filter(k=>batch[k].error)
      say(failed.length?failed.length+' layers unavailable. See Data quality.':'Report updated with requested layers.')
    }
  }
  function exercise(on){
    demo=on
    $('demo').textContent=demo?'Exit exercise':'Try exercise'
    $('demo').classList.toggle('gold',demo)
    if(on){
      const p=PlanData.exercise(),r=RecoveryData.exercise(1798479152)
      const items=[...p.assets.map(x=>A.record(x)),...['land','projects','sites','capital'].flatMap(k=>p[k].map(x=>A.record(x,({projects:'project',sites:'site'})[k]||k))),
        ...r.features.map(f=>A.record(f.properties,f.properties.kind==='flood'?'inundation':f.properties.kind,f.geometry))]
      db={items,unlocated:[],markets:p.markets,counties:archive.counties,errors:[],sources:[{name:'Fictional Planning and Recovery exercises',path:'Training only',rows:items.length}]}
      select(T.bboxPolygon([-86.462,36.383,-86.439,36.397]),'Gallatin training area')
    }else{
      db=archive
      if(county)choose(county,true)
      else draw()
    }
  }
  $('surface').addEventListener('pointermove',e=>{
    if(!draft||e.buttons||e.pointerType==='touch')return
    const r=$('surface').getBoundingClientRect()
    hover=map.ll(e.clientX-r.left,e.clientY-r.top);map.paint()
  })
  $('surface').addEventListener('pointerleave',()=>{hover=null;map.paint()})
  $('draw').onclick=draw;$('finish').onclick=finish;$('cancel').onclick=cancel
  $('undo').onclick=()=>{draft.pop();updateDraw()}
  document.addEventListener('keydown',e=>{
    if(!draft||$('dialog').open||/INPUT|SELECT|BUTTON/.test(e.target.tagName))return
    if(['Enter','Escape','Backspace'].includes(e.key)){
      e.preventDefault()
      if(e.key==='Enter')finish()
      else if(e.key==='Escape')cancel()
      else $('undo').click()
    }
  })
  $('place').onfocus=e=>e.target.select()
  $('place').onchange=()=>locate()
  $('county').onclick=()=>locate(true)
  $('home').onclick=()=>county&&map.fit(county.box)
  $('fit').onclick=fit
  $('purpose').onchange=()=>render()
  $('name').oninput=()=>{report.name=$('name').value.trim()||'Study area';$('heading').textContent=report.name}
  $('panel').onclick=e=>{
    const b=e.target.closest('[data-view]')
    if(!b)return
    const r=[...report.matches,...report.near][+b.dataset.view]
    if(r.geometry.type==='Point')map.jump(r.geometry.coordinates,15)
    else map.fit(r.box,18)
    peek(r)
    if(innerWidth<=850)$('map').scrollIntoView()
  }
  $('geo').onclick=()=>download(true);$('export').onclick=()=>download(false)
  $('print').onclick=()=>{peek(null);fit();requestAnimationFrame(()=>requestAnimationFrame(()=>window.print()))}
  let closed=[]
  window.onbeforeprint=()=>{closed=[...$('panel').querySelectorAll('details:not([open])')];for(const el of closed)el.open=true}
  window.onafterprint=()=>{for(const el of closed)el.open=false}
  $('import').onclick=()=>$('file').click()
  $('file').onchange=async e=>{
    const f=e.target.files[0];e.target.value='';if(!f)return
    try{
      let obj=JSON.parse(await f.text())
      if(obj.type==='FeatureCollection'&&obj.features.length===1)obj=obj.features[0]
      const z=A.boundary(obj.boundary||obj)
      select(z,obj.properties?.name||obj.name||f.name)
    }catch(e){say('Boundary rejected • '+e.message)}
  }
  $('demo').onclick=()=>exercise(!demo)
  $('online').onclick=online
  $('close').onclick=()=>$('dialog').close()
  $('help').onclick=()=>dialog('<h2>Area Intelligence Report</h2><p>Start with a county name or five-digit FIPS, or enter latitude, longitude. Moving the map preserves the existing report. Choose Use county to analyze the whole county.</p><p>Draw area starts a new outline. Place corners, then choose Finish report. Trace both sides of a proposed corridor. GeoJSON accepts one Polygon or MultiPolygon in longitude, latitude order.</p><p>The report reads published data and valid Planning and Recovery records saved in this browser. Reload after adding records. The exercise uses fictional data.</p><p>Night atlas uses local files. Online maps and layers reveal the view to providers. The JSON export includes local evidence. Review before sharing. Print expands every record.</p>')
  async function start(){
    archive=db=await D.load()
    map.land=db.land;map.counties=db.counties.map(c=>c.row);map.towns=db.towns
    $('counties').innerHTML=db.counties.map(c=>'<option value="'+esc(c.name)+'">'+esc(c.id)+'</option>').join('')
    tools.inert=false;$('context').inert=false
    const q=new URLSearchParams(location.search)
    county=db.counties.find(c=>c.id===(q.get('county')||'47165'))
    if(county){map.county=county.name;$('place').value=county.name}
    if(q.get('from')==='recovery')$('purpose').value='recovery'
    if(q.has('exercise')){exercise(true);return}
    if(q.has('boundary')){
      try{
        const key='omniscope.area.'+q.get('boundary'),obj=JSON.parse(sessionStorage.getItem(key))
        if(!obj)throw Error('The boundary is no longer available in this tab.')
        select(A.boundary(obj.zone),obj.name)
        return
      }catch(e){say(e.message);draw();return}
    }
    if(q.has('lon')&&q.has('lat')&&Plan.coord([+q.get('lon'),+q.get('lat')])){
      map.jump([+q.get('lon'),+q.get('lat')],Number(q.get('z'))||11)
      draw()
    }else if(county)choose(county,true)
    else{draw();say('County unavailable. Draw an outline or import a boundary.')}
  }
  start().catch(e=>{$('panel').textContent='Unable to open the report. '+e.message;console.error(e)})
})()
