'use strict'
const usgsRows=(typeof webcamRows==='undefined'?[]:webcamRows).filter(r=>r.record_type==='camera metadata')
function addWebcams(list,metadata){
  const existing=new Map(list.map(e=>[e.id,e]))
  for(const r of usgsRows){
    const key=r.source_id,id='cam-nims-'+key
    const live=metadata?.get(key)
    if(metadata && !live)continue
    const old=existing.get(id)
    if(!old && !live && r.status!=='Mapped')continue
    const lat=live?Number(live.lat):r.lat,lon=live?Number(live.lng):r.lon
    const observed=live?live.newestImageDT:r.last_observation_utc
    const dir='https://usgs-nims-images.s3.amazonaws.com/720/'+key+'/'
    const stream_url=observed && (!live || live.smallDir===dir)?dir+key+'_newest.jpg':''
    if(old){
      old.webSource=r.listing_url
      old.observed=observed
      if(old.from811)old.stream_url=stream_url
      continue
    }
    if(!(lat && lon && Math.abs(lat)<=90 && Math.abs(lon)<=180))continue
    const e=bindEvent({id,lat,lon,category:'camera',name:r.name,title:r.name,
      city:r.locality,state:r.state_code,country:'US',place:r.state,operator:'USGS HIVIS · periodic water imagery',
      source_id:'USGS_HIVIS',webSource:r.listing_url,observed,stream_url,from811:true})
    list.push(e)
    existing.set(id,e)
  }
}
async function refreshWebcams(list){
  try{
    const url=['localhost','127.0.0.1'].includes(location.hostname)?'/local-feed/nims':usgsRows[0].catalog_url
    const res=await fetch(url,{signal:AbortSignal.timeout(18000)})
    if(!res.ok)return
    const data=await res.json()
    if(!Array.isArray(data)||cams!==list)return
    const visible=new Map(data.filter(x=>x.hideCam===false).map(x=>[x.camId,x]))
    if(!visible.size)return
    for(let i=list.length-1;i>=0;i--){
      if(list[i].from811&&!visible.has(list[i].id.slice(9))){idmap.delete(list[i].id);list.splice(i,1)}
    }
    addWebcams(list,visible)
    $('#cnt-cameras').textContent=num(list.length)
    systems.set('cameras',num(list.length)+(modules.cameras?' sites':' sites · packaged fallback'))
    if(extraOn.cameras)drawPoints()
    document.dispatchEvent(new Event('webcamsUpdated'))
  }catch(err){console.info('Using packaged webcam catalog',err.message)}
}
document.addEventListener('click',event=>{
  if(event.target.closest('#webcamDirectory,[data-directory]')){
    if(typeof webcamRows==='undefined')return notice('Directory missing · check webcams-data.js')
    openWebcams()
  }
})
function openWebcams(state={}){
  const opts=(values,label)=>'<option value="">'+label+'</option>'+[...new Set(values.filter(Boolean))].sort().map(v=>'<option>'+esc(v)+'</option>').join('')
  show('US webcam directory',`
    <div class="bar"><button class="btn" id="wcBack">All map cameras</button>
    <a class="btn" href="camera-audit.csv" download>Download comparison ↓</a></div>
    <p class="note">30 Dec 2026 · 2,036 additions plus 930 matches in 8.1.0. Directory links open publisher pages. Networks and collections can overlap. Playback unverified.</p>
    <div class="bar"><input type="search" id="wcQ" placeholder="Name, town or operator" aria-label="Search webcams">
    <select id="wcState" aria-label="State">${opts(webcamRows.filter(r=>r.state_code).map(r=>r.state),'All states')}</select>
    <select id="wcKind" aria-label="Type">${opts(webcamRows.map(r=>r.record_type),'All types')}</select>
    <select id="wcScope" aria-label="Coverage"><option>New entries</option><option>Mapped additions</option><option>Existing</option><option>Source guide</option><option>All candidates</option></select></div>
    <div class="bar"><strong id="wcCount" aria-live="polite"></strong><button class="btn" id="wcPrev">Previous</button><button class="btn" id="wcNext">Next</button></div>
    <div id="wcList"></div>`,true)
  const fields=['wcQ','wcState','wcKind','wcScope'].map(k=>document.getElementById(k))
  const [q,region,kind,scope]=fields
  fields.forEach((el,i)=>{if(state.values)el.value=state.values[i];el.oninput=()=>{page=0
    if(el===kind && kind.value==='source guide')scope.selectedIndex=3
    if(el===scope || (scope.selectedIndex===3 && kind.value!=='source guide' && el===kind)){
      if(el===kind)scope.selectedIndex=0
      else kind.value=''
    }
    render()}})
  let page=state.page||0
  $('#wcPrev').onclick=()=>{page--;render()}
  $('#wcNext').onclick=()=>{page++;render()}
  $('#wcBack').onclick=()=>catalog('cams')
  function render(){
    const map=new Map(cams.filter(e=>e.source_id==='USGS_HIVIS').map(e=>[e.id.slice(9),e]))
    const query=q.value.toLowerCase().trim()
    const rows=webcamRows.filter(r=>{
      const guide=r.status==='Source guide',old=r.status==='Existing'
      return [!guide&&!old,!guide&&!old&&map.has(r.source_id),old,guide,!guide][scope.selectedIndex]
        &&(!region.value||region.value===r.state)&&(!kind.value||kind.value===r.record_type)
        &&(!query||[r.name,r.state,r.state_code,r.locality,r.source,r.category,r.source_id].join(' ').toLowerCase().includes(query))
    })
    const start=page*25,slice=rows.slice(start,start+25)
    $('#wcCount').textContent=rows.length?(start+1)+'–'+(start+slice.length)+' of '+num(rows.length):'No matches'
    $('#wcPrev').disabled=!page
    $('#wcNext').disabled=start+25>=rows.length
    $('#wcList').innerHTML=slice.map((r,i)=>{
      const e=map.get(r.source_id)
      return `<article style="border-top:1px solid #324258;padding:12px 0;overflow-wrap:anywhere">
        <strong>${esc(r.name)}</strong>
        <div class="note">${esc([r.locality,r.state,r.source,r.record_type].filter(Boolean).join(' · '))}</div>
        <div class="note">${esc(r.record_type==='camera metadata'?'USGS observation · '+((e?e.observed:r.last_observation_utc)||'unknown'):r.verification)}</div>
        <div class="bar">${e?'<button class="btn" data-wc="'+i+'">Camera & map</button>':''}
        <a class="btn" target="_blank" rel="noopener noreferrer" href="${esc(r.listing_url)}">Open source ↗</a></div></article>`
    }).join('')
    $('#wcList').onclick=ev=>{
      const b=ev.target.closest('[data-wc]')
      if(b)detail(map.get(slice[b.dataset.wc].source_id),()=>openWebcams({page,values:fields.map(f=>f.value)}))
    }
  }
  $('#wcList').reloadCameras=render
  render()
}

