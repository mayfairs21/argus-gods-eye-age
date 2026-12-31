'use strict'
window.LAYER68=(()=>{
  const sections=[
    ['Infrastructure','Database',['dcControls','dcBrowse','cellTowers','powerOutages','pilotHub','lyr-internet','lyr-phone','serviceHub']],
    ['Weather','CloudRain',['rain','wind','windKey','lyr-lightning']],
    ['Natural disasters','Mountain',['hurricane','nhcDesk','lyr-perimeters','lyr-firms']],
    ['Military & tensions','Crosshair',['lyr-international_military','lyr-frontline','lyr-milair','lyr-gpsjam']],
    ['Public safety','ShieldAlert',['lyr-crime','lyr-protest','lyr-needs_review','lyr-flock']],
    ['Health','HeartPulse',['lyr-disease','healthHub']],
    ['Transportation','Plane',['lyr-aircraft','lyr-ships','webcamDirectory']],
    ['Space','Satellite',['issPasses']],
    ['Map & tools','Layers',['bounds','dailyBrief']],
    ['Waterways & Hydrology','Waves',['atlasWater','a81-water','a81-basin','a81-wet','a81-nav','lyr-gauges','a81-conditions','a81-flood','a81-quality']],
    ['Energy & Power','Zap',['atlasPlants','a81-plants','atlasGrid','a81-county','atlasCounty']]
  ]
  function group(name){
    const match=[
      /outage|internet incident|signals|infrastructure|satellite/i,
      /weather|lightning|storm/i,/quake|fire|nature|natural|flood|hurricane/i,
      /military|gps/i,/crime|protest|review/i,/health/i,/aircraft|maritime/i
    ].findIndex(re=>re.test(name))
    return /waterways|river/i.test(name)?9:match<0?8:match
  }
  const panel=$('#geography'),query=$('#filterLayers'),fold=$('#foldGroups')
  const remembered=read('layerSections68',{})
  const groups=sections.map(([name,icon,ids],i)=>{
    const el=document.createElement('details')
    el.className='layers68'
    el.open=remembered[name]??(i<5)
    el.innerHTML='<summary>'+svg(icon)+'<span>'+esc(name)+'</span><small></small>'+svg('ChevronDown')+'</summary><div class="feed68"></div><div class="fixed68"></div>'
    for(const id of ids)el.lastChild.append($('#'+id))
    el.addEventListener('toggle',()=>{
      updateFold()
      if(query.value.trim())return
      remembered[name]=el.open;write('layerSections68',remembered)
    })
    return el
  })
  panel.replaceChildren(groups[0],...groups.slice(9),...groups.slice(1,9))
  $('#dcControls').hidden=false
  function updateFold(){
    const open=groups.some(g=>!g.hidden&&g.open)
    fold.textContent=open?'Fold':'Expand';fold.title=(open?'Collapse':'Expand')+' groups'
    fold.setAttribute('aria-label',fold.title)
  }
  function sync(){
    const generated=$$('#layers [data-layer]')
    if(generated.length){
      for(const g of groups)g.querySelector('.feed68').replaceChildren()
      for(const el of generated){
        const name=types[+el.dataset.layer].name,i=group(name)
        if(types[+el.dataset.layer]===gaugesLive){el.remove();continue}
        const mode=HIST.active?'History':topicMode?'Selection':liveMode?'Live':'Archive'
        const label=document.createElement('span')
        label.className='layerName68';label.textContent=name
        const text=[...el.childNodes].find(x=>x.nodeType===3)
        if(text)text.replaceWith(label)
        const tag=document.createElement('em');tag.textContent=mode;label.append(tag)
        groups[i].querySelector('.feed68').append(el)
      }
    }
    const q=query.value.toLowerCase().trim().replace(/data ?cent(?:er|re)/g,'data center')
    groups.forEach((g,i)=>{
      const items=[...g.querySelectorAll('.feed68>button,.fixed68>button,.fixed68>#dcControls')]
      let active=0,n=0,visible=0
      for(const b of items){
        const sw=b.id==='dcControls'?$('#dcToggle'):b
        const replay=HIST.active&&!b.hasAttribute('data-layer')&&!['dailyBrief','bounds'].includes(b.id)
        b.hidden=replay||!!q&&!(sections[i][0]+' '+b.textContent+' '+(sw.title||'')+' '+b.id).toLowerCase().includes(q)
        if(!b.hidden)visible++
        if(replay||sw.getAttribute('role')!=='switch')continue
        n++;if(sw.getAttribute('aria-checked')==='true')active++
      }
      g.querySelector('summary small').textContent=n?active+' / '+n:''
      g.hidden=!visible
      if(q&&!g.hidden)g.open=true
    })
    panel.classList.toggle('noMatch68',groups.every(g=>g.hidden))
    updateFold()
  }
  let prior
  query.oninput=()=>{
    if(query.value.trim()&&!prior)prior=groups.map(g=>g.open)
    if(!query.value.trim()&&prior){groups.forEach((g,i)=>g.open=prior[i]);prior=null}
    sync()
  }
  fold.onclick=()=>{const next=!groups.some(g=>!g.hidden&&g.open);for(const g of groups)if(!g.hidden)g.open=next}
  new MutationObserver(sync).observe(panel,{attributes:true,attributeFilter:['aria-checked'],subtree:true})
  sync()
  return {sync}
})()

