'use strict'
// NOAA's summary service combines Atlantic, eastern and central Pacific wallets.
window.Hurricane=(()=>{
 const nhc='https://www.nhc.noaa.gov/', root='https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/'
 const service=root+'NHC_tropical_weather_summary/MapServer',peak=root+'NHC_PeakStormSurge/MapServer'
 const core={active:'Current storms',1:'2-day formation',2:'7-day formation',3:'Development areas',33:'Development motion',5:'Forecast positions',6:'Forecast track',7:'Forecast cone',8:'Coastal watches and warnings',11:'Past track',16:'Advisory wind field'}
 const products={10:'Past positions',12:'Cumulative wind swath',13:'Past wind radii',15:'Forecast wind radii',18:'Earliest reasonable arrival of tropical storm winds',19:'Most likely arrival of tropical storm winds',24:'Potential inundation',28:'Tidal mask',30:'34 kt wind probability',31:'50 kt wind probability',32:'64 kt wind probability',peak:'Peak storm surge'}
 const colors={3:'#ffd374',33:'#ffd374',6:'#6ef5e5',7:'#6ef5e5',8:'#ff6a89',11:'#aebfff',16:'#db98ff'}
 const toggle=$('#hurricane'),count=$('#nhcCount')
 let enabled=false,busy=false,stamp=0,parts={},errors=[],points=[],extra='',generation=0
 let mirror,mirrorTime=0
 let overlay,overlayKey='',timer,legend=[],overlayError=''
 const status=()=>busy?'Checking NOAA…':!stamp?'Not checked':errors.length===Object.keys(core).length?'NOAA unavailable':
  (errors.length?'Partial coverage · ':'')+(parts.active?parts.active.length+' active':'Storm list unavailable')+
  ' · '+(errors.includes('2')?'7-day outlook unavailable':(parts[2]||[]).length+' disturbances')
 const valid=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x)<=180&&Math.abs(y)<=90
 function coord(x){
   if(x==null||x==='')return NaN
   return /[WS]$/i.test(x)?-Math.abs(parseFloat(x)):parseFloat(x)
 }
 function normalize(){
   points=[]
   function point(x,y,title,kind,info,links=[]){
    if(!valid(x,y))return
    const p={lat:y,lon:x,title,kind,info:info.filter(Boolean),links}
    p.atlasClick=()=>inspect(p)
    points.push(p)
   }
   for(const s of parts.active||[]){
    const links=Object.entries(s).filter(([k,v])=>/^https:\/\/(?:[a-z0-9-]+\.)*(?:noaa\.gov|weather\.gov)\//i.test(v?.url||''))
      .map(([k,v])=>linkOut(v.url,k.replace(/[A-Z]/g,c=>' '+c.toLowerCase())))
    point(coord(s.longitudeNumeric??s.longitude),coord(s.latitudeNumeric??s.latitude),[s.classification,s.name||s.id].filter(Boolean).join(' '),'Center',
     [s.id,s.lastUpdate,s.intensity!=null&&s.intensity+' kt sustained',s.pressure>0&&s.pressure+' mb',s.movementDir!=null&&s.movementSpeed!=null&&'Moving '+s.movementDir+'° at '+s.movementSpeed+' kt'],links)
   }
   for(const k of [5,2,1])for(const f of parts[k]||[]){
    if(f.geometry?.type!=='Point')continue
    const [x,y]=f.geometry.coordinates,p=f.properties
    if(k===5){
     const current=Number(p.tau??p.fcstprd)===0
     if(current&&points.some(a=>a.kind==='Center'&&Math.hypot(a.lon-x,a.lat-y)<.1))continue
     point(x,y,[p.stormname,p.dvlbl||p.stormtype,p.datelbl].filter(Boolean).join(' · ')||core[k],current?'Advisory':'Forecast',
      [p.fldatelbl||p.validtime,p.advdate&&'Issued '+p.advdate,p.advisnum&&'Advisory '+p.advisnum,p.maxwind>0&&p.maxwind+' kt sustained',p.gust>0&&p.gust+' kt gusts',p.mslp>0&&p.mslp+' mb'])
    }else{
     if(k===1&&points.some(a=>a.kind==='Outlook'&&a.lon===x&&a.lat===y))continue
     const chance=(t,r)=>t!=null?String(t).replace(/%?$/,'%'):r
     point(x,y,(p.basin||'Tropical')+' disturbance','Outlook',
      [p.prob2day!=null&&'2 days · '+chance(p.prob2day,p.risk2day),p.prob7day!=null&&'7 days · '+chance(p.prob7day,p.risk7day),p.idp_filedate&&new Date(p.idp_filedate).toUTCString()])
    }
   }
 }
 async function getPart(k){
   const url=k==='active'?nhc+'CurrentStorms.json':service+'/'+k+'/query?where=1%3D1&outFields=*&outSR=4326&geometryPrecision=5&f=geojson'
   const local=['localhost','127.0.0.1'].includes(location.hostname)
   let d
   try{d=await fetchOneJSON(local?'/local-feed/nhc'+k:url)}
   catch(err){
    if(local)d=await fetchOneJSON(url)
    else{
     mirror??=fetchOneJSON('atlas/hurricane.json')
     const archive=await mirror,age=Date.now()/1000-archive.checked
     if(!(age>=-120&&age<=2700)||!archive.products?.[k])throw err
     d=archive.products[k];mirrorTime=archive.checked
    }
   }
   const rows=k==='active'?d.activeStorms:d.features
   if(!Array.isArray(rows)||d.error||d.exceededTransferLimit||d.properties?.exceededTransferLimit)throw Error(k)
   if(k!=='active')for(const f of rows)f.properties=Object.fromEntries(Object.entries(f.properties||{}).map(([a,b])=>[a.toLowerCase(),b]))
   return rows
 }
 function update(){
   count.textContent=busy?'Loading…':!enabled?'NOAA':errors.length===Object.keys(core).length?'Offline':(errors.length?'Partial':parts.active.length+' active')
   toggle.title='Hurricane · '+status()
   if($('#nhcPane'))render()
   drawPoints()
 }
 async function refreshData(){
   if(busy)return
   busy=true;mirror=null;mirrorTime=0;update()
   const keys=Object.keys(core),results=await Promise.allSettled(keys.map(getPart))
   parts={};errors=[]
   results.forEach((r,i)=>{if(r.status==='fulfilled')parts[keys[i]]=r.value;else errors.push(keys[i])})
   stamp=Date.now();busy=false;normalize();resetOverlay();update()
   if(enabled)notice('Hurricane · '+status())
 }
 function setOn(v){
   enabled=v;toggle.setAttribute('aria-checked',String(v))
   if(!v)resetOverlay()
   if(v&&Date.now()-stamp>60000)refreshData()
   update()
 }
 toggle.onclick=()=>setOn(!enabled)
 $('#nhcDesk').onclick=()=>open()
 function poll(){if(enabled&&!document.hidden&&!HIST.active&&Date.now()-stamp>=600000)refreshData()}
 setInterval(poll,60000);document.addEventListener('visibilitychange',poll)
 const advice='<p class="note">Atlantic, eastern and central Pacific · Live NOAA products, independent of the report timeline. The cone covers probable center positions. Hazards extend outside it. Check official warnings for decisions.</p>'
 const official=()=>'<div class="bar">'+linkOut(nhc,'NHC advisories')+linkOut(nhc+'gtwo.php','Tropical outlook')+linkOut('https://www.weather.gov/','Local warnings')+'</div>'
 function inspect(p){
   show(p.title,'<p class="section">NOAA · '+esc(p.kind)+'</p><p>'+esc(p.info.join(' · '))+'</p><p>'+esc(geographic(p.lat,p.lon))+'</p><div class="bar">'+btn('nhcFly','MapPin','Locate')+btn('nhcBack','List','Storm products')+p.links.join('')+'</div>'+official()+advice)
   $('#nhcFly').onclick=()=>{closePanel();if(!enabled)setOn(true);fly(p.lat,p.lon,6,p.title)}
   $('#nhcBack').onclick=open
   nearbyPanel($('#body'),p,()=>inspect(p))
 }
 function open(){
   show('Hurricane · NOAA','<div id="nhcPane"></div>',true)
   render()
   if(Date.now()-stamp>600000)refreshData()
 }
 function render(){
   const host=$('#nhcPane')
   if(!host)return
   host.innerHTML='<div class="bar">'+btn('nhcSwitch','Layers',enabled?'Turn layer off':'Show on map')+btn('nhcRefresh','RefreshCw','Refresh')+'</div>'+
    '<h3>'+esc(status())+'</h3><p class="note">'+(stamp?'Checked '+esc(both(stamp/1000,true)):'')+
    (mirrorTime?' · Includes Muse snapshot from '+esc(both(mirrorTime,true)):'')+
    (errors.length?' · Unavailable products — '+esc(errors.map(k=>core[k]).join(', ')):'')+'</p>'+
    '<div class="nhcKey">'+[7,6,11,16,8,3].map(k=>'<span style="color:'+colors[k]+'">● '+core[k]+'</span>').join('')+'</div>'+
    points.map((p,i)=>'<button class="opt" data-nhc="'+i+'"><span>'+esc(p.kind+' · '+p.title)+'<br><small>'+esc(p.info.join(' · '))+'</small></span>'+svg('ChevronRight')+'</button>').join('')+
    '<h3 class="section">Additional NOAA overlay · 2D map</h3><div class="bar"><select id="nhcProduct" aria-label="Additional NOAA product"><option value="">Standard tracks and outlooks</option>'+
    Object.entries(products).map(([k,v])=>'<option value="'+k+'" '+(extra===k?'selected':'')+'>'+v+'</option>').join('')+'</select>'+btn('nhcView','Map','View map')+'</div>'+
    '<p class="note">Additional products appear only where issued and at supported scales. Zoom to the affected coast for surge. An empty overlay does not mean there is no risk.</p><div id="nhcLegend"></div>'+
    official()+advice+'<details><summary>NOAA source status</summary>'+Object.entries(core).map(([k,v])=>'<p>'+v+' · '+(parts[k]?.length??'—')+'</p>').join('')+linkOut(service,'NHC tropical weather')+linkOut(peak,'Peak surge')+'</details>'
   host.querySelectorAll('[data-nhc]').forEach(b=>b.onclick=()=>inspect(points[+b.dataset.nhc]))
   $('#nhcRefresh').onclick=refreshData
   $('#nhcSwitch').onclick=()=>{const next=!enabled;setOn(next);if(next)closePanel()}
   $('#nhcProduct').onchange=e=>{extra=e.target.value;resetOverlay();legend=[];loadLegend();drawPoints()}
   $('#nhcView').onclick=()=>{closePanel();if(!enabled)setOn(true);if(!flat){const p=points[0];fly(p?.lat??23,p?.lon??-80,5,'Tropical weather')}else drawPoints()}
   paintLegend()
 }
 function paintLegend(){
   const el=$('#nhcLegend');if(!el)return
   el.innerHTML=esc(overlayError)+legend.map(x=>'<span><img alt="" src="data:image/png;base64,'+esc(x.imageData)+'"> '+esc(x.label)+'</span>').join('')+
    (extra?linkOut((extra==='peak'?peak:service)+'/legend','NOAA map legend'):'')
 }
 async function loadLegend(){
   if(!extra)return paintLegend()
   const k=extra,base=k==='peak'?peak:service
   try{
    const d=await fetchOneJSON(base+'/legend?f=json')
    if(k!==extra)return
    legend=d.layers.filter(l=>k==='peak'||l.layerId===+k).flatMap(l=>l.legend||[]).filter(l=>l.imageData)
   }catch{}
   paintLegend()
 }
 function resetOverlay(){clearTimeout(timer);generation++;overlay=null;overlayKey='';overlayError=''}
 // Request only the visible 2D extent. No tile prefetch or reprojection of NOAA rasters onto the globe.
 function supplemental(c){
   if(!extra||!flat)return
   const key=[lat,lon,level,width,height,cx,cy,extra].join()
   if(key!==overlayKey){
    resetOverlay();overlayKey=key
    const token=generation
    timer=setTimeout(()=>{
     if(!enabled||!flat||token!==generation||HIST.active)return
     const m=40075016.68558,unit=m/world,x=lon*m/360,y=(.5-centerY)*m
     const box=[x-cx*unit,y-(height-cy)*unit,x+(width-cx)*unit,y+cy*unit]
     const im=new Image(),scale=Math.min(1,2000/width,2000/height)
     im.onload=()=>{if(token===generation){overlay=im;drawPoints()}}
     im.onerror=()=>{if(token===generation){overlayError='NOAA overlay unavailable';notice(overlayError);paintLegend()}}
     im.src=(extra==='peak'?peak:service)+'/export?bbox='+box.join(',')+'&bboxSR=3857&imageSR=3857&size='+Math.round(width*scale)+','+Math.round(height*scale)+'&layers=show:'+(extra==='peak'?'0,1,2':extra)+'&format=png32&transparent=true&f=image&_ts='+Math.floor(stamp/600000)
    },320)
   }
   if(overlay){c.globalAlpha=.8;c.drawImage(overlay,0,0,width,height);c.globalAlpha=1}
 }
 function draw(c,hits){
   if(!enabled)return
   c.save();supplemental(c)
   function path(geom,k){
    if(!geom)return
    if(geom.type.startsWith('Multi')){for(const coordinates of geom.coordinates)path({type:geom.type.slice(5),coordinates},k);return}
    const poly=geom.type==='Polygon'
    if(!poly&&geom.type!=='LineString')return
    let clipped=false
    c.beginPath()
    for(const ring of poly?geom.coordinates:[geom.coordinates]){
     let last
     for(const [x,y] of ring){
      const [u,v,z]=proj(y,x)
      if(z<=0){last=null;clipped=true;continue}
      if(last==null)c.moveTo(u,v)
      else if(flat&&Math.abs(u-last)>world/2){c.moveTo(u,v);clipped=true}
      else c.lineTo(u,v)
      last=u
     }
    }
    if(poly&&!clipped)c.fill('evenodd')
    c.stroke()
   }
   for(const k of [3,7,16,33,11,6,8]){
    c.strokeStyle=colors[k];c.fillStyle=colors[k]+'24';c.lineWidth=k===8?4:k===6?2:1.3
    c.setLineDash(k===6||k===33?[6,4]:[])
    for(const f of parts[k]||[])path(f.geometry,k)
   }
   c.setLineDash([]);c.font='bold 12px Inter';c.textAlign='left'
   for(const p of [...points].reverse()){
    const [x,y,z]=proj(p.lat,p.lon)
    if(z<=0||x<0||y<0||x>width||y>height)continue
    const distant=p.kind==='Forecast',r=distant?3:7
    c.lineWidth=2;c.strokeStyle='#06182c';c.fillStyle=p.kind==='Outlook'?colors[3]:distant?'#fff':'#50ffe2'
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();c.stroke()
    if(!distant){
     const text=p.kind==='Outlook'?p.info.find(v=>v.startsWith('7 days'))||p.info.find(v=>v.startsWith('2 days'))||p.title:p.title
     c.lineWidth=3;c.strokeText(text,x+11,y+4);c.fillText(text,x+11,y+4)
    }
    hits.push({x,y,radius:r+4,e:p})
   }
   c.restore()
 }
 return {draw,open}
})()