// Rank geolocated image sources only. Distance says nothing about lens direction.
function closestWebcams(point,limit=5,radius=50){
  const picks=[]
  if(!Number.isFinite(point.lat)||!Number.isFinite(point.lon))return picks
  for(const camera of cams){
    if(!camera.stream_url?.startsWith('https://')||!Number.isFinite(camera.lat)||!Number.isFinite(camera.lon)||Math.abs(camera.lat-point.lat)>radius/69)continue
    const miles=distance(point,camera)/1.609344
    if(miles>radius || (picks.length===limit && miles>=picks[limit-1].miles))continue
    picks.push({camera,miles})
    picks.sort((a,b)=>a.miles-b.miles)
    if(picks.length>limit)picks.pop()
  }
  return picks
}
function nearbyPanel(host,point,back,area=false){
  const block=document.createElement('section')
  block.style.cssText='margin:12px 0;padding:12px;border:1px solid #34475c;border-radius:10px;background:#0a1725;color:#e2edf9'
  host.append(block)
  block.reloadCameras=()=>{
    const nearby=closestWebcams(point)
    const picks=nearby.length?nearby:closestWebcams(point,3,150)
    block.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between"><strong>Nearby cameras</strong><span><button class="btn">Search farther ↗</button> <button class="btn" data-directory>US directory</button></span></div>'+
      '<p class="note">'+(!nearby.length&&picks.length?'No sources within 50 mi. Showing farther cameras up to 150 mi from ':'Within 50 mi of ')+(area?'the approximate area marker':'the mapped location')+'. Current views may differ from event time. Visibility and availability vary.</p>'+
      (picks.length?picks.map(({camera:c,miles},i)=>
        '<button data-pick="'+i+'" style="display:flex;width:100%;height:auto;white-space:normal;align-items:center;justify-content:space-between;gap:12px;text-align:left;padding:8px;border-top:1px solid #293c51">'+
        '<span style="overflow-wrap:anywhere">'+esc(c.name||c.title)+'<small style="display:block;color:#a2b9d0">'+esc([c.place||c.city,c.source_id,c.observed?'Observed '+c.observed:''].filter(Boolean).join(' · '))+'</small></span>'+
        '<b style="white-space:nowrap;color:#74dcec">'+(miles<.05?'&lt;0.1':miles.toFixed(1))+' mi ↗</b></button>').join(''):
        '<p class="note">'+(cams.length?'No mapped image sources within 50 miles.':'Camera inventory loading or unavailable.')+'</p>')
    block.querySelector('button').onclick=()=>catalog('cams',point)
    function openView(i){
      const returnToReport=()=>back()
      if(picks.length>1)returnToReport.nextView=()=>openView((i+1)%picks.length)
      detail(picks[i].camera,returnToReport)
    }
    block.querySelectorAll('[data-pick]').forEach((b,i)=>b.onclick=()=>openView(i))
  }
  block.id='nearby811'
  block.reloadCameras()
}
document.addEventListener('webcamsUpdated',()=>{
  document.getElementById('nearby811')?.reloadCameras?.()
  document.getElementById('wcList')?.reloadCameras?.()
  document.getElementById('wall')?.reloadCatalog?.()
})
let hoverTimer811,hoverPoint811
function cameraHint(tip,e,x,y){
  if(e===hoverPoint811&&tip.querySelector('small'))return
  clearTimeout(hoverTimer811)
  hoverPoint811=e
  if(!e||e.category==='camera'||!Number.isFinite(e.lat)||!Number.isFinite(e.lon))return
  hoverTimer811=setTimeout(()=>{
    if(tip.hidden||e!==hoverPoint811)return
    const picks=closestWebcams(e,2)
    const info=document.createElement('small')
    info.style.cssText='display:block;color:#94e5ff;white-space:normal;max-width:300px'
    info.textContent=picks.length?'Nearby · '+picks.map(p=>(p.camera.name||p.camera.title)+' ('+p.miles.toFixed(1)+' mi)').join(' · ')+' · Click marker to view':cams.length?'No cameras within 50 mi':'Camera inventory unavailable'
    tip.append(info)
    tip.style.left=clamp(x+16,4,innerWidth-tip.offsetWidth-6)+'px'
    tip.style.top=clamp(y+14,5,innerHeight-tip.offsetHeight-6)+'px'
  },180)
}
