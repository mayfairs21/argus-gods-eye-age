// Optional. Run with Node 18+ from any working directory.
const assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib')
const turf=require('../site/vendor/turf.js')
const distance=(a,b)=>turf.distance([a.lon,a.lat],[b.lon,b.lat])
const site=__dirname+'/../site/'
const P=Function('turf','distance',fs.readFileSync(site+'patterns.js','utf8')+';return Patterns')(turf,distance)
const t=Date.parse('2026-03-20T00:00Z')/1000,D=86400
const storm={id:'1',ts:t,lat:36,lon:-86,category:'storm_report',props:{state:'TN',county:'Example'}}
const flash={...storm,id:'2',category:'lightning',ts:t-10800}
const far={...flash,id:'3',lat:37},old={...flash,id:'4',ts:t-10801}
const alert={...storm,id:'5',category:'weather_alert',lat:38,geom:turf.bboxPolygon([-87,35,-85,39]).geometry}
assert.deepEqual(P.connect([storm,flash,far,old,alert],t)[0].links.map(l=>l.related).sort(),['2','5'])
assert.equal(P.connect([storm,old,far],t).length,0)
const circle=P.region({...storm,km:2})
assert(circle(storm)&&circle(alert)&&!circle(far))
const poly=P.region({ring:[[-87,35],[-85,35],[-85,36.5],[-87,36.5]]})
assert(poly(storm)&&poly(alert)&&!poly(far))
const days=Array.from({length:15},(_,i)=>({day:new Date((t-i*D)*1000).toISOString().slice(0,10),coverage:['storm_report']}))
const burst=Array.from({length:5},(_,i)=>({...storm,id:String(i)}))
const idx={days,created:t+D}
assert.equal(P.anomalies(burst,idx).groups.length,1)
assert.equal(P.anomalies(burst.slice(1),idx).groups.length,0)
days[4].coverage=[]
assert.equal(P.anomalies(burst,idx).groups.length,0)
const root=site+'history/',index=JSON.parse(fs.readFileSync(root+'index.json'))
const rows=index.days.flatMap(d=>d.parts.flatMap(p=>JSON.parse(zlib.gunzipSync(fs.readFileSync(root+p)))))
assert.equal(rows.length,index.count)
assert.equal(new Set(rows.map(x=>x.id)).size,rows.length)
const links=P.connect(rows,index.created),counts=P.anomalies(rows,index)
console.log('All tests passed.',rows.length,'unique IDs,',links.length,'groups,',links.reduce((n,g)=>n+g.links.length,0),'pairs,',counts.groups.length,'volume flags')
