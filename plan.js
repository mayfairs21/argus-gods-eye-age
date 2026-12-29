'use strict'
;(()=>{
 const P=Plan,D=PlanData,T=turf,$=id=>document.getElementById(id),finite=Number.isFinite
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const fmt=(x,d=0)=>finite(x)?x.toLocaleString('en-US',{maximumFractionDigits:d}):'—'
 const money=x=>finite(x)?'$'+fmt(x):'—',pct=x=>finite(x)?fmt(x,1)+'%':'—'
 const title=s=>s[0].toUpperCase()+s.slice(1)
 const today=()=>new Date().toISOString().slice(0,10)
 const svg=k=>'<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round">'+icons[k]+'</svg>'
 const hint=s=>'<div class="info">'+s+'</div>',warn=s=>'<div class="call">'+s+'</div>'
 const color={Good:'#62e4c2',Fair:'#ffc66d',Poor:'#ff7977',Unknown:'#96aaba',bridge:'#81c0ef',road:'#91aedd',wetland:'#54d5ae',flood:'#4ebdff',restriction:'#ff7a96',soil:'#faaf66',zoning:'#c0a6ff',site:'#fece78',Developed:'#ffb65c',Open:'#79d6a6',Erosion:'#ff6575',Water:'#47a1ff'}
 const band=v=>!finite(v)?color.Unknown:v>=70?color.Poor:v>=40?color.Fair:color.Good
 const heat=v=>!finite(v)?color.Unknown:v>140?'#ff8072':v>=110?'#ffc467':v>=90?'#64d8b7':'#588fe2'
 const dot=c=>'<i class="dot" style="background:'+c+'"></i>'
 const link=(url,s)=>/^https:\/\//.test(url)?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(s)+' ↗</a>':esc(s)
 const btn=(act,name,cl='')=>'<button class="'+cl+'" data-act="'+esc(act)+'">'+name+'</button>'
 const kv=pairs=>'<div class="kv">'+pairs.map(([n,v])=>'<span>'+esc(n)+'</span><b>'+esc(v??'—')+'</b>').join('')+'</div>'
 const metrics=pairs=>'<div class="metrics">'+pairs.map(([v,k])=>'<div><b>'+esc(v)+'</b><small>'+esc(k)+'</small></div>').join('')+'</div>'
 const opts=(list,v)=>list.map(x=>{let [id,n]=Array.isArray(x)?x:[x,x];return '<option value="'+esc(id)+'" '+(String(id)===String(v)?'selected':'')+'>'+esc(n)+'</option>'}).join('')
 const choose=(id,list,v)=>'<select aria-label="'+id+'" id="'+id+'">'+opts(list,v)+'</select>'
 const row=(act,c,head,sub,value='›')=>btn(act,dot(c)+'<span>'+esc(head)+'<small>'+esc(sub)+'</small></span><span class="num">'+esc(value)+'</span>','row')
 const bar=(v,c)=>'<div class="track"><i style="width:'+P.clip(v||0)+'%;background:'+c+'"></i></div>'
 const on=(id,fn)=>{if($(id))$(id).onchange=e=>fn(e.target.value)}
 const linkRow=r=>'<small>'+link(r.url,r.source)+'</small>'
 const key='omniscope.planning.v7',base=P.blank(),live=P.blank(),example=D.exercise(),models=new WeakMap()
 let local=P.blank(),practice=P.blank(),data=P.blank(),demo=false,tab=0,code='47165',previous=code,geo,boundaries,selected='',model=null,cell=-1,gridId='',budget=3500000,rain=50,runoff=.6,threshold=35,shock=0,horizon=5,from=0,to=0,swipe=false,ready=false,arming=false,timeout,visible=[],activeAsset=null,stage='',category='',filter='',editing='',err='',marketMode='opportunity',landMode='changes',moves=[],changeError='',market=[],regions=[],focus=null,hot=[],screen=null,risk=Object.create(null),extra=[],selectedProj=null
 const sources={},pending=new Set(),layers=new Set(['bridge','road','wetland','flood','restriction','soil','zoning'])
 const weights={cost:25,demand:25,resilience:25,need:25},siteWeights={labor:1,demographics:1,broadband:1,traffic:1,utilities:1,zoning:1,access:1}
 const tabs=[['Layers','Condition atlas'],['Crosshair','Feasibility'],['Waves','Watersheds'],['ChartColumn','Capital plan'],['History','Change'],['MapPin','Site selection'],['Grid2x2','Opportunity'],['TrafficCone','Pipeline'],['ShieldAlert','Risk profiles'],['ChartSpline','Forecast']]
 const map=RecoveryMap($('surface'),move,clickMap)
 map.overlay=overlay;map.dates=['2019-07-12','2025-07-12']
 const county=()=>geo[code][2],center=()=>geo[code].slice(0,2)
 const workspace=()=>demo?practice:local
 const mkt=()=>data.markets.find(m=>m.id===code)
 const sites=()=>data.sites.filter(r=>r.county===code)
 const site=()=>sites().find(r=>r.id===selected)||sites()[0]
 const timeDesc='Census 2010 and 2020 • 2025 estimate • income, participation and subscriptions 2020–24 • establishments and jobs 2023'
 function toast(s){clearTimeout(timeout);$('message').textContent=s;$('message').hidden=false;timeout=setTimeout(()=>$('message').hidden=true,6100)}
 function dialog(s){$('content').innerHTML=s;$('dialog').showModal()}
 function save(){
   if(!demo)try{localStorage.setItem(key,JSON.stringify(local));if(err.startsWith('Browser storage full'))err=''}catch{err='Browser storage full. Export a local copy before closing.'}
 }
 function exportFile(name,payload){
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 function merge(...sets){
   const result=P.blank()
   for(const k of P.buckets)result[k]=Array.from(new Map(sets.flatMap(set=>set[k].map(r=>[r.id,r]))).values())
   return result
 }
 function sync(){
   data=demo?merge(example,practice):merge(base,live,local)
   for(const r of [...data.assets,...data.land])if(!r.box70)r.box70=T.bbox(P.geom(r))
   const grid=data.grids.find(g=>g.id===gridId)||data.grids.at(-1)
   if(model?.grid!==grid)cell=-1
   if(grid){
     if(!models.has(grid))models.set(grid,P.terrain(grid))
     model=models.get(grid);gridId=grid.id
   }else model=null
   const years=[...new Set(data.land.map(r=>r.year))].sort((a,b)=>a-b)
   if(!years.includes(from)||!years.includes(to)){from=years[0];to=years.at(-1)}
   const m=data.markets.filter(r=>r.id.slice(0,2)===code.slice(0,2))
   market=m.length?P.opportunity(m):[]
   regions=market.map(r=>[r,boundaries.get(r.id)]).filter(a=>a[1])
   selected=site()?.id||''
   screen=site()?P.assess(site(),data.assets,model):null
   if(tab===4){moves=[];changeError=''
     if(from<to)try{moves=P.changes(data.land,from,to)}catch(e){changeError=e.message}
   }
   visible=data.projects.filter(r=>r.county===code&&(!category||r.category===category)&&(!stage||r.status===stage)).sort((a,b)=>String(b.date).localeCompare(String(a.date)))
   if(!visible.includes(selectedProj))selectedProj=null
   if(!data.assets.includes(activeAsset))activeAsset=null
 }
 function regionBox(){
   const b=boundaries.get(code)?.[4]
   return b||[center()[0]-.28,center()[1]-.2,center()[0]+.28,center()[1]+.2]
 }
 const overlaps=(a,b)=>Recovery.overlap(a,b)
 function home(){
   if(demo&&![6,9].includes(tab))map.fit(example.grids[0].bounds)
   else map.fit(regionBox(),12)
 }
 function fit(){
   if(tab===2&&model)return map.fit(model.grid.bounds)
   let boxes=[]
   if([1,5,8].includes(tab))boxes=sites().map(r=>T.bbox(T.circle(P.location(r),r.radius/1000)))
   if([6,9].includes(tab))boxes=regions.map(([,a])=>a[4])
   if(tab===4)boxes=data.land.filter(r=>[from,to].includes(r.year)).map(r=>r.box70)
   if(tab===3||tab===7)boxes=(tab===3?data.capital.filter(r=>r.county===code):visible).filter(r=>finite(r.lon)).map(r=>[r.lon,r.lat,r.lon,r.lat])
   if(!boxes.length)return home()
   map.fit(boxes.reduce((a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]),15)
 }
 function setCounty(id,keep=false){
   if(!geo[id])return
   $('peek').hidden=true;arming=false
   code=id;map.county=county();$('place').value=county();stage=category='';selected='';activeAsset=null;selectedProj=null;cell=-1
   sync();if(!keep)home();render()
 }
 function show(t){
   if(demo&&![6,9].includes(t)){code='47165';$('place').value=map.county=county()}
   tab=t;arming=false;swipe=false;$('peek').hidden=true;document.querySelector('aside').scrollTop=0
   sync()
   if([6,9,2,4].includes(tab)||([1,5,8].includes(tab)&&site()))fit()
   else if([1,5,8].includes(tab))home()
   else if([0,3,7].includes(tab))home()
   render()
 }
 let publicSettings
 function switchMode(){
   if(!demo)previous=code
   if(!demo&&$('mode').value==='demo'){
     publicSettings={budget,rain,runoff,threshold,shock,horizon,weights:{...weights},siteWeights:{...siteWeights},layers:[...layers],marketMode,landMode}
     budget=3500000;rain=50;runoff=.6;threshold=35;shock=0;horizon=5
     for(const k in weights)weights[k]=25
     for(const k in siteWeights)siteWeights[k]=1
     for(const k of ['bridge','road','wetland','flood','restriction','soil','zoning'])layers.add(k)
     marketMode='opportunity';landMode='changes'
   }else if(demo&&$('mode').value!=='demo'&&publicSettings){
     ({budget,rain,runoff,threshold,shock,horizon,marketMode,landMode}=publicSettings)
     Object.assign(weights,publicSettings.weights);Object.assign(siteWeights,publicSettings.siteWeights)
     layers.clear();for(const k of publicSettings.layers)layers.add(k)
   }
   demo=$('mode').value==='demo'
   code=demo?'47165':previous
   gridId='';cell=-1;selected='';stage=category=filter='';selectedProj=activeAsset=null;from=to=0
   $('place').disabled=demo;$('load').disabled=demo
   map.county=county();$('place').value=county()
   map.base=$('base').value='atlas';$('base').disabled=demo
   show(tab);if(![6,9].includes(tab))fit()
 }
 function move(){
   if(!ready)return
   $('peek').hidden=true
   if(tab===0)panel()
 }
 function clickMap(pt,r){
   if(arming){
     arming=false;panel();return form('sites',null,pt)
   }
   if(tab===2&&model){
     cell=model.index(pt);if(cell<0)toast('Choose a point inside the elevation grid')
     render();return
   }
   if([6,9].includes(tab)){
     const match=regions.find(([,a])=>inside(pt,a[5]))
     if(match&&!demo)setCounty(match[0].id,true)
     else if(match){code=match[0].id;map.county=county();$('place').value=county();sync();render()}
     return
   }
   if(r)return pick(r)
   if([0,1,5,8].includes(tab)){
     const candidates=extra.filter(f=>layers.has(f.kind)&&overlaps(f.box70,[pt[0]-.01,pt[1]-.01,pt[0]+.01,pt[1]+.01]))
     const near=candidates.filter(f=>f.kind==='road').map(f=>[P.assess({lon:pt[0],lat:pt[1],radius:1},[f]).distance,f]).filter(a=>finite(a[0])).sort((a,b)=>a[0]-b[0])[0]
     if(near&&finite(near[0])&&near[0]<Math.min(500,1400000/2**map.z))return pick(near[1])
     const poly=candidates.find(f=>/Polygon/.test(P.geom(f).type)&&T.booleanPointInPolygon(pt,P.geom(f)))
     if(poly)return pick(poly)
   }
   $('peek').hidden=true
 }
 function inside([x,y],rings){
   let yes=false
   for(const p of rings)for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
     const xi=p[i]/1e5,yi=p[i+1]/1e5,xj=p[j]/1e5,yj=p[j+1]/1e5
     if((yi>y)!==(yj>y)&&x<xi+(xj-xi)*(y-yi)/(yj-yi))yes=!yes
   }
   return yes
 }
 function pick(r){
   if(data.sites.includes(r)){selected=r.id;sync();render();return}
   if(data.projects.includes(r)){selectedProj=r;panel();return}
   if(data.capital.includes(r))return form('capital',r)
   activeAsset=r;$('peek').hidden=false;$('peek').innerHTML=btn('dismiss','×')+assetInfo(r)
   if(tab===0)panel()
   map.paint()
 }
 function overlay(c,{xy,path,label,box,picks}){
   function shape(g,col,opacity='45',width=1.6){
     c.beginPath();path(c,g)
     if(g.type.includes('Polygon')){c.fillStyle=col+opacity;c.fill('evenodd')}
     c.strokeStyle=col;c.lineWidth=width;c.stroke()
   }
   function pin(p,col,r,name,rad=7){
     const [x,y]=xy(p)
     if(x<0||y<0||x>c.canvas.clientWidth||y>c.canvas.clientHeight)return
     c.beginPath();c.arc(x,y,rad+5,0,Math.PI*2);c.fillStyle=col+'33';c.fill()
     c.beginPath();c.arc(x,y,rad,0,Math.PI*2);c.fillStyle=col;c.fill();c.strokeStyle='#081725';c.lineWidth=2;c.stroke()
     if(name)label(name,x,y-14,'#ffffff',11)
     if(r)picks.push({x,y,f:r})
   }
   if(tab===6||tab===9){
     for(const [r,entry] of regions){
       const [,st,x,y,b,rings]=entry;if(!overlaps(box,b))continue
       const value=tab===6?r[marketMode]:P.forecast(r,shock,horizon).path.at(-1).demand
       const col=heat(tab===6&&marketMode==='rate'?100+value*10:tab===6&&marketMode==='density'?value*5:value)
       c.beginPath()
       for(const line of rings)for(let j=0;j<line.length;j+=2){const p=xy([line[j]/1e5,line[j+1]/1e5]);j?c.lineTo(...p):c.moveTo(...p)}
       c.fillStyle=col+'aa';c.fill('evenodd');c.lineWidth=code===r.id?2.5:1;c.strokeStyle=code===r.id?'#fff':'#0a1a2d';c.stroke()
     }
     for(const [r,entry] of regions){
       const [x,y]=xy(entry.slice(2,4)),v=tab===6?r[marketMode]:P.forecast(r,shock,horizon).path.at(-1).demand
       label((geo[r.id]?.[2]||r.name).split(' County')[0],x,y-3,'#fff',11)
       label(fmt(v,1)+(tab===6&&marketMode==='rate'?'%':''),x,y+12,'#fff',11)
     }
     return
   }
   if(tab===2&&model){
     const {at,a,acc,lo,hi,down,W,H,grid,hotspots}=model
     const [w,s,e,n]=grid.bounds,[l,t]=xy([w,n]),[right,b]=xy([e,s]),dx=(right-l)/W
     const highlight=cell>=0?model.upstream(cell):new Set()
     for(let i=0;i<a.length;i++){
       const col=(a[i]-lo)/Math.max(1,hi-lo),[x,y]=xy(at(i))
       c.fillStyle=highlight.has(i)?'#efc771b0':'hsla('+(200-col*165)+',40%,'+(21+col*30)+'%,.84)'
       c.fillRect(x-dx/2,y-(b-t)/H/2,dx+1,(b-t)/H+1)
     }
     c.lineCap='round'
     for(let i=0;i<a.length;i++)if(acc[i]>=threshold&&down[i]>=0){
       c.beginPath();c.moveTo(...xy(at(i)));c.lineTo(...xy(at(down[i])));c.strokeStyle='#71ecff';c.lineWidth=Math.min(6,1+Math.log(acc[i]/threshold));c.stroke()
     }
     for(const i of hotspots)pin(at(i),'#fc9166',null,null,4)
     if(cell>=0){const coords=model.trace(cell).map(at);if(coords.length>1)shape({type:'LineString',coordinates:coords},'#ffe29f','',4);pin(at(cell),'#ffcc6d',null,'Outlet')}
     return
   }
   if(tab===4){
     if(landMode==='changes')for(const m of moves)if(m.from!==m.to)shape(m.geometry,color[m.to]||'#b280fa','99')
     if(landMode!=='changes')for(const r of data.land)if(r.year===(landMode==='before'?from:to))shape(P.geom(r),color[r.use]||'#b280fa','99')
     return
   }
   if(tab===7||tab===3){
     for(const r of tab===7?visible:hot)if(finite(r.lon))pin(P.location(r),tab===7?r.status==='Construction'?color.Fair:color.Good:r.funded?color.Good:color.Unknown,tab===3?data.capital.find(x=>x.id===r.id):r,map.z>12?r.name:'')
     return
   }
   for(const f of extra){
     if(!layers.has(f.kind)||!overlaps(f.box70,box))continue
     const g=P.geom(f),col=['bridge','road'].includes(f.kind)?color[P.condition(f)]:f.kind==='flood'&&f.sfha===false?'#8299b3':color[f.kind]
     if(g.type==='Point')pin(g.coordinates,col,f,map.z>12?f.name:'',activeAsset===f?10:6)
     else shape(g,col,f.kind==='flood'&&!f.sfha?'10':'48',f===activeAsset?4:f.kind==='road'?2.5:1)
   }
   if(tab!==0){
     if(screen)shape(screen.zone.geometry,'#ffcb86','2d',2)
     sites().forEach((s,i)=>pin(P.location(s),tab===8?band(risk[s.id]?.score):s===site()?color.Fair:'#a1f7f1',s,s.name,9))
   }
 }
 function render(){
   if(!ready)return
   document.body.classList.toggle('biz',tab>=5)
   $('civil').className=tab<5?'active':''
   $('business').className=tab>=5?'active':''
   $('tabs').innerHTML=tabs.map(([icon,name],i)=>(i<5)===(tab<5)?btn('tab:'+i,svg(icon)+name,i===tab?'active':''):'').join('')
   $('contextNote').textContent=demo?'EXERCISE • All records are fictional':data.markets.length+' markets · '+data.assets.length+' assets · '+data.projects.length+' listings'
   $('tag').textContent=arming?'SELECT A LOCATION':demo?'EXERCISE ONLY':county()
   $('base').disabled=demo||swipe
   map.hideCountyLabel=demo||[2,4,6,9].includes(tab)
   map.towns=map.hideCountyLabel?[]:map.locations
   map.compare=swipe;$('comparison').hidden=!swipe;$('legend').hidden=swipe
   map.extraCredit=tab===2&&model?' • '+model.grid.source:''
   const legends=[[color.Good,'Good'],[color.Fair,'Fair'],[color.Poor,'Poor'],[color.Unknown,'Unknown'],[color.flood,'Flood zone']]
   const legend=tab===2?[['#71ecff','Flow'],['#efc771','Catchment'],['#fc9166','Review']]:tab===3?[[color.Good,'In budget'],[color.Unknown,'Deferred']]:tab===4?['Developed','Open','Erosion','Water'].map(k=>[color[k],k]):tab===6||tab===9?[[heat(80),'Lower'],[heat(95),'Middle'],[heat(120),'Higher'],[heat(150),'Highest']]:tab===7?[[color.Fair,'Construction'],[color.Good,'Other status']]:tab===8?[[color.Good,'Below 40'],[color.Fair,'40–69'],[color.Poor,'70+'],[color.Unknown,'No data']]:legends
   $('legend').innerHTML=legend.map(([c,n])=>'<span class="key">'+dot(c)+n+'</span>').join('')
   extra=data.assets.slice().sort((a,b)=>Number(P.geom(a).type==='Point')-Number(P.geom(b).type==='Point'))
   panel();map.paint()
 }
 function panel(){
   const heads=['Infrastructure condition','Project feasibility','Stormwater & watersheds','Capital improvements','Historical change','Site selection','Market opportunity','Development pipeline','Business risk profiles','Economic forecasting']
   $('panel').innerHTML='<div class="eye">'+(tab<5?'Civil engineering':'Business development')+' &nbsp;/&nbsp; 0'+(tab%5+1)+'</div><h1>'+heads[tab]+'</h1>'+
     (demo?warn('Fictional Gallatin exercise. All observations, sites and results are simulated.'):err?warn(esc(err)):'')+
     [atlas,feasibility,water,capital,change,selection,opportunity,pipeline,risks,forecast][tab]()
   on('site',id=>{selected=id;sync();render();map.jump(P.location(site()),14)})
   on('filter',v=>{filter=v;panel()})
   on('grid',v=>{gridId=v;cell=-1;sync();render();fit()})
   on('threshold',v=>{threshold=+v;render()})
   on('budget',v=>{budget=Math.max(0,+v);render()})
   on('runoff',v=>{runoff=P.clip(+v,0,1);render()})
   on('rain',v=>{rain=P.clip(+v,0,1000);render()})
   on('horizon',v=>{horizon=+v;render()})
   on('shock',v=>{shock=P.clip(+v,-15,15);render()})
   on('metric',v=>{marketMode=v;render()})
   on('category',v=>{category=v;sync();render()})
   on('stage',v=>{stage=v;sync();render()})
   on('from',v=>{from=+v;sync();render()})
   on('to',v=>{to=+v;sync();render()})
   for(const i of [0,1])on('date'+i,v=>{
     if(!v||(i===0?v>=map.dates[1]:v<=map.dates[0])){toast('Choose dates in chronological order');panel();return}
     map.dates[i]=v;map.paint()
   })
   for(const el of document.querySelectorAll('[data-weight]'))el.onchange=()=>{(tab===3?weights:siteWeights)[el.dataset.weight]=P.clip(+el.value);render()}
   for(const el of document.querySelectorAll('[data-layer]'))el.onchange=()=>{layers[el.checked?'add':'delete'](el.dataset.layer);panel();map.paint()}
 }
 const num=(label,id,val,min=0,max=1e12,step=1)=>'<label>'+label+'<input type="number" id="'+id+'" value="'+val+'" min="'+min+'" max="'+max+'" step="'+step+'"></label>'
 const sliders=obj=>'<details><summary>Adjust weights</summary><div class="split">'+Object.entries(obj).map(([k,v])=>'<label>'+title(k)+'<input type="number" min="0" max="100" data-weight="'+k+'" value="'+v+'"></label>').join('')+'</div><small>Change a value and press Enter. Zero excludes a criterion.</small></details>'
 function loaders(keys){
   if(demo)return ''
   return '<div class="bar">'+keys.map(k=>btn('fetch:'+k,pending.has(k)?'Loading…':({bridge:'Bridges',road:'Roads + IRI',wetland:'Wetlands',soil:'Site soil',flood:'Flood zones',terrain:'Elevation'})[k])).join('')+'</div>'+
     keys.filter(k=>sources[k]).map(k=>'<small>'+esc(sources[k])+'</small>').join('')
 }
 function assetInfo(r){
   const facts=r.kind==='bridge'?[['Structure',r.id],['Condition',P.condition(r)],['Inspection',r.inspect],['Built',r.built],['Rehabilitation',r.rehab],['Deck / super / sub',[r.deck,r.super,r.sub].map(x=>x??'—').join(' / ')],['Culvert',r.culvert]]:
   r.kind==='road'?[['Ride quality',P.condition(r)],['IRI · in/mi',fmt(r.iri,1)],['AADT',fmt(r.traffic)]]:r.kind==='soil'?[['Hydrologic group',r.group],['Drainage',r.drain]]:[['Layer',title(r.kind)],['Notes',r.notes]]
   return '<b>'+esc(r.name)+'</b>'+kv(facts)+linkRow(r)+'<h2>Recorded work</h2>'+
     ((r.history||[]).length?r.history.map(v=>'<p>'+esc(v.date)+' · '+esc(v.action)+'<br>'+esc(v.source||r.source)+'</p>').join(''):'<p>No additional work records loaded.</p>')+
     btn('work:'+data.assets.indexOf(r),'Log work','wide')
 }
 function atlas(){
   const rows=data.assets.filter(r=>layers.has(r.kind)&&overlaps(r.box70,map.bounds())&&(!filter||r.kind===filter||P.condition(r)===filter&&['bridge','road'].includes(r.kind)))
   const n=k=>rows.filter(r=>r.kind===k).length
   return '<p>Choose a bridge or road for inspection details and maintenance history.</p>'+
    metrics([[fmt(n('bridge')),'Bridges in view'],[fmt(n('road')),'Road segments'],[fmt(rows.filter(r=>P.condition(r)==='Poor').length),'Poor ratings'],[n('flood'),'Flood polygons']])+
    (demo?'':hint('Offline sample · 42 Sumner County structures. Load public records for the current map view.')+loaders(['bridge','road','flood','wetland']))+
    '<h2>Visible layers</h2><div class="switches">'+['bridge','road','flood','wetland','restriction','zoning','soil'].map(k=>'<label><input data-layer="'+k+'" type="checkbox" '+(layers.has(k)?'checked':'')+'>'+title(k)+'</label>').join('')+'</div>'+
    '<p>Road colors use roughness only. A bridge rating describes the inventory inspection. Check current restrictions with its owner.</p>'+
    choose('filter',[['','All visible assets'],'Good','Fair','Poor','Unknown','bridge','road','flood','wetland'],filter)+
    '<div class="scroll">'+rows.map(r=>row('asset:'+data.assets.indexOf(r),['road','bridge'].includes(r.kind)?color[P.condition(r)]:color[r.kind],r.name,r.id+' · '+(r.inspect||r.source),['bridge','road'].includes(r.kind)?P.condition(r):'›')).join('')+'</div>'+
    (rows.length?'':'<p>No matching records. Zoom out or request a layer.</p>')
 }
 function siteMenu(){
   return (site()?choose('site',sites().map(r=>[r.id,r.name]),site().id):'')+
    '<div class="bar">'+btn('addSite',arming?'Cancel placement':'＋ Pin a site','primary')+(site()?btn('editSite','Edit site'):'')+'</div>'+
    (arming?hint('Click the site center on the map. Confirm the county before saving.'):'')
 }
 function feasibility(){
   if(!site())return siteMenu()+hint('Add a proposed construction site, then load the terrain, site soil, road and environmental layers. You can also import local overlays.')+btn('exercise','Try exercise','wide')
   const a=screen,s=site(),names=k=>a.hits.filter(r=>r.kind===k).map(r=>r.name).join(' · ')||'No match in loaded data'
   return siteMenu()+'<small>'+esc(s.source)+' · '+fmt(s.radius)+' m radius</small>'+loaders(['terrain','soil','wetland','flood','road'])+
    metrics([[pct(a.slope),'Downhill grade at pin'],[fmt(a.drain,2),'Upstream hectares'],[fmt(a.distance),'Nearest road · m'],[a.soil?.group||'—','Soil group']])+
    kv([['Soil map unit',a.soil?.name],['Drainage',a.soil?.drain],['Receiving point',a.slope==null?'Unknown':a.sink?'Local low or flat':'Downhill path'],['Road',a.road?.name],['Flood zones',names('flood')],['Wetland inventory',names('wetland')],['Restrictions',names('restriction')],['Zoning',names('zoning')]])+
    (a.hits.some(r=>r.kind==='wetland'||r.kind==='restriction'||r.sfha===true)||a.sink?warn('Review the mapped constraints or low point with a qualified professional before relying on this site.'):hint('Screening only. A missing intersection does not establish clearance.'))+
    '<p>Check parcel boundaries, legal access, soil borings, wetland delineation, drainage infrastructure and applicable ordinances. The soil query samples the center. Nearest road uses loaded segments within 5 km.</p>'+
    '<div class="bar">'+btn('traceSite','Trace runoff')+btn('tab:5','Compare sites')+'</div>'
 }
 function water(){
   if(!model)return '<p>Frame a project area and load terrain, or import a north-up elevation grid in meters.</p>'+loaders(['terrain'])+btn('exercise','Explore a training watershed','wide')
   const m=model,area=i=>m.acc[i]*m.dx*m.dy/10000
   return choose('grid',data.grids.map(g=>[g.id,g.name]),gridId)+loaders(['terrain'])+
    '<p>'+esc(m.grid.source)+' · '+fmt(m.dx,1)+' × '+fmt(m.dy,1)+' m cells. Select an outlet on the map to highlight the contributing cells and trace the downstream route.</p>'+
    '<label>Minimum contributing cells · '+threshold+'<input id="threshold" type="range" min="2" max="300" value="'+threshold+'"></label>'+
    '<div class="split">'+num('Rainfall · mm','rain',rain,0,1000)+num('Runoff fraction','runoff',runoff,0,1,.05)+'</div>'+
    (cell>=0?metrics([[fmt(m.a[cell],1),'Elevation · m'],[fmt(area(cell),2),'Contributing ha'],[fmt(area(cell)*10*rain*runoff),'Scenario runoff · m³'],[pct(m.grade[cell]*100),'Downhill grade']])+
      hint(m.edge(m.trace(cell).at(-1))?'Route reaches the grid edge.':'Route stops at a local low or flat. Check for storage or an unmapped outlet.'):'')+
    '<h2>Locations for model review</h2><small>Ranked by upstream cells, with nearby points grouped.</small>'+
    (m.hotspots.map(i=>row('cell:'+i,'#fc9166',m.down[i]<0?'Low point or flat':'Concentrated flow',m.at(i).slice().reverse().map(v=>v.toFixed(5)).join(', '),fmt(area(i),2)+' ha')).join('')||'<p>No distinct concentrations found.</p>')+
    warn('The eight-neighbor terrain model stops at flats and grid edges. Runoff volume excludes routing time, culverts and pipe networks. Use detailed hydraulic modeling for design.')
 }
 function capital(){
   const list=data.capital.filter(r=>r.county===code),result=P.capital(list,weights,budget);hot=result.ranked
   return '<p>Compare one-time costs, people served, resilience and public need in '+esc(county())+'.</p>'+
    num('Budget · USD','budget',budget)+metrics([[fmt(hot.filter(r=>r.funded).length)+' / '+hot.length,'Projects funded'],[money(result.left),'Unallocated']])+sliders(weights)+btn('newCapital','＋ Add project','primary wide')+
    (hot.length?hot.map(r=>row('capital:'+data.capital.findIndex(x=>x.id===r.id),r.funded?color.Good:color.Unknown,r.name,money(r.cost)+' · '+fmt(r.demand)+' served · '+(r.funded?'Funded':'Deferred'),fmt(r.score,1))+bar(r.score,r.funded?color.Good:color.Unknown)+
     '<small>Resilience '+r.resilience+' · Need '+r.need+'</small>').join(''):hint('Add proposals or use Exercise for a four-project comparison.'))+
    '<p>Scores use the largest cost and demand in this list for scaling. Lower cost earns more points. The planner funds the highest scores that fit in order. It does not optimize every possible combination.</p>'
 }
 function change(){
   const years=[...new Set(data.land.map(r=>r.year))].sort((a,b)=>a-b)
   const gain=use=>moves.filter(x=>x.to===use&&x.from!==use).reduce((n,x)=>n+x.area,0)
   const total=moves.reduce((n,x)=>n+x.area,0)
   const groups=new Map()
   for(const m of moves){const k=m.from+' → '+m.to;groups.set(k,(groups.get(k)||0)+m.area)}
   return '<p>Compare dated land surveys or swipe between satellite scenes. Reported area changes use shared coverage across all loaded surveys, independent of the selected county.</p>'+
    (!demo?btn('swipe',swipe?'Return to land polygons':'Compare NASA satellite scenes','wide'):'')+
    (swipe?'<div class="split">'+map.dates.map((d,i)=>'<label>'+['Before','After'][i]+' · UTC<input type="date" id="date'+i+'" value="'+d+'"></label>').join('')+'</div><p>VIIRS daily true color · regional detail. Seasonal cover, clouds and gaps may mask change.</p>':'')+
    (years.length>=2?'<h2>Land survey years</h2><div class="bar">'+choose('from',years,from)+choose('to',years,to)+'</div>'+
      (changeError?warn(esc(changeError)):from>=to?warn('Choose the earlier survey first.'):total?
       '<div class="bar">'+['before','changes','after'].map(k=>btn('land:'+k,title(k),landMode===k?'on':'')).join('')+'</div>'+
       metrics([[fmt(total,2),'Overlap · ha'],[fmt(gain('Developed'),2),'New development · ha'],[fmt(gain('Erosion'),2),'New erosion class · ha'],[fmt(moves.filter(r=>r.to!==r.from).reduce((n,r)=>n+r.area,0),2),'Changed · ha']])+
       kv([...groups].map(([k,v])=>[k,fmt(v,2)+' ha'])):hint('No common survey footprint.')):hint('Import two dated land-use surveys or select Exercise to compare development and erosion polygons.'))+
    '<p>New erosion is the area newly classified as Erosion by a survey. Color differences in satellite images alone cannot confirm soil loss.</p>'+
    (mkt()?'<h2>Development context</h2>'+kv([['2010 residents',fmt(mkt().p10)],['2020 residents',fmt(mkt().p20)],['2025 residents',fmt(mkt().pop)],['2025 building permits',fmt(mkt().permits)]])+linkRow(mkt()):'')
 }
 function marketInfo(m){
   return m?'<h2>'+esc(m.name)+'</h2>'+kv([['Population 2025',fmt(m.pop)],['Labor participation',pct(m.labor)],['Household broadband',pct(m.broadband)],['Median household income',money(m.income)],['Employer locations',fmt(m.firms)],['Employment',fmt(m.jobs)],['Building permits 2025',fmt(m.permits)]])+linkRow(m)+'<p>'+timeDesc+'.</p>':hint('No market profile for this county. Import county data or select a covered market.')
 }
 function peerMenu(){
   return choose('peer',[['','Choose a market…'],...data.markets.map(r=>[r.id,r.name])],code)
 }
 function selection(){
   const pool=data.sites.map(s=>{
     const m=data.markets.find(r=>r.id===s.county),a=P.assess(s,data.assets,model),v=P.siteInputs(s,m,a)
     return {s,v,a,...P.weighted(v,siteWeights)}
   }).sort((a,b)=>(b.score??-1)-(a.score??-1))
   return siteMenu()+sliders(siteWeights)+'<h2>Candidate comparison</h2>'+
    (pool.map(r=>row('select:'+data.sites.indexOf(r.s),r.s===site()?color.Fair:color.Good,r.s.name,(geo[r.s.county]?.[2]||r.s.county)+' · '+r.known+'/'+r.possible+' criteria',fmt(r.score,1))+
     bar(r.score,'#f6bd78')+(r.missing.length?'<small>Missing · '+esc(r.missing.join(', '))+'</small>':'')+
     '<details><summary>Criterion scores</summary>'+kv(Object.entries(r.v).map(([k,v])=>[title(k),fmt(v,1)]))+kv([['Traffic · vehicles/day',fmt(r.s.traffic??r.a.road?.traffic)],['Nearest road · m',fmt(r.a.distance)]])+linkRow(r.s)+'</details>').join('')||hint('Pin two candidate sites or select Exercise to compare three locations.'))+
     '<p>Compare sites with equal coverage. Only known criteria contribute. The road search uses loaded segments within 5 km. Broadband measures household subscriptions. Check serving utilities and legal use with local authorities.</p>'+
     '<details><summary>How site scores work</summary><p>Labor participation and broadband use county percentages. Household income reaches 100 points at $120,000. Traffic reaches 100 at 30,000 vehicles per day. Road proximity falls to zero at 1 km. Your access and traffic inputs take priority. Utility and zoning ratings come from the site record.</p></details>'+peerMenu()+marketInfo(mkt())
 }
 function opportunity(){
   const metric=marketMode
   return peerMenu()+'<p>US county comparison within the selected state. Select a shaded county or list entry.</p>'+
    choose('metric',[['opportunity','Demand pressure index'],['rate','Population growth · annual %'],['density','Employer locations per 1,000']],metric)+
    (market.length?'<h2>Peer comparison · '+market.length+'</h2><div class="scroll">'+[...market].sort((a,b)=>b[metric]-a[metric]).map(r=>row('peer:'+r.id,heat(metric==='rate'?100+r.rate*10:metric==='density'?r.density*5:r.opportunity),r.name.split(' County')[0],pct(r.rate)+' annual growth · '+fmt(r.density,1)+' / 1,000',fmt(r[metric],1))).join('')+'</div>':'')+
    hint('100 represents the peer median of residents × household income per employer location before three years of population growth. High values suggest places to research for unmet demand. All sectors are combined.')+
    '<p>Demand pressure bands · below 90, 90–109, 110–140, above 140. Growth bands use −1%, 1% and 4%. Density bands use 18, 22 and 28. No estimate outside covered counties.</p>'+marketInfo(mkt())
 }
 function pipeline(){
   const all=data.projects.filter(r=>r.county===code),r=selectedProj
   const counts=new Map()
   for(const project of data.projects)counts.set(project.county,(counts.get(project.county)||0)+1)
   const choices=[...counts].filter(([id])=>geo[id]).map(([id,n])=>[id,geo[id][2]+' · '+n]).sort((a,b)=>a[1].localeCompare(b[1]))
   return choose('peer',[['','Counties with projects…'],...choices],code)+'<p>Track announcements through construction. A project can have several phases. A planning approval alone does not establish a permit.</p>'+
    metrics([[all.length,'County listings'],[all.filter(r=>r.status==='Construction').length,'Construction listings']])+
    '<div class="bar">'+choose('category',[['','All sectors'],...P.categories],category)+choose('stage',[['','All phases'],...P.stages],stage)+'</div>'+
    btn('newProject','＋ Add project or permit','primary wide')+
    (r?'<div class="info"><b>'+esc(r.name)+'</b>'+kv([['Sector',r.category],['Permit',r.permit||'Unknown'],['Location',r.notes||r.precision||'County only'],['Map point',finite(r.lon)?'Available':'No verified point']])+
       [...(r.history||[]),{date:r.date,status:r.status,source:r.source}].map(h=>'<p>'+esc(h.date)+' · '+esc(h.status)+' · '+esc(h.source||r.source)+(h.permit?' · '+esc(h.permit):'')+'</p>').join('')+linkRow(r)+btn('editProject','Update record','wide')+'</div>':'')+
    '<h2>Matching records · '+visible.length+'</h2><div class="scroll">'+visible.map(r=>row('project:'+data.projects.indexOf(r),r.status==='Construction'?color.Fair:color.Good,r.name,r.category+' · '+r.status+' · '+r.date)).join('')+'</div>'+
    (!demo?'<p>Includes selected Gallatin city listings dated July 22, 2026 and the existing data center archive. Only listings with coordinates appear on the map. Verify approximate locations and check for duplicate phases.</p>':'')
 }
 function risks(){
   risk=Object.create(null)
   const pool=sites().map(s=>{
     const v=P.risks(s,mkt(),P.assess(s,data.assets,model)),out=P.weighted(v,{flood:1,outages:1,labor:1,delays:1})
     risk[s.id]=out;return {s,v,...out}
   })
   return siteMenu()+'<p>Higher means more exposure. Missing observations carry no score. These are screening indices, not event probabilities.</p>'+
    (pool.map(({s,v,score,known})=>'<h2>'+esc(s.name)+' · '+fmt(score,1)+' / 100</h2><small>'+known+' of 4 factors · '+esc(s.source)+'</small>'+
      Object.entries(v).map(([k,n])=>'<div class="spread"><small>'+({flood:'Flood exposure',outages:'Utility disruption',labor:'Labor pressure',delays:'Supply delays'})[k]+'</small><b>'+fmt(n,1)+'</b></div>'+bar(n,band(n))).join('')+
      (finite(v.labor)&&s.laborRisk==null?'<p>Labor proxy uses the share outside the workforce. It cannot establish shortages.</p>':'')+
      (s.floodRisk==null&&v.flood!=null?'<p>100 flags a mapped special flood hazard intersection. It does not predict inundation.</p>':'')).join('')||hint('Add site risk ratings or choose Exercise.'))+
    '<h2>Regional context</h2>'+kv([['Archived flood reports',demo?'Exercise':fmt(archive?.filter(f=>f.properties.county===code&&/flood/i.test(f.properties.name)).length)],['Labor participation',pct(mkt()?.labor)],['Employer locations',fmt(mkt()?.firms)]])+
    outageContext()+'<p>Flood reports are dated observations in the 30-day archive, which can include repeat reports. No record does not mean no flooding. Use Recovery to review dated disruptions.</p><a href="recovery.html">Open recovery dashboard ↗</a>'
 }
 function forecast(){
   const m=mkt()
   if(!m)return peerMenu()+marketInfo(null)
   const f=P.forecast(m,shock,horizon),p=f.path,last=p.at(-1)
   const limit=Math.max(...p.map(v=>v.high),101),low=Math.min(...p.map(v=>v.low),99)
   const xy=(i,n)=>(30+296*i/horizon)+','+(130-100*(n-low)/(limit-low))
   const points=k=>p.map((v,i)=>xy(i,v[k]))
   const graph='<svg viewBox="0 0 356 156" class="graph" role="img" aria-label="Demand index scenarios"><polygon fill="#f6bd7826" points="'+[...points('high'),...points('low').reverse()].join(' ')+'"/><polyline fill="none" stroke="#ffbd78" stroke-width="3" points="'+points('demand').join(' ')+'"/><g font-size="11" fill="#b7ccdd"><text x="15" y="147">2025</text><text x="305" y="147">'+last.year+'</text><text x="15" y="18">Demand · 2025 = 100</text></g></svg>'
   return peerMenu()+'<div class="bar"><label>Years ahead'+choose('horizon',[1,3,5,10],horizon)+'</label>'+num('Annual demand adjustment %','shock',shock,-15,15,.5)+'</div>'+
    metrics([[fmt(last.population),last.year+' population'],[fmt(last.demand,1),'Demand index'],[pct(f.trend),'Blended annual growth'],[pct(f.adjust),'Signal adjustment']])+graph+
    '<p>Shading varies demand growth by ±2 percentage points each year. It is a sensitivity range, not a confidence interval.</p>'+
    kv(p.map(v=>[String(v.year),fmt(v.population)+' people · '+fmt(v.demand,1)]))+
    kv([['2010–20 annual',pct(f.prior)],['2020–25 annual',pct(f.recent)],[m.pulse!=null?(m.indicator||'Local indicator'):'Employment 2022–23',pct(m.pulse??m.signal)]])+
    '<p>The population scenario blends 70% recent and 30% earlier growth. A tenth of the employment change or supplied indicator, capped at ±2 points, adjusts demand for two years. Missing indicators have no adjustment.</p>'+
    btn('indicator','Enter an updated indicator','wide')+'<p>Exploratory scenario anchored to 2025. It has no measured forecast accuracy.</p>'+linkRow(m)
 }
 function field(label,k,v='',type='text',required=false){
   return '<label>'+esc(label)+'<input name="'+k+'" type="'+type+'" value="'+esc(v??'')+'" '+(type==='number'?'step="any"':'maxlength="220"')+(required?' required':'')+'></label>'
 }
 function submit(title,html,fn){
   dialog('<h2>'+esc(title)+'</h2><form id="edit">'+html+'<p id="formError" class="error"></p><button class="primary wide">Save to workspace</button></form>')
   $('edit').onsubmit=e=>{
     e.preventDefault()
     const values=Object.fromEntries(new FormData(e.target))
     for(const el of e.target.querySelectorAll('input[type=number]'))values[el.name]=el.value===''?null:Number(el.value)
     try{fn(values);$('dialog').close();save();sync();render()}catch(e){$('formError').textContent=e.message}
   }
 }
 function upsert(k,r){
   P.valid({[k]:[r]})
   if(r.county&&!geo[r.county])throw Error('Unknown county FIPS')
   const w=workspace()
   w[k]=[...w[k].filter(x=>x.id!==r.id),r]
 }
 function form(k,r,pt){
   const isSite=k==='sites',project=k==='projects'
   const coords=pt||[r?.lon,r?.lat]
   const def=pt?Object.entries(geo).find(([id])=>{const b=boundaries.get(id);return b&&overlaps(b[4],[...pt,...pt])&&inside(pt,b[5])})?.[0]:null
   let html=field('Name','name',r?.name,'text',true)+field('County FIPS','county',r?.county||def||code,'text',true)+
      '<div class="split">'+field('Longitude','lon',coords[0],'number',isSite)+field('Latitude','lat',coords[1],'number',isSite)+'</div>'
   if(isSite)html+='<p>Utilities, zoning and access use 100 for best suitability. Risk inputs use 100 for greatest exposure. Leave unverified ratings empty.</p><div class="split">'+[['Radius · m','radius'],['Vehicles/day','traffic'],['Utilities','utilities'],['Zoning fit','zoning'],['Access','access'],['Flood risk','floodRisk'],['Outage risk','outageRisk'],['Labor risk','laborRisk'],['Supply delay risk','delayRisk']].map(([l,f])=>field(l,f,r?.[f]??(f==='radius'?250:''),'number',f==='radius')).join('')+'</div>'
   else if(project)html+='<label>Sector<select name="category">'+opts(P.categories,r?.category)+'</select></label><label>Status<select name="status">'+opts(P.stages,r?.status)+'</select></label>'+field('Observation date','date',today(),'date',true)+field('Permit number','permit',r?.permit)+field('Location or phase','notes',r?.notes)+field('Source URL','url',r?.url,'url')
   else html+='<div class="split">'+[['Cost · USD','cost'],['People served','demand'],['Resilience · 0–100','resilience'],['Public need · 0–100','need']].map(([n,f])=>field(n,f,r?.[f],'number',true)).join('')+'</div>'
   html+=field('Source or basis','source',r?.source||'Local assessment','text',true)
   submit(({sites:'Candidate site',projects:'Development record',capital:'Capital proposal'})[k],html,v=>{
     const item={...r,...v,id:r?.id||'local-'+Date.now()}
     if(demo&&item.county!=='47165')throw Error('Exercise projects and sites use Sumner County, 47165')
     if(project&&r){
       if(v.date<r.date)throw Error('Enter a date on or after the existing status')
       item.history=[...(r.history||[]),{status:r.status,date:r.date,source:r.source,permit:r.permit,url:r.url,notes:r.notes}]
     }
     upsert(k,item);if(project){selectedProj=item;category=stage=''}
     if(item.county!==code){code=item.county;$('place').value=map.county=county();home()}
     if(isSite){selected=item.id;map.jump(P.location(item),14)}
   })
 }
 let archive=null,recoveryMeta
 const outageCache=new Map()
 function outageContext(){
   if(demo||!recoveryMeta)return ''
   const state=code.slice(0,2),file=recoveryMeta.power[state]
   if(!file)return hint('No power archive for this state.')
   if(!outageCache.has(file)){
     outageCache.set(file,null)
     packed('recovery/'+file).then(rows=>outageCache.set(file,rows),()=>outageCache.set(file,false))
       .then(()=>{if(!demo&&tab===8&&code.startsWith(state))panel()})
   }
   const all=outageCache.get(file)
   if(all===null)return hint('Reading the power archive…')
   if(!all)return hint('Power archive unavailable.')
   const times=recoveryMeta.scans
   const known=Recovery.powerRows(code,all[code]||[],times).filter(x=>x.affected!=null)
   const last=known.at(-1)
   const stamp=t=>new Date(t*1000).toLocaleDateString('en-US',{timeZone:'America/Chicago'})
   return kv([['Power scans with reports',known.length+' / '+times.length],['Last reported customers out',last?fmt(last.affected)+' / '+fmt(last.total):'Unknown'],['Observation · Central time',last?stamp(last.time):'—']])+'<small>MassOutage.com · Missing scans are unknown. Archived customer counts do not enter the site risk score.</small>'
 }
 async function fetchLayer(k){
   if(pending.has(k)||demo)return
   if(k==='soil'&&!site())return toast('Choose a site first')
   const box=map.bounds(),target=site()
   pending.add(k);panel()
   try{
     if(k==='terrain'){
       const grid=await D.dem(box);grid.name+=' · '+box.map(x=>x.toFixed(3)).join(', ')
       live.grids=[grid];if(!demo){gridId=grid.id;cell=-1}
       sources[k]='Mapzen • '+grid.z[0].length+' × '+grid.z.length+' samples'
     }else{
       const rows=k==='soil'?P.valid({assets:await D.soil(P.location(target))}).assets:await D.query(k,box)
       live.assets=[...live.assets.filter(r=>r.kind!==k||k==='soil'&&!rows.some(f=>f.id===r.id)),...rows]
       layers.add(k);sources[k]=D.sources[k]+' • '+rows.length+' rows • '+today()
     }
     toast(sources[k])
   }catch(e){toast(D.sources[k]+' • '+e.message+'. Previous records retained.')}
   finally{pending.delete(k);sync();render()}
 }
 function choosePeer(id){
   if(!id||!geo[id])return
   setCounty(id,tab===6||tab===9)
   if(tab===6||tab===9)fit()
 }
 function act(key){
   const [a,b]=key.split(':')
   const number=Number(b)
   switch(a){
   case 'tab':show(number);break
   case 'traceSite':{
     const target=site()
     show(2)
     if(!target)break
     const i=model?.index(P.location(target))??-1
     if(i<0){map.jump(P.location(target),14);toast('Load elevation for this site to trace runoff.')}
     else{cell=i;render()}
     break
   }
   case 'fetch':fetchLayer(b);break
   case 'asset':{
     const r=data.assets[number];map.fit(r.box70,15);pick(r);break
   }
   case 'dismiss':$('peek').hidden=true;break
   case 'work':{
     const r=data.assets[number]
     submit('Maintenance entry',field('Work date','date',today(),'date',true)+field('Work performed','action','','text',true)+field('Reference','source','','text',true),v=>{
       const item={...r,history:[...(r.history||[]),v]}
       upsert('assets',item);$('peek').hidden=true
     });break
   }
   case 'addSite':arming=!arming;render();break
   case 'editSite':form('sites',site());break
   case 'newCapital':form('capital');break
   case 'capital':form('capital',data.capital[number]);break
   case 'select':{
     const r=data.sites[number]
     if(r.county!==code)setCounty(r.county)
     selected=r.id;sync();map.jump(P.location(r),14);render();break
   }
   case 'exercise':$('mode').value='demo';switchMode();break
   case 'peer':choosePeer(b);break
   case 'cell':cell=number;render();break
   case 'land':landMode=b;swipe=false;render();break
   case 'swipe':swipe=!swipe;render();break
   case 'project':{
     const r=data.projects[number];selectedProj=r;if(finite(r.lon))map.jump(P.location(r),13);panel();document.querySelector('aside').scrollTop=0;break
   }
   case 'newProject':form('projects');break
   case 'editProject':form('projects',selectedProj);break
   case 'indicator':{
     const r=mkt()
     submit('Update market signal','<p>Enter a local year-over-year percent change, such as employment, orders or measured consumer demand. Leave blank to restore employment as the default.</p>'+field('Indicator change %','pulse',r.pulse,'number')+field('Indicator and period','indicator',r.indicator,'text'),v=>{if(v.pulse!=null&&!v.indicator.trim())throw Error('Add the indicator and period');upsert('markets',{...r,...v})});break
   }
   case 'export':{
     const file=b==='local'?workspace():b==='full'?data:{reportOnly:true,county:code,mode:demo?'Exercise':'Public and local',created:new Date().toISOString(),figureNotes:'Exploratory. Check PLANNING.md for coverage and assumptions.',market,forecast:mkt()?P.forecast(mkt(),shock,horizon):null,shock,horizon,weights,siteWeights,budget,
        capital:P.capital(data.capital.filter(r=>r.county===code),weights,budget),
        sites:data.sites.map(r=>{const m=data.markets.find(x=>x.id===r.county),a=P.assess(r,data.assets,model),v=P.siteInputs(r,m,a),risks=P.risks(r,m,a);return {site:r,assessment:a,inputs:v,suitability:P.weighted(v,siteWeights),risk:risks,riskSummary:P.weighted(risks,{flood:1,outages:1,labor:1,delays:1})}}),
        projects:visible,landChanges:tab===4?moves:[],from,to,runoff:cell>=0&&model?{point:model.at(cell),path:model.trace(cell).map(model.at),rain,runoff,volumeM3:model.acc[cell]*model.dx*model.dy*rain/1000*runoff,grid:model.grid.name}:null}
     exportFile('Omniscope-7-'+(demo?'exercise-':'')+b+'-'+code+'.json',{...file,exercise:demo})
     $('dialog').close();break
   }
   case 'clear':
     $('content').innerHTML='<h2>Clear local planning records?</h2><p>Export a backup first. The public records and Recovery workspace are unaffected.</p>'+btn('confirmClear','Clear saved edits','wide');break
   case 'confirmClear':local=P.blank();save();$('dialog').close();selectedProj=activeAsset=null;cell=-1;sync();render();break
   }
 }
 document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(el&&ready)act(el.dataset.act)})
 document.addEventListener('change',e=>{if(e.target.id==='peer')choosePeer(e.target.value)})
 $('civil').onclick=()=>show(0);$('business').onclick=()=>show(5)
 $('mode').onchange=switchMode;$('home').onclick=home;$('fit').onclick=fit
 $('close').onclick=()=>$('dialog').close()
 $('help').onclick=()=>dialog('<h2>Planning · 7.1</h2><p>Start with Exercise to try ten planning tools near Gallatin with fictional records. Public + local loads the dated reference files plus edits saved in this browser.</p><p>Select a US county by name or FIPS. Use the home control to center the county. Fit data shows the relevant project or study region. Terrain and survey grids have independent boundaries.</p><p>Online requests share the selected area with public providers. A failed request retains previous results. Only local edits and imports are saved in this browser. Export full data to preserve online results. Import planning JSON as described in PLANNING.md.</p><p>Use professional review for engineering, land use and investment decisions. Verify status dates and site coverage independently.</p><p>'+link('assets/credits.txt','Source notes')+' · <a href="assets/credits.txt" target="_blank">Credits</a> · <a href="assets/facilities/Atlas-attribution.txt" target="_blank">Data Center Atlas</a></p>'+(demo?'':btn('clear','Manage local edits')))
 $('save').onclick=()=>dialog('<h2>Export planning records</h2><p>Results include all candidate sites, selected county assumptions, filtered pipeline and active analyses. Full data includes loaded records and terrain. Local edits are portable between browsers.</p><div class="bar">'+btn('export:results','Results JSON','primary')+btn('export:full','Full data')+(demo?'':btn('export:local','Local edits'))+'</div>')
 $('load').onclick=()=>$('file').click()
 $('file').onchange=async e=>{
   const f=e.target.files[0];e.target.value='';if(!f||demo)return
   try{
     const j=JSON.parse(await f.text())
     if(j.reportOnly)throw Error('Import full data or local edits instead of a results report')
     if(j.exercise)throw Error('Exercise exports cannot enter public records')
     const incoming=P.valid(j)
     for(const r of [...incoming.projects,...incoming.sites,...incoming.capital])if(!geo[r.county])throw Error('Unknown county '+r.county)
     for(const r of incoming.markets)if(!geo[r.id])throw Error('Unknown county '+r.id)
     const finish=()=>{
       local=merge(local,incoming);save()
       const countyId=incoming.sites[0]?.county||incoming.capital[0]?.county||incoming.projects[0]?.county||incoming.markets[0]?.id||code
       cell=-1;gridId=incoming.grids.at(-1)?.id||gridId
       setCounty(countyId);sync();render();fit()
       toast('Planning records imported')
     }
     const collisions=P.buckets.flatMap(k=>incoming[k].filter(r=>local[k].some(a=>a.id===r.id)))
     if(collisions.length){
       dialog('<h2>Replace matching records?</h2><p>'+collisions.length+' local records have matching IDs. Other entries will be retained.</p><button id="proceed">Merge records</button>')
       $('proceed').onclick=()=>{$('dialog').close();finish()}
     }else finish()
   }catch(e){toast(e.message)}
 }
 async function packed(url){
   const r=await fetch(url);if(!r.ok)throw Error('Missing '+url)
   return JSON.parse(new TextDecoder().decode(fflate.gunzipSync(new Uint8Array(await r.arrayBuffer()))))
 }
 async function start(){
   const [geos,bounds,towns,land,bridges,markets,projects,dc,meta]=await Promise.all([D.get('assets/geocodes.json'),packed('assets/counties.bin'),packed('recovery/places.bin'),D.get('assets/land.json'),D.get('planning/bridges.json'),D.get('planning/markets.json'),D.get('planning/projects.json'),D.get('assets/facilities/index.json'),D.get('recovery/index.json')])
   geo=geos.counties;const byName=new Map(Object.entries(geo).map(([id,a])=>[a[2],id]))
   boundaries=new Map()
   for(const r of bounds){
     for(const ring of r[5])for(let i=2;i<ring.length;i++)ring[i]+=ring[i-2]
     const id=byName.get(r[0]+', '+r[1]);if(id)boundaries.set(id,r)
   }
   map.land=land.features;map.counties=bounds;map.locations=towns.map(([name,st,x,y])=>[name.replace(/ (CDP|city|village|town|borough)$/,''),x,y])
   base.assets=bridges.map(r=>({...r,kind:'bridge',source:'TDOT • Sumner inventory • June 2026',url:'https://mytdot.tn.gov/wp-content/uploads/tdot-docs/tdot/structures/inventory-and-appraisal/sumner.pdf'}))
   base.markets=markets.map(r=>({...r,source:'U.S. Census Bureau • QuickFacts'}))
   base.projects=projects.map(([name,category,status,notes],i)=>({id:'gtn-'+i,county:'47165',name,category,status,notes,date:'2026-07-22',source:'City of Gallatin',url:'https://www.gallatintn.gov/1722/Developments-in-Gallatin'}))
   const areas=[...boundaries]
   for(const r of dc.rows){
     if(![1,2].includes(r.stage)||!P.coord(P.location(r))||r.lon> -60||r.lon< -180)continue
     const pt=P.location(r),match=areas.find(([id,area])=>overlaps(area[4],[...pt,...pt])&&inside(pt,area[5]))
     if(!match)continue
     base.projects.push({id:'dc-'+r.id,county:match[0],name:r.name,lon:r.lon,lat:r.lat,category:'Industrial',
       status:r.stage===1?'Construction':'Announced',date:/^\d{4}-\d\d-\d\d$/.test(r.asOf)?r.asOf:r.source===0?'2026-12-09':'2026-12-11',
       source:r.source===0?'Data Center Atlas • archive':'Ringmast4r Global Data Center Map • archive',url:r.link||r.geoLink,
       notes:[r.original,r.owner||r.operator||r.company,r.scope,'Approximate county assignment'].filter(Boolean).join(' · ')})
   }
   recoveryMeta=meta
   try{archive=await packed('recovery/'+meta.features)}catch{err='Flood history unavailable.'}
   try{Object.assign(base,merge(base,P.valid(await D.get('planning/field.json'))))}catch(e){err='Published planning data unavailable · '+e.message}
   try{const saved=localStorage.getItem(key);if(saved)local=P.valid(JSON.parse(saved))}catch{local=P.blank();err='Saved edits unavailable. Check browser storage before adding records.'}
   $('places').innerHTML=Object.entries(geo).sort((a,b)=>a[1][2].localeCompare(b[1][2])).map(([id,r])=>'<option value="'+esc(r[2])+'">'+id+'</option>').join('')
   $('place').onfocus=e=>e.target.select()
   $('place').onchange=e=>{
     const name=e.target.value.trim().toLowerCase()
     const id=Object.keys(geo).find(id=>id===name||geo[id][2].toLowerCase()===name)
     if(id)setCounty(id)
     else{$('place').value=county();toast('Select a county or enter five-digit FIPS')}
   }
   ready=true;switchMode()
 }
 $('toArea').onclick=e=>{
    if(!ready)return
    e.preventDefault()
    let target='area.html?from=plan&county='+code
    if(demo){location.href=target+'&exercise=1';return}
    const z=([1,5,8].includes(tab)&&screen?.zone)||null
    if(z){
      try{
        sessionStorage.setItem('omniscope.area.plan',JSON.stringify({zone:z,name:'Planning site buffer'}))
        location.href=target+'&boundary=plan'
        return
      }catch{}
    }
    location.href=target+'&lon='+map.center[0]+'&lat='+map.center[1]+'&z='+map.z
  }
  start().catch(e=>{$('panel').textContent='Planning unavailable. Serve the entire site with the launcher. '+e.message;console.error(e)})
})()
