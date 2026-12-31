'use strict'
function RecoveryMap(canvas,change,click){
  const R=Recovery,$=id=>document.getElementById(id),ctx=canvas.getContext('2d')
  const palette={flood:'#38c5ff',warning:'#bc94ff',track:'#ffb850',report:'#ff906c',population:'#a193ff',road:'#d0deeb',building:'#b9cee0',shelter:'#76f7c8',cooling:'#70dcff',distribution:'#ffcf69',assistance:'#e2a2ff',flag:'#ff778f'}
  const enabled=new Set(Object.keys(palette)),tiles=new Map()
  const map={z:10,center:[-86.46,36.47],base:'atlas',data:[],zone:null,hits:new Set(),counties:[],towns:[],land:[],compare:false,dates:[],split:.5,enabled,palette}
  let w=canvas.clientWidth,h=canvas.clientHeight,drag,frame,picks=[],credit
  const X=x=>(x+180)/360,Y=y=>(1-Math.asinh(Math.tan(Math.max(-85.05,Math.min(y,85.05))*Math.PI/180))/Math.PI)/2
  const lon=x=>360*x-180,lat=y=>Math.atan(Math.sinh((.5-y)*2*Math.PI))*180/Math.PI
  const size=()=>256*2**map.z
  function xy([x,y]){return [w/2+(X(x)-X(map.center[0]))*size(),h/2+(Y(y)-Y(map.center[1]))*size()]}
  function ll(x,y){return [lon(X(map.center[0])+(x-w/2)/size()),lat(Y(map.center[1])+(y-h/2)/size())]}
  const bounds=()=>[...ll(0,h),...ll(w,0)]
  function jump(c,z,notify=true){
    map.center=[Math.max(-180,Math.min(180,c[0])),Math.max(-85.05112,Math.min(85.05112,c[1]))]
    map.z=Math.max(2,Math.min(19,z));paint()
    if(notify)change()
  }
  function fit([l,s,r,n],max=16){
    const scale=Math.min((w||600)*.78/(X(r)-X(l)),(h||430)*.72/(Y(s)-Y(n)))
    jump([(l+r)/2,lat((Y(s)+Y(n))/2)],Math.min(max,Math.log2(scale/256)))
  }
  function paint(){if(!frame)frame=requestAnimationFrame(draw)}
  function path(c,g){
    const a=g.coordinates
    if(g.type==='Point'){c.moveTo(...xy(a));return}
    if(g.type==='LineString'){a.forEach((p,i)=>i?c.lineTo(...xy(p)):c.moveTo(...xy(p)));return}
    for(const part of a)path(c,{coordinates:part,type:g.type==='MultiPolygon'?'Polygon':'LineString'})
  }
  function label(text,x,y,color='#c0d4e5',px=11){
    ctx.font='bold '+px+'px Inter';ctx.textAlign='center';ctx.lineWidth=3.5;ctx.strokeStyle='#051321de'
    ctx.strokeText(text,x,y);ctx.fillStyle=color;ctx.fillText(text,x,y)
  }
  function atlas(box){
    if(map.z<7){
      ctx.fillStyle='#162f3e';ctx.strokeStyle='#427085';ctx.lineWidth=.7
      for(const f of map.land)if(R.overlap(f.bbox,box)){
        ctx.beginPath();path(ctx,f.geometry);ctx.fill('evenodd');ctx.stroke()
      }
    }
    ctx.strokeStyle='#6daeff0c';ctx.lineWidth=1;ctx.beginPath()
    for(let i=0;i<w;i+=42){ctx.moveTo(i,0);ctx.lineTo(i,h)}
    for(let i=0;i<h;i+=42){ctx.moveTo(0,i);ctx.lineTo(w,i)}
    ctx.stroke()
  }
  function boundaries(box,plain){
    if(map.z<5)return
    for(const [name,st,x,y,b,rings] of map.counties){
      if(!R.overlap(b,box))continue
      const sel=name+', '+st===map.county
      ctx.beginPath()
      for(const ring of rings)for(let i=0;i<ring.length;i+=2){
        const p=xy([ring[i]/1e5,ring[i+1]/1e5]);i?ctx.lineTo(...p):ctx.moveTo(...p)
      }
      if(plain){ctx.fillStyle=sel?'#163745':'#112633';ctx.fill('evenodd')}
      ctx.strokeStyle=sel?'#8dd4ea':plain?'#395467':'#c8e0ef77';ctx.lineWidth=sel?1.8:.7;ctx.stroke()
      if(!map.hideCountyLabel&&map.z>7&&map.z<11&&sel){
        const [u,v]=xy([x,y]);label(name.toUpperCase(),u,v+28,sel?'#92d4e8':'#809db6',10)
      }
    }
  }
  function towns(box){
    const placed=[]
    for(const [name,lon,lat] of map.towns){
      if(lon<box[0]||lon>box[2]||lat<box[1]||lat>box[3])continue
      const [x,y]=xy([lon,lat])
      if(placed.some(([a,b])=>Math.abs(a-x)<100&&Math.abs(b-y)<34))continue
      placed.push([x,y])
      ctx.fillStyle='#deeeff';ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fill()
      label(name,x,y-7,'#d4e5f7',map.z>10?12:11)
    }
  }
  function tileURL(base,date,z,x,y){
    if(base==='osm')return 'https://tile.openstreetmap.org/'+z+'/'+x+'/'+y+'.png'
    if(base==='sat')return 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/'+date+'/GoogleMapsCompatible_Level9/'+z+'/'+y+'/'+x+'.jpeg'
    return (base==='air'?'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly':'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map')+'/MapServer/tile/'+z+'/'+y+'/'+x
  }
  function raster(c,base,date){
    const z=Math.min(base==='sat'?9:base==='osm'?19:18,Math.ceil(map.z)),n=2**z,d=size()/n
    const a=w/2-X(map.center[0])*size(),b=h/2-Y(map.center[1])*size()
    let pending=0,fail=0,total=0
    for(let i=base==='osm'?Math.floor(-a/d):Math.max(0,Math.floor(-a/d));(base==='osm'||i<n)&&a+i*d<w;i++)for(let j=Math.max(0,Math.floor(-b/d));j<n&&b+j*d<h;j++){
      total++
      const url=tileURL(base,date,z,(i+n)%n,j)
      let im=tiles.get(url)
      if(!im){
        im=new Image()
        if(base==='sat')im.crossOrigin='anonymous'
        im.referrerPolicy='strict-origin-when-cross-origin'
        im.onload=im.onerror=paint
        tiles.set(url,im);im.src=url
        if(tiles.size>512)tiles.delete(tiles.keys().next().value)
      }
      if(!im.complete)pending++
      else if(!im.naturalWidth)fail++
      else c.drawImage(im,a+i*d,b+j*d,d+.55,d+.55)
    }
    return fail||!total?'Tiles unavailable':pending?'Loading tiles…':''
  }
  function scene(c,index){
    if(!map.pair)return raster(c,'sat',map.dates[index])
    const {box,images}=map.pair
    const [x,y]=xy([box[0],box[3]]),[r,b]=xy([box[2],box[1]])
    c.drawImage(images[index],x,y,r-x,b-y)
    return R.overlap(box,bounds())?'':'Outside image bounds'
  }
  function scan(threshold){
    const cols=12,rows=8,sw=480,sh=320
    const [a,b]=[0,1].map(i=>{
      const tmp=document.createElement('canvas');tmp.width=sw;tmp.height=sh
      const c=tmp.getContext('2d');c.scale(sw/w,sh/h)
      const error=scene(c,i);if(error)throw Error(error+' • wait for both scenes or load a local pair')
      return c.getImageData(0,0,sw,sh).data
    })
    const grid=R.changes(a,b,sw,sh,cols,rows)
    if(!grid.length)throw Error('No full cells overlap both scenes')
    map.cells=grid.filter(c=>c.score>=threshold).map(c=>({...c,box:[...ll(c.x*w/cols,(c.y+1)*h/rows),...ll((c.x+1)*w/cols,c.y*h/rows)],pt:ll((c.x+.5)*w/cols,(c.y+.5)*h/rows)}))
    paint();return grid.length
  }
  function mark(f,box){
    const k=R.kind(f),g=f.geometry,hit=map.hits.has(f)
    if(!enabled.has(k)||(map.compare&&k!=='flag')||!R.overlap(f.bbox||turf.bbox(f),box))return
    let col=hit&&!R.aid.includes(k)?'#ffac62':palette[k]
    ctx.beginPath()
    if(g.type==='Point'){
      if(R.aid.includes(k)&&/^closed$/i.test(f.properties.status))col='#8794a5'
      const [x,y]=xy(g.coordinates),big=k!=='report',rad=big?12:map.z>8?6:3.5
      ctx.arc(x,y,rad+5,0,Math.PI*2);ctx.fillStyle=col+'30';ctx.fill()
      ctx.beginPath();ctx.arc(x,y,rad,0,Math.PI*2);ctx.fillStyle=col
      ctx.strokeStyle=hit?'#ff993a':'#071725';ctx.lineWidth=2;ctx.fill();ctx.stroke()
      if(big){ctx.font='bold 12px Inter';ctx.fillStyle='#06131f';ctx.textAlign='center';ctx.fillText(k==='flag'?'!':col==='#8794a5'?'×':k[0].toUpperCase(),x,y+4)}
      picks.push({f,x,y})
    }else{
      path(ctx,g);ctx.strokeStyle=col;ctx.lineWidth=k==='track'?3:k==='road'?2:1
      if(/Polygon/.test(g.type)){ctx.fillStyle=col+(k==='population'?'14':k==='warning'?'18':k==='building'?'98':'54');ctx.fill('evenodd')}
      ctx.stroke()
    }
  }
  function draw(){
    frame=0
    const dpr=Math.min(2,devicePixelRatio||1)
    w=canvas.clientWidth;h=canvas.clientHeight
    if(!w||!h)return
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#091a28';ctx.fillRect(0,0,w,h)
    picks=[]
    const streets=!map.compare&&(map.z>=17||map.z>=12&&['atlas','street'].includes(map.base))
    const box=bounds(),plain=!streets&&map.base==='atlas'
    if(map.compare){
      const errors=[]
      for(let i=0;i<2;i++){
        ctx.save();ctx.beginPath();ctx.rect(i?w*map.split:0,0,i?w*(1-map.split):w*map.split,h);ctx.clip()
        const err=scene(ctx,i);if(err)errors.push(err)
        ctx.restore()
      }
      ctx.fillStyle='white';ctx.fillRect(w*map.split-1,0,2,h)
      for(const cell of map.cells||[]){
        const [x,y]=xy([cell.box[0],cell.box[3]]),[r,b]=xy([cell.box[2],cell.box[1]])
        ctx.fillStyle='#ff903032';ctx.strokeStyle='#ffcc85';ctx.lineWidth=1;ctx.fillRect(x,y,r-x,b-y);ctx.strokeRect(x,y,r-x,b-y)
      }
      credit=(map.pair?map.pair.name:'NASA GIBS • VIIRS')+'  '+[...new Set(errors)].join(' / ')
    }else{
      atlas(box)
      credit='US Census • SimpleMaps • Natural Earth'
      if(streets)credit='© OpenStreetMap contributors · openstreetmap.org/copyright  '+raster(ctx,'osm')
      else if(!plain)credit=({street:'Esri World Street Map',air:'USDA / USGS',sat:'NASA GIBS • VIIRS '+map.dates[1]})[map.base]+'  '+raster(ctx,map.base,map.dates[1])
      boundaries(box,plain)
      if(map.zone){
        ctx.beginPath();path(ctx,map.zone.geometry);ctx.fillStyle='#51eed626';ctx.fill('evenodd')
        ctx.strokeStyle='#62f3d0';ctx.lineWidth=2;ctx.setLineDash([6,4]);ctx.stroke();ctx.setLineDash([])
      }
      
    }
    if(map.overlay&&!map.compare){ctx.save();map.overlay(ctx,{xy,path,label,box,picks});ctx.restore()}
    for(const f of map.data)if(f.geometry.type!=='Point')mark(f,box)
    if(!map.compare&&!streets&&map.z>=6)towns(box)
    for(const f of map.data)if(f.geometry.type==='Point')mark(f,box)
    const km=40075*Math.cos(map.center[1]*Math.PI/180)/size()
    const len=2**Math.floor(Math.log2(km*90))
    $('scale').style.width=len/km+'px';$('scale').textContent=len<1?Math.round(1000*len)+' m':len+' km'
    $('credit').textContent=credit+(map.extraCredit||'')+(map.osm&&!streets?' • © OpenStreetMap contributors':'')+'  ·  z'+map.z.toFixed(1)
  }
  const local=e=>{const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={p:local(e),center:map.center}}
  canvas.onpointermove=e=>{
    if(!drag)return
    const [x,y]=local(e),dx=x-drag.p[0],dy=y-drag.p[1]
    if(Math.hypot(dx,dy)>4)drag.moved=true
    if(drag.moved)jump([lon(X(drag.center[0])-dx/size()),lat(Y(drag.center[1])-dy/size())],map.z,false)
  }
  canvas.onpointerup=e=>{
    if(!drag)return
    const [x,y]=local(e)
    if(drag.moved)change()
    else click(ll(x,y),picks.slice().reverse().find(p=>Math.hypot(p.x-x,p.y-y)<15)?.f)
    drag=null
  }
  canvas.onpointercancel=()=>{drag=null}
  canvas.onwheel=e=>{
    e.preventDefault()
    const [x,y]=local(e),pt=ll(x,y),z=Math.max(2,Math.min(19,map.z-Math.sign(e.deltaY)*.5)),s=256*2**z
    jump([lon(X(pt[0])-(x-w/2)/s),lat(Y(pt[1])-(y-h/2)/s)],z)
  }
  canvas.onkeydown=e=>{
    const d={ArrowLeft:[-90,0],ArrowRight:[90,0],ArrowUp:[0,-90],ArrowDown:[0,90]}[e.key]
    if(d){e.preventDefault();jump(ll(w/2+d[0],h/2+d[1]),map.z)}
    if(['+','=','-'].includes(e.key))jump(map.center,map.z+(e.key==='-'?-1:1))
  }
  $('plus').onclick=()=>jump(map.center,map.z+1)
  $('minus').onclick=()=>jump(map.center,map.z-1)
  $('base').onchange=e=>{map.base=e.target.value;paint()}
  $('swipe').oninput=e=>{map.split=e.target.value/100;paint()}
  new ResizeObserver(()=>{
    if(w!==canvas.clientWidth||h!==canvas.clientHeight){
      w=canvas.clientWidth;h=canvas.clientHeight
      change()
    }
    paint()
  }).observe(canvas)
  return Object.assign(map,{fit,jump,paint,bounds,scan,ll})
}
