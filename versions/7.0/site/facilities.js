'use strict'
window.DC68=(()=>{
  const stages=['Functioning','Under Construction','Proposed','Unverified']
  const colors=['#51ebbf','#ffbc59','#b49aff','#91a8bb'],shapes=['●','■','◆','○']
  const atlas='https://kiankyars.github.io/datacenter-atlas/',directory='https://github.com/Ringmast4r/Global-Data-Center-Map'
  const credit='<div class="dcCredits">'+linkOut(atlas,'Data Center Atlas')+' · Kian Kyars · 9 Dec 2026 · adapted · '+linkOut('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+' · '+linkOut('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors')+' · <a href="assets/facilities/Atlas-attribution.txt" target="_blank">Source notices</a> · <a href="assets/facilities/Atlas-terms.txt" target="_blank">Terms</a><br>'+linkOut(directory,'Data centers © Ringmast4r · Global-Data-Center-Map')+' · 11 Dec 2026 · <a href="assets/facilities/Global-map-license.txt" target="_blank">License</a> · Omniscope archive</div>'
  const sources=['Data Center Atlas','Global Data Center Map','Omniscope network archive']
  const active=[true,true,true,false],mapped=r=>Number.isFinite(r.lat)&&Number.isFinite(r.lon)
  const text=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  const marker=i=>'<span style="color:'+colors[i]+'" aria-hidden="true">'+shapes[i]+'</span> '
  let inferredOn=true,rows=[],subset=[],enabled=false,loadTask,base,prior,query='',mode='',only='',pinned=null
  const control=$('#dcToggle'),filters=$('#dcFilters')
  function index(){
    if(!base||prior===archiveList)return
    prior=archiveList
    const saved=archiveList.filter(e=>e.category==='datacenter').map(e=>{
      const p=e.props||{},inferred=+p.net_count>0
      return {id:'archive-'+e.id,name:e.title.replace(/^Datacenter:?\s+/i,''),company:p.org,lat:e.lat,lon:e.lon,source:2,
        stage:inferred?0:3,original:inferred?'Inferred from networks listed in the archive':'Status not reported',
        scope:'Facility reference point',place:[p.city,p.state,country(e)].filter(Boolean).join(', '),link:p.website,
        asOf:p.updated||'',networks:p.net_count}
    })
    rows=base.concat(saved)
    const states=new Map((catalogs.states||[]).map(([n,s])=>[s,n]))
    const bins=new Map()
    for(const county of catalogs.counties||[]){
      for(let x=Math.floor(county[4][0]);x<=Math.floor(county[4][2]);x++){
        if(!bins.has(x))bins.set(x,[])
        bins.get(x).push(county)
      }
    }
    for(const r of rows){
      if(mapped(r)&&/United States/.test(r.place)&&!/city center|context/i.test(r.scope)){
        const county=bins.get(Math.floor(r.lon))?.find(e=>inside(e,r.lat,r.lon))
        if(county){r.county=county[0]+', '+county[1];r.stateName=states.get(county[1])}
      }
      r.search=text([r.name,r.place,r.county,r.stateName,r.owner,r.operator,r.company,stages[r.stage],r.original,r.also].join(' '))
    }
    update()
  }
  async function load(){
    if(!base){
      loadTask??=Promise.all([get('assets/facilities/index.json'),prepareBounds('counties'),prepareBounds('states')]).then(([d])=>{
        if(!Array.isArray(d.rows)||!d.rows.length)throw Error('Empty directory')
        base=d.rows
      }).catch(err=>{loadTask=null;throw err})
      await loadTask
    }
    index()
  }
  function update(){
    const counts=stages.map(()=>0)
    subset=rows.filter(r=>{
      if(!mapped(r)||(!inferredOn&&r.source===2&&r.stage===0))return false
      counts[r.stage]++
      return active[r.stage]&&(!pinned||pinned.has(r.id))
    })
    control.setAttribute('aria-checked',String(enabled))
    $('#dcCount').textContent=base?num(subset.length):enabled?'…':''
    filters.hidden=!enabled
    filters.innerHTML=stages.map((s,i)=>'<label><input type="checkbox" data-stage="'+i+'" '+(active[i]?'checked':'')+'>'+marker(i)+s+'<small>'+num(counts[i])+'</small></label>').join('')+
      '<label><input type="checkbox" id="dcInferred" '+(inferredOn?'checked':'')+'>Include inferred operation</label>'+
      (pinned?'<button class="dcReset">Clear results filter</button>':'')+'<button class="dcLegend">Map key &amp; sources</button>'
  }
  control.onclick=async()=>{
    enabled=!enabled
    if(enabled&&!active.some(Boolean))active.fill(true,0,3)
    update()
    if(enabled)try{await load()}catch{enabled=false;notice('Unable to load data centers. Try again.')}
    update();drawPoints()
  }
  $('#dcBrowse').onclick=()=>browse()
  filters.onchange=e=>{
    if(e.target.id==='dcInferred')inferredOn=e.target.checked
    else if(e.target.matches('[data-stage]'))active[+e.target.dataset.stage]=e.target.checked
    update();drawPoints()
  }
  filters.onclick=e=>{
    if(e.target.closest('.dcLegend'))browse()
    if(e.target.closest('.dcReset')){pinned=null;inferredOn=true;active.splice(0,4,true,true,true,false);update();drawPoints()}
  }
  const info='<p class="note">Markers represent projects, phases and directory listings. Different sources can describe the same campus. Network archive entries with listed networks are inferred functioning. Unverified statuses are off by default. Operating status does not measure uptime. County labels describe the reference point.</p>'
  const label=r=>'<span class="dcStage" style="color:'+colors[r.stage]+'">'+marker(r.stage)+stages[r.stage]+(r.source===2&&r.stage===0?' · inferred':'')+'</span>'
  function card(r,back){
    show('Data center · Record','<article class="brief67"><div class="bar">'+btn('dcBack','ChevronLeft','Results')+'</div><header>'+label(r)+'<h3>'+esc(r.name)+'</h3><div class="by67">'+esc(r.place)+'</div></header>'+
      '<div class="bar">'+(mapped(r)?btn('dcLocate','LocateFixed',r.scope==='City center only'?'Show city':'Show on map','primary'):'')+
      linkOut(r.link,'Source record')+linkOut(r.geoLink,'Location evidence')+'</div>'+
      (r.county?row('County at map point',r.county):'')+row('Owner',r.owner||'Not disclosed in this record')+(r.operator?row('Operator',r.operator):'')+(r.company?row('Listed organization',r.company):'')+
      row('Source status',pretty(r.original))+(r.asOf?row(r.source===2?'Directory update':'Status as of',r.asOf):'')+
      (r.networks?row('Networks listed',num(r.networks)):'')+row('Source',sources[r.source])+
      (r.also?row('Additional listing',r.also):'')+row('Location basis',pretty(r.scope))+
      (mapped(r)?row('Map reference',coord(r.lat,r.lon)):'<p class="caution67">No reliable map location. Kept in the directory only.</p>')+
      '<p class="note">Company, operator and property owner can differ. Map positions may represent a whole campus, city or region.</p>'+credit+'</article>',true)
    $('#dcBack').onclick=back
    if(mapped(r))$('#dcLocate').onclick=()=>{
      closePanel();if(HIST.active)changeMode(false)
      enabled=true;if(r.source===2)inferredOn=true;active[r.stage]=true;pinned=null;update()
      fly(r.lat,r.lon,/city|locality|admin|context|area/i.test(r.scope)?8:13,r.name)
    }
  }
  function list(group=null,page=0){
    const ids=group?new Set(group.map(r=>r.id)):null
    show('Data centers','<div id="dcDirectory"><div class="bar">'+(group?btn('dcAll','ChevronLeft','Full directory'):btn('dcAll','Layers','Data layers'))+
      '<b id="dcTotal"></b></div><div class="dcKey">'+stages.map((s,i)=>'<button data-dc-status="'+i+'">'+marker(i)+s+'</button>').join('')+'</div>'+
      '<div class="bar"><input id="dcQuery" type="search" aria-label="Find a data center" placeholder="Name, county, owner or operator"><select id="dcStage" aria-label="Project status"><option value="">All statuses</option>'+stages.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('')+'</select></div>'+
      '<div class="bar"><select id="dcOnly" aria-label="Location coverage"><option value="">All listings</option><option value="mapped">Mapped only</option><option value="owner">Owner listed</option><option value="direct">Reported status only</option></select>'+btn('dcShow','Map','Map results','primary')+'</div>'+
      '<div id="dcList"></div><div class="bar">'+btn('dcPrev','ChevronLeft','Previous')+'<span id="dcPage"></span>'+btn('dcNext','ChevronRight','Next')+'</div>'+info+credit+'</div>',true)
    const input=$('#dcQuery'),state=$('#dcStage'),coverage=$('#dcOnly'),size=30
    input.value=query;state.value=mode;coverage.value=only
    function render(reset=false){
      if(reset)page=0
      query=input.value;mode=state.value;only=coverage.value
      const words=text(query).split(/\s+/).filter(Boolean)
      const matches=rows.filter(r=>(!ids||ids.has(r.id))&&(mode===''||r.stage===+mode)&&
        (only===''|| (only==='mapped'?mapped(r):only==='owner'?!!r.owner:r.source!==2&&r.stage!==3))&&words.every(w=>r.search.includes(w)))
      const shown=matches.slice(page*size,(page+1)*size),points=matches.filter(mapped)
      $('#dcTotal').textContent=num(matches.length)+' records · '+num(points.length)+' mapped'
      $('#dcPage').textContent=(page+1)+' / '+Math.max(1,Math.ceil(matches.length/size))
      $('#dcPrev').disabled=!page;$('#dcNext').disabled=(page+1)*size>=matches.length
      $('#dcShow').disabled=!points.length
      set('#dcList',shown.map((r,i)=>'<button class="dcRow" data-dc-index="'+i+'"><span><b>'+esc(r.name)+'</b><small>'+esc((r.county?r.county+' · ':'')+r.place)+(mapped(r)?'':' · Directory only')+'</small><small>'+esc(r.owner?'Owner · '+r.owner:r.operator?'Operator · '+r.operator:r.company?'Organization · '+r.company:'Organization not listed')+'</small></span>'+label(r)+'</button>').join('')||empty('No matching records.'))
      $('#dcList').scrollTop=0
      $('#dcList').onclick=e=>{const el=e.target.closest('[data-dc-index]');if(el)card(shown[+el.dataset.dcIndex],()=>list(group,page))}
      $('#dcShow').onclick=()=>{
        closePanel();if(HIST.active)changeMode(false)
        enabled=true;inferredOn=points.some(r=>r.source===2&&r.stage===0);pinned=new Set(points.map(r=>r.id))
        stages.forEach((_,i)=>active[i]=points.some(r=>r.stage===i))
        update()
        const a=points[0],tight=points.every(b=>distance(a,b)<70)
        fly(tight?a.lat:22,tight?a.lon:0,tight?8:1,'Data centers · '+num(points.length))
        if(!tight)notice('Filtered worldwide. Rotate the globe to see more locations.')
      }
    }
    $('#dcAll').onclick=group?()=>browse():intelligence
    $('#dcPrev').onclick=()=>{page--;render()};$('#dcNext').onclick=()=>{page++;render()}
    input.oninput=state.onchange=coverage.onchange=()=>render(true)
    $$('[data-dc-status]').forEach(b=>b.onclick=()=>{state.value=state.value===b.dataset.dcStatus?'':b.dataset.dcStatus;render(true)})
    render()
  }
  async function browse(){
    query=mode=only=''
    show('Data centers','<p id="dcPending">Opening facility directory…</p>')
    const pending=$('#dcPending')
    try{await load();if(pending.isConnected)list()}catch{if(pending.isConnected)pending.textContent='Directory unavailable. Check the facility assets and try again.'}
  }
  function inspect(group){
    query=mode=only=''
    if(group.length===1)card(group[0],()=>list())
    else list(group)
  }
  function draw(c,proj,on,hit){
    if(!enabled||!base)return
    index()
    const cells=new Map(),cell=flat&&level>=11?23:31
    for(const r of subset){
      const [x,y,z]=proj(r.lat,r.lon)
      if(z<.035||!on(x,y))continue
      const key=Math.floor(x/cell)+','+Math.floor(y/cell)
      if(!cells.has(key))cells.set(key,{x:0,y:0,list:[],n:[0,0,0,0]})
      const a=cells.get(key);a.x+=x;a.y+=y;a.n[r.stage]++;a.list.push(r)
    }
    const taps=[]
    c.save();c.globalAlpha=1;c.setLineDash([]);c.textAlign='center';c.textBaseline='middle';c.font='bold 10px Inter';c.shadowBlur=0
    for(const a of cells.values()){
      const n=a.list.length,x=a.x/n,y=a.y/n,r=a.list[0]
      c.beginPath()
      if(n>1){
        const rad=n>99?15:12
        c.arc(x,y,rad,0,TAU);c.fillStyle='#071427';c.fill()
        let pos=-Math.PI/2
        a.n.forEach((v,i)=>{
          if(!v)return
          c.beginPath();c.arc(x,y,rad,pos,pos+TAU*v/n);c.lineWidth=3;c.strokeStyle=colors[i];c.stroke();pos+=TAU*v/n
        })
        c.fillStyle='#f6ffff';c.fillText(String(n),x,y+.5)
      }else{
        c.save();c.translate(x,y)
        if(r.stage===2)c.rotate(Math.PI/4)
        if(r.stage===1||r.stage===2)c.rect(-5,-5,10,10)
        else c.arc(0,0,5.8,0,TAU)
        c.lineWidth=2;c.strokeStyle=r.stage===3?colors[3]:'#071524'
        c.fillStyle=r.stage===3?'#071524':colors[r.stage];c.fill();c.stroke();c.restore()
      }
      taps.push({x,y,radius:n>1?15:10,e:{dcRows:a.list,title:n>1?n+' data center records · click to inspect':r.name+' · '+stages[r.stage]+(r.source===2&&r.stage===0?' (inferred)':'')}})
    }
    c.restore()
    hit.unshift(...taps)
    for(let i=pins.length-1;i>=0;i--)if(taps.some(t=>Math.hypot(t.x-pins[i].x,t.y-pins[i].y)<26))pins.splice(i,1)
  }
  update()
  return {browse,inspect,draw,index}
})()
