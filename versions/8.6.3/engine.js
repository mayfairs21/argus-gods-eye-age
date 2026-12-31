'use strict'
// The fragment shader uses the inverse of proj() in globe.js so the older
// annotations, radar, boundaries and selection logic retain pixel alignment.
const AGE4=(()=>{
  const planet=$('#planet'), flow=$('#flow'), pen=flow.getContext('2d')
  let gl,program,sunTime=0,spin=false,wind=false,grid,spinAt=0,flowAt=0
  let light=read('light4','Solar'),mode=read('plot4','groups')
  let index,records=[],circles=[],map,overlay,fetching=false,mapFailed=false
  let lastLayer, particles=[],lastCamera='',frameID
  const vertex=`#version 300 es
  void main(){
    vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
    gl_Position=vec4(p*2.-1.,0.,1.);
  }`
  const fragment=`#version 300 es
  precision highp float;
  uniform vec3 center,sun;
  uniform vec2 camera;
  uniform float lighting,haze;
  uniform sampler2D daytex,nighttex,heightmap;
  out vec4 color;
  void main(){
    vec2 p=(gl_FragCoord.xy-center.xy)/center.z;
    float r=length(p);
    if(r>1.){
      float glow=(0.57*exp(-72.*(r-1.))+0.16*exp(-11.*(r-1.)))*haze;
      color=vec4(vec3(.15,.56,1.)*glow,glow);return;
    }
    float z=sqrt(max(0.,1.-dot(p,p)));
    float sn=sin(camera.x),cs=cos(camera.x);
    float latitude=asin(clamp(p.y*cs+z*sn,-1.,1.));
    float longitude=camera.y+atan(p.x,z*cs-p.y*sn);
    vec2 uv=vec2(.5+longitude/6.2831853,.5-latitude/3.14159265);
    vec3 normal=vec3(cos(latitude)*cos(longitude),cos(latitude)*sin(longitude),sin(latitude));
    float day=dot(sun,normal);
    float mixLight=lighting==1.?1.:lighting==2.?0.:smoothstep(-.17,.14,day);
    vec3 base=texture(daytex,uv).rgb;
    vec3 lights=texture(nighttex,uv).rgb;
    float relief=texture(heightmap,uv).r;
    float slope=relief-texture(heightmap,uv+vec2(.001,.001)).r;
    vec3 terrain=base*vec3(.9,1.09,1.22)+vec3(.004,.039,.09)+clamp(slope,-.11,.11)*.51;
    vec3 night=vec3(.008,.038,.085)+vec3(.06,.24,.35)*sqrt(relief)+lights*vec3(1.24,1.,.85);
    float illumination=lighting==1.?.94:(.63+.49*max(day,0.));
    vec3 rgb=mix(night,terrain*illumination,mixLight);
    float rim=pow(1.-z,3.2);
    rgb+=haze*(vec3(.16,.53,1.)*rim+vec3(.015,.065,.115)*(1.-z));
    if(lighting==0.)rgb+=vec3(.22,.065,.013)*exp(-abs(day)*20.)*(.3+rim);
    color=vec4(rgb,1.);
  }`
  function gpu(night,topo){
    if(new URLSearchParams(location.search).has('canvas'))return
    try{
      gl=planet.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false})
      if(!gl)throw Error('WebGL unavailable')
      program=gl.createProgram()
      for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
        const shader=gl.createShader(type)
        gl.shaderSource(shader,src);gl.compileShader(shader)
        if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
        gl.attachShader(program,shader)
      }
      gl.linkProgram(program)
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
      gl.useProgram(program)
      function upload(n,key,image){
        gl.activeTexture(gl.TEXTURE0+n)
        gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image)
        gl.generateMipmap(gl.TEXTURE_2D)
        gl.uniform1i(gl.getUniformLocation(program,key),n)
      }
      upload(1,'nighttex',night);upload(2,'heightmap',topo)
      img('earth-day.jpg').then(day=>{
        if(!gl||gl.isContextLost())return
        upload(0,'daytex',day)
        api.gpuReady=true;systemStatus();draw()
      }).catch(fallback)
      planet.onwebglcontextlost=e=>{e.preventDefault();fallback()}
      planet.onwebglcontextrestored=()=>gpu(night,topo)
    }catch(e){console.warn(e);fallback()}
  }
  function fallback(){api.gpuReady=false;planet.hidden=true;systemStatus();draw()}
  function paint(r){
    $('#light').disabled=!api.gpuReady||flat
    $('#spin').disabled=flat
    if(!api.gpuReady||!gl||r<=0)return false
    if(planet.width!==earth.width||planet.height!==earth.height){planet.width=earth.width;planet.height=earth.height}
    gl.viewport(0,0,planet.width,planet.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)
    const u=k=>gl.getUniformLocation(program,k)
    sunTime=now||instant()
    // Approximate solar declination and equation of time (fractional year).
    const d=new Date(sunTime*1000),a=TAU*((+d-Date.UTC(d.getUTCFullYear(),0,1))/86400000-.5)/365
    const dec=.006918-.399912*Math.cos(a)+.070257*Math.sin(a)-.006758*Math.cos(2*a)+.000907*Math.sin(2*a)-.002697*Math.cos(3*a)+.00148*Math.sin(3*a)
    const eq=229.18*(.000075+.001868*Math.cos(a)-.032077*Math.sin(a)-.014615*Math.cos(2*a)-.040849*Math.sin(2*a))
    const slon=(180-(sunTime%86400/60+eq)/4)*R
    gl.uniform3f(u('sun'),Math.cos(dec)*Math.cos(slon),Math.cos(dec)*Math.sin(slon),Math.sin(dec))
    gl.uniform2f(u('camera'),lat*R,lon*R)
    gl.uniform3f(u('center'),cx*dpr,planet.height-cy*dpr,r*dpr)
    gl.uniform1f(u('lighting'),['Solar','Day','Night'].indexOf(light))
    gl.uniform1f(u('haze'),prefs.atmosphere?1:0)
    gl.drawArrays(gl.TRIANGLES,0,3)
    return true
  }
  const load=src=>new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=src;script.onload=resolve;script.onerror=reject;document.head.append(script)})
  function vectorError(){
    if(mapFailed)return
    mapFailed=true;$('#atlas').hidden=true
    notice('Vector atlas unavailable · using street tiles')
    if(flat)requestAnimationFrame(()=>draw())
  }
  function atlas(){
    if(mapFailed || new URLSearchParams(location.search).has('canvas'))return false
    if(!fetching){
      fetching=true
      Promise.all([load('vendor/maplibre.js'),load('vendor/deck.min.js')]).then(()=>{
        $('#atlas').hidden=false
        map=new maplibregl.Map({container:'atlas',interactive:false,attributionControl:false,center:[lon,lat],zoom:level-1,
          style:{version:8,sources:{land:{type:'geojson',data:new URL('assets/land.json',location.href).href},borders:{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates:borders.flatMap(path=>{const out=[[]];for(const pt of path){const prev=out.at(-1).at(-1);if(prev&&Math.abs(pt[0]-prev[0])>180)out.push([]);out.at(-1).push(pt)}return out.filter(r=>r.length>1)})}}}},
          layers:[{id:'sea',type:'background',paint:{'background-color':'#061320'}},{id:'land',type:'fill',source:'land',paint:{'fill-color':'#123048','fill-outline-color':'#4683a4'}},{id:'countries',type:'line',source:'borders',paint:{'line-color':'#76aed0','line-opacity':.52,'line-width':.9}}]}})
        map.on('error',vectorError)
        map.on('load',()=>{
          try{overlay=new deck.MapboxOverlay({interleaved:false,layers:[]});map.addControl(overlay)}catch(e){console.warn(e)}
          if(flat)draw()
        })
        $('#atlas').hidden=!flat||style!=='atlas'||level>=12
        if(flat)draw()
      }).catch(vectorError)
    }
    if(!map)return true
    $('#atlas').hidden=false
    // Fit only the visible part of one Mercator world, including polar edges.
    const x0=Math.max(0,cx-world/2),x1=Math.min(width,cx+world/2)
    const y0=Math.max(0,cy-world*centerY),y1=Math.min(height,cy+world*(1-centerY))
    const host=$('#atlas')
    Object.assign(host.style,{left:x0+'px',top:y0+'px',width:(x1-x0)+'px',height:(y1-y0)+'px'})
    const a=unmerc(centerY+((y1+y0)*.5-cy)/world),b=lon+((x0+x1)*.5-cx)*360/world
    if(map.getCanvas().clientWidth!==host.clientWidth||map.getCanvas().clientHeight!==host.clientHeight)map.resize()
    map.jumpTo({center:[b,clamp(a,-85.05112,85.05112)],zoom:level-1})
    return true
  }
  function reindex(){
    index=null;records=[];lastLayer=null
    systemStatus()
  }
  function plot(on,fast){
    circles=[]
    const density=mode==='density'
    const deckOn=density&&flat&&style==='atlas'&&level<12&&overlay&&!mapFailed
    if(overlay&&!deckOn && lastLayer!==false){overlay.setProps({layers:[]});lastLayer=false}
    if(mode==='dots'||!window.Supercluster)return false
    
    if(!index){
      records=visible.filter(e=>validPoint([e.lon,e.lat]) && e.k!==satIdx())
      const items=records.map((e,i)=>({type:'Feature',properties:{i},geometry:{type:'Point',coordinates:[e.lon,e.lat]}}))
      index=new Supercluster({radius:44,extent:512,maxZoom:17,minPoints:2}).load(items)
    }
    if(deckOn){
      if(lastLayer!==records){
        overlay.setProps({layers:[new deck.HeatmapLayer({id:'events-density',data:records,getPosition:e=>[e.lon,e.lat],weightsTextureSize:512,radiusPixels:30,intensity:1.1,threshold:.025,opacity:.85})]})
        lastLayer=records
      }
    }
    const z=clamp(Math.floor(flat?level-1:Math.log2(TAU*radius*zoom/512)+.7),0,18)
    let box=[-180,-90,180,90]
    if(flat && width+120<world){
      const sw=inverse(-60,height+60),ne=inverse(width+60,-60)
      box=[sw[1],sw[0],ne[1],ne[0]]
    }
    let drawList=index.getClusters(box,z)
    ctx.save()
    ctx.textAlign='center';ctx.textBaseline='middle'
    for(const f of drawList){
      const [b,a]=f.geometry.coordinates,[x,y,v]=proj(a,b)
      if(v<.04 || !on(x,y))continue
      const p=f.properties,n=p.point_count||1
      const size=n===1?3.1:clamp(8+Math.log10(n)*3.15,10,21)
      const e=p.cluster?{title:num(n)+' reports · select to explore',groupInfo:{id:p.cluster_id,a,b,n,z}}:records[p.i]
      hit.push({x,y,e,radius:Math.max(7,size+1)})
      if(deckOn)continue
      if(density){
        const r=16+Math.log2(n)*2
        let g=ctx.createRadialGradient(x,y,0,x,y,r)
        g.addColorStop(0,n>15?'#ff6648ed':n>3?'#ffcc52cb':'#40f6ddb5');g.addColorStop(.42,'#00a9e674');g.addColorStop(1,'#047ede00')
        ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);continue
      }
      const color=n>999?'#ffb666':n>99?'#52eaca':n>1?'#72dfff':types[e.k]?.c||'#89dbff'
      ctx.fillStyle=color+'20';ctx.beginPath();ctx.arc(x,y,size+3,0,TAU);ctx.fill()
      ctx.fillStyle=n===1?color:'#081927f5';ctx.strokeStyle=color;ctx.lineWidth=1.1
      ctx.beginPath();ctx.arc(x,y,size,0,TAU);ctx.fill();ctx.stroke()
      if(n>1){
        circles.push({x,y})
        ctx.font='600 10.5px Mono';ctx.fillStyle='#effdff'
        ctx.fillText(n>=1000?(n/1000).toFixed(1)+'k':String(n),x,y+.6)
      }
    }
    ctx.restore()
    return true
  }
  function inspect(e){
    rotate(false)
    const {id,a,b,n,z}=e.groupInfo
    const tree=index,rows=records, next=tree.getClusterExpansionZoom(id)
    let offset=0
    function page(){
      const list=tree.getLeaves(id,40,offset).map(f=>rows[f.properties.i])
      show(num(n)+' mapped reports','<div class="bar">'+btn('groupZoom','Search','Zoom to area')+
       (offset?btn('groupPrev','ChevronLeft','Previous'):'')+(offset+40<n?btn('groupNext','ChevronRight','Next'):'')+
       '</div><p class="note">'+(offset+1)+'–'+(offset+list.length)+' of '+num(n)+' · Nearby positions grouped at this zoom. Counts are reports, not distinct incidents.</p><div id="clusterRows">'+list.map(item).join('')+'</div>')
      const host=document.createElement('div')
      $('#clusterRows').before(host)
      if(typeof nearbyPanel==="function")nearbyPanel(host,{lat:a,lon:b},page,true)
      $('#groupZoom').onclick=()=>{closePanel();fly(a,b,Math.min(19,Math.max(z+2,next+1,4)),'Cluster area')}
      if($('#groupNext'))$('#groupNext').onclick=()=>{offset+=40;page()}
      if($('#groupPrev'))$('#groupPrev').onclick=()=>{offset-=40;page()}
      $$('#clusterRows button').forEach((el,i)=>el.onclick=ev=>{ev.stopPropagation();detail(list[i],page)})
    }
    page()
  }
  function flowSync(){
    const key=[lat,lon,zoom,flat,cx,cy,earth.width,earth.height].join()
    if(lastCamera===key)return
    lastCamera=key
    flow.width=earth.width;flow.height=earth.height
    pen.setTransform(dpr,0,0,dpr,0,0)
    particles=[]
  }
  function velocity(a,b){
    let i=(b+360)%360,j=clamp(90-a,0,179.9999),x=Math.floor(i),y=Math.floor(j)
    const u=i-x,v=j-y,t=y*360+x,s=y*360+(x+1)%360
    const mix=d=>((1-v)*((1-u)*d[t]+u*d[s])+v*((1-u)*d[t+360]+u*d[s+360]))/10
    return [mix(grid.u),mix(grid.v)]
  }
  function windFrame(){
    if(!grid||!wind||drag)return
    pen.globalCompositeOperation='destination-out'
    pen.fillStyle='rgba(0,0,0,.093)';pen.fillRect(0,0,width,height)
    pen.globalCompositeOperation='source-over'
    pen.lineWidth=1.15
    const tot=clamp(Math.floor((flat?room*height:radius*radius*3.14)/190),300,4200)
    for(let i=0;i<tot;i++){
      let q=particles[i]
      if(!q||q.life--<=0){
        const phi=Math.random()*TAU,r=Math.sqrt(Math.random())*radius*zoom*.985
        let p=inverse(flat?Math.random()*width:cx+Math.cos(phi)*r,flat?Math.random()*height:cy+Math.sin(phi)*r)
        if(!p)continue
        q=particles[i]={a:p[0],b:p[1],life:Math.random()*68+10}
      }
      const [u,v]=velocity(q.a,q.b),speed=Math.hypot(u,v),[x,y]=proj(q.a,q.b)
      const scale=flat?360/world*.135*Math.cos(q.a*R):.135/(R*radius*zoom)
      q.a+=v*scale;q.b=wrap(q.b+u*scale/Math.max(.08,Math.cos(q.a*R)))
      const [X,Y,Z]=proj(q.a,q.b)
      if(Math.abs(q.a)>85||Z<.04||Math.hypot(X-x,Y-y)>10||X<0||X>width||Y<0||Y>height){q.life=0;continue}
      pen.strokeStyle=speed>15?'#ffd18fce':speed>8?'#78ffdfc0':'#bdeaffaa'
      pen.beginPath();pen.moveTo(x,y);pen.lineTo(X,Y);pen.stroke()
    }
  }
  function schedule(){if(!frameID&&(wind||spin)&&!document.hidden)frameID=requestAnimationFrame(tick)}
  function tick(t){
    frameID=0
    if(spin&&!flat&&!drag&&!modal.open&&!playing&&t-spinAt>42){
      lon=wrap(lon+Math.min(100,t-spinAt)*.0026);spinAt=t;draw(true)
    }
    if(wind&&t-flowAt>32){windFrame();flowAt=t}
    schedule()
  }
  function rotate(v){
    spin=v
    $('#spin').setAttribute('aria-pressed',v)
    set('#spin',svg(v?'Pause':'Play')+(v?'Pause':'Rotate'))
    schedule()
  }
  function setup(){
    const update=()=>{for(const k of ['dots','groups','density'])$('#'+k).setAttribute('aria-pressed',mode===k)}
    for(const k of ['dots','groups','density'])$('#'+k).onclick=()=>{mode=k;write('plot4',mode);update();drawPoints()}
    update()
    $('#light').textContent=light
    $('#light').onclick=()=>{
      light=({Day:'Night',Night:'Solar',Solar:'Day'})[light]
      write('light4',light);$('#light').textContent=light;draw()
    }
    $('#spin').onclick=()=>{if(!spin&&wind)$('#wind').click();rotate(!spin)}
    $('#wind').onclick=async()=>{
      if(spin)rotate(false)
      wind=!wind
      $('#wind').setAttribute('aria-checked',wind)
      $('#windKey').hidden=!wind
      pen.clearRect(0,0,width,height)
      if(!wind)return
      $('#windKey').textContent='Opening GFS grid…'
      try{
        grid ||= await get('assets/wind.json')
        if(grid.u?.length!==65160||grid.v?.length!==65160)throw Error()
        $('#windKey').textContent='NOAA GFS · '+date(grid.time)+' · '+hh(grid.time)+' UTC · fixed analysis, illustrative speed'
        schedule()
      }catch{grid=null;wind=false;$('#wind').setAttribute('aria-checked','false');$('#windKey').textContent='Wind grid unavailable · click to retry'}
    }
    document.addEventListener('visibilitychange',schedule)
  }
  const api={setup,gpu,paint,atlas,reindex,plot,flowSync,inspect,rotate,status:systemStatusProxy,
    get light(){return light},solarDue:()=>Math.abs(sunTime-now)>120,
    covered:(x,y)=>circles.some(p=>Math.abs(x-p.x)<44&&Math.abs(y-p.y)<18)}
  function systemStatusProxy(){systemStatus()}
  return api
})()
