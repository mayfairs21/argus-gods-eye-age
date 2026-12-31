'use strict'
const STREAMS=(()=>{
 let records={},group='Transport',current='tube',page=0,matches=[],search='',last=0
 const fmt=t=>t?both(t,true):'Time unavailable'
 const sources=()=>Object.keys(records).filter(k=>records[k].group===group)
 const label=r=>r.state==='Snapshot'&&Date.now()/1000-(r.at||r.last)>(r.name==='ExchangeRatesAPI'?172800:3600)?'Stale':r.state
 const notes={
 Transport:'Provider notices may include future work and normal service closures. HSL captures a five-second vehicle sample. Times and positions represent the last snapshot.',
 Infrastructure:'GeoCables · CC BY 4.0. Cable signals are observations. They do not establish a cable cut or a loss of telephone service.',
 Health:'Québec occupancy readings describe historical conditions. ENCLAI signals are unverified and restricted to broad WHO regions. No outbreak locations are inferred.',
 Markets:'Historical quotes by source. USD and USDT are separate units. Check observation times before comparing values.',
 Earth:'EMSC can overlap USGS. These are earthquake observations. Omniscope keeps them out of predictive scoring.',
 Weather:'Independent providers for Gallatin, Tennessee. These sources require server keys.',
 Technology:'Community submissions on Hacker News. Review the original material before relying on it.',
 Events:'Session schedules from the latest OpenF1 meeting. A listed session may already have ended.'
 }
 function list(){
   const r=records[current],q=search.toLowerCase().trim()
   matches=r.rows.filter(([a,b])=>!q||(a+' '+b).toLowerCase().includes(q))
   page=Math.min(page,Math.max(0,Math.ceil(matches.length/40)-1))
   set('#streamRows',matches.slice(page*40,page*40+40).map(([name,value,at,url,point],i)=>
     '<div class="item66"><div><b>'+esc(name)+'</b><p>'+esc(value)+'</p><small>'+esc(fmt(at||r.at||r.last))+'</small></div><div class="controls">'+
     (point?'<button data-locate66="'+(page*40+i)+'">View area</button>':'')+(url?linkOut(url,'Open'):'')+'</div></div>').join('')||
     '<p>'+esc(q?'No matches.':r.state==='Header verified'?'Feed timestamp verified. Full notices load during the VM cycle.':r.state==='Key required'?'This adapter requires a private server key.':r.state==='Noncommercial opt-in'?'Available for noncommercial use with attribution. See the release notes.':'No records available in this snapshot.')+'</p>')
   set('#streamCount',num(matches.length)+' rows · '+(page+1)+' / '+Math.max(1,Math.ceil(matches.length/40)))
   $('#streamPrev').disabled=!page;$('#streamNext').disabled=(page+1)*40>=matches.length
 }
 function render(){
   const r=records[current],groups=[...new Set(Object.values(records).map(a=>a.group))]
   show('Omniscope   /   DATA STREAMS','<div class="six" id="streams66"><nav>'+groups.map(g=>'<button data-group66="'+esc(g)+'" class="'+(g===group?'on':'')+'">'+esc(g)+'</button>').join('')+
   '</nav><article><div class="between"><div><div class="ey">Public observations · separate from forecasts</div><h1>'+esc(group)+'</h1></div><button id="streamRefresh">Reload snapshot</button></div>'+
   '<div class="grid streamsGrid"><div class="box streamList">'+sources().map(k=>'<button data-stream="'+k+'" class="card '+(current===k?'pick':'')+'"><b>'+esc(records[k].name)+'</b><small>'+esc(label(records[k]))+' · '+records[k].rows.length+'</small></button>').join('')+
   '</div><div class="box"><span class="tag">'+esc(label(r))+'</span><h3>'+esc(r.name)+'</h3><small>'+linkOut(r.url,'Source')+
   (r.at?' · Feed '+esc(fmt(r.at)):'')+(r.last?'<br>Last successful collection · '+esc(fmt(r.last)):'')+(r.checked&&r.last!==r.checked?'<br>Last attempt · '+esc(fmt(r.checked)):'')+'</small>'+
   '<div class="notice">'+esc((r.state==='Unavailable'&&r.rows.length?'Showing cached records. ':'')+(notes[group]||''))+'</div>'+
   '<div class="controls"><input type="search" id="streamSearch" placeholder="Search this source" aria-label="Search this source" value="'+esc(search)+'"><small id="streamCount"></small><button id="streamPrev">Previous</button><button id="streamNext">Next</button></div><div id="streamRows"></div></div></div></article></div>',true)
   $('#streamSearch').oninput=e=>{page=0;search=e.target.value;list()}
   $('#streamRefresh').onclick=()=>open(true)
   $('#streamPrev').onclick=()=>{page--;list()};$('#streamNext').onclick=()=>{page++;list()}
   $('#streams66 nav .on')?.scrollIntoView({inline:'nearest',block:'nearest'})
   list()
 }
 async function open(force=false){
   if(!force&&Date.now()-last<60000)return render()
   show('Omniscope   /   DATA STREAMS','<div id="loadStreams">Loading observations…</div>')
   const target=$('#loadStreams')
   try{
     const res=await fetch('foresight/streams.json',{cache:'no-cache'})
     if(!res.ok)throw Error()
     records=await res.json()
     if(!records[current])throw Error()
     last=Date.now()
     if(target.isConnected)render()
   }catch{if(target.isConnected)target.textContent='Stream export unavailable. Reopen to retry.'}
 }
 $('#body').addEventListener('click',e=>{
   const el=e.target.closest('[data-stream],[data-group66],[data-locate66]')
   if(!el)return
   const a=el.dataset
   if(a.locate66!=null){const [name,,, ,pt]=matches[+a.locate66];closePanel();fly(...pt,9,name);return}
   if(a.group66){group=a.group66;current=sources()[0]}else current=a.stream
   search='';page=0;render()
 })
 // Accessed through the Intelligence catalog.
 setInterval(()=>{if(!document.hidden&&$('#streams66'))open(true)},900000)
 return {open}
})()