// Intelligence groups
;(()=>{
  const actions=[
    ['hurricane860','Hurricane','Waves',()=>Hurricane.open(),'NOAA · Tropical cyclones, watches, wind and storm surge'],
    ['dc68','Data centers','Database',()=>DC68.browse(),'Facilities · cloud, colocation, datacenter, data centre, owner, operator'],
    ['internet68','Internet disruptions','Globe',()=>MONITOR.open('internet'),'Internet outages'],
    ['phone68','Phone disruptions','Radio',()=>MONITOR.open('phone'),'Phone outages'],
    ['disease68','Disease & outbreaks','HeartPulse',()=>MONITOR.open('disease'),'Health bulletins']
  ]
  for(const [k,title,icon,open68,description] of actions){
    registerTopic(k,title,icon,description,()=>[],null,'','Directory')
    Object.assign(topics[k],{open68,caption:'Open directory'})
  }
  archiveTopic('quakes68','Earthquakes','Activity','earthquake tn_earthquake')
  archiveTopic('fire68','Fire & thermal detections','Flame','wildfire fire_report thermal strategic_thermal')
  archiveTopic('flood68','Flood reports','Waves','flood')
  archiveTopic('weather68','Weather observations','CloudRain','weather storm_report')
  archiveTopic('interrupt68','Network outages & anomalies','Signal','internet_outage bgp_anomaly')
  registerTopic('power68','Power outages','Zap','Power outages by county. Source snapshot.',async()=>{
    if(!powerOn)await $('#powerOutages').onclick()
    return outages.map(e=>({...e,extra:'power68',q:[e.title,e.source,e.props?.utility].join(' ').toLowerCase()}))
  },null,'','Snapshot')
  const set=[
    ['Infrastructure & utilities',['power68','internet68','phone68','interrupt68','dc68','cells','tower','net','tva','gb']],
    ['Weather',['weather68','alerts','storms','aloft','seaobs','hickory','water','crests']],
    ['Natural disasters',['hurricane860','quakes68','fire68','flood68','impacts','ukwater']],
    ['Military & tensions',['arch-international_military','snapshot-international_military','latest-international_military']],
    ['Crime & public safety',['arch-crime','snapshot-crime','latest-crime','police','firecalls','dispatch','ipaws','safety','appeals','bulletins','international','stateboards','notices','faces']],
    ['Health & environment',['disease68','airquality','radiation']],
    ['Transportation',['roads','roadstates','transit','crossings',...usDefs.map(r=>r[0])]],
    ['Maritime',['ais','port','shadow','ofac','vessels','straits','sea']],
    ['News, imagery & review',['arch-protest','snapshot-protest','latest-protest','arch-needs_review','snapshot-needs_review','latest-needs_review','scenes','news','social','headlines','posts','trends','hn','coverage']]
  ]
  const all=new Set(set.flatMap(([,ks])=>ks))
  const extra=topicGroups.flatMap(([,ks])=>ks.filter(k=>!all.has(k)))
  if(extra.length)set.push(['Additional sources',extra])
  topicGroups.splice(0,topicGroups.length,...set)
})()
