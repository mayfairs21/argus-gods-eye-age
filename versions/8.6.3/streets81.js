'use strict'
// Use named Census linework above the last reliable street raster level.
window.Streets81=(()=>{
 let sig='',timer,abort,lines=[],local
 for(const i of [2,6,8])National.services['road'+i]=['https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/'+i,'Census TIGERweb']
 function render(c){
  if(!flat||level<12||!fallbackMap)return
  const b=[lon-cx*360/world,unmerc(centerY+(height-cy)/world),lon+(width-cx)*360/world,unmerc(centerY-cy/world)]
  const k=b.join()
  if(k!==sig){
   sig=k;clearTimeout(timer);abort?.abort();lines=[]
   const a=new AbortController();abort=a
   timer=setTimeout(async()=>{
    const sumner=National.overlaps(b,[-86.85,36.20,-86.0,36.68])
    if(sumner){
     local=await National.load('streets-47165.bin').catch(()=>[])
     if(a.signal.aborted)return
     lines=local.filter(r=>National.overlaps(b,r[1])).map(([name,box,path])=>[name,path]);drawPoints()
    }
    if(lon< -180||lon> -64||lat<17||lat>73||level<14)return
    const result=await Promise.allSettled([2,6,8].map(i=>National.query('road'+i,b,'1=1',a.signal)))
    if(a.signal.aborted)return
    const records=[]
    for(const r of result)for(const f of r.value||[]){
     const name=f.properties.NAME;if(!name)continue
     for(const p of f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates)records.push([name,p])
    }
    if(records.length&&(!lines.length||result.every(r=>r.value)))lines=records
    drawPoints()
   },260)
  }
  if(!lines.length)return
  c.save();c.strokeStyle=fallbackMap?'#52667d':'#61728899';c.lineWidth=level>=17?3:1.5
  c.lineJoin='round';c.beginPath()
  const candidates=[]
  for(const [name,path] of lines){
   let last,best
   for(const [x,y] of path){
    const [u,v]=proj(y,x)
    if(!last)c.moveTo(u,v)
    else{
     c.lineTo(u,v)
     const mx=(last[0]+u)/2,my=(last[1]+v)/2,dx=u-last[0],dy=v-last[1],len=Math.hypot(dx,dy)
     if(mx>0&&mx<width&&my>0&&my<height&&len>(best?.[0]||0))best=[len,name,mx,my,Math.atan(dy/dx)||0]
    }
    last=[u,v]
   }
   if(best)candidates.push(best)
  }
  c.stroke();c.font='600 12px Inter';c.textAlign='center';c.textBaseline='middle';c.lineWidth=3.5;c.strokeStyle='#122438';c.fillStyle='#f0f7ff'
  const placed=[]
  for(const [len,n,x,y,r] of candidates.sort((a,b)=>b[0]-a[0])){
   if(placed.some(p=>Math.hypot(p[0]-x,p[1]-y)<(p[2]===n?315:95)))continue
   placed.push([x,y,n]);c.save();c.translate(x,y);c.rotate(r);c.strokeText(n,0,0);c.fillText(n,0,0);c.restore()
  }
  c.restore()
 }
 return {render}
})()
