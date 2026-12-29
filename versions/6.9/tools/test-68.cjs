// Offline event location and public facility checks. Node 18+.
const fs=require('node:fs'),assert=require('node:assert/strict')
process.chdir(__dirname+'/../site')
const route=require('../site/routing.js')
const read=f=>JSON.parse(fs.readFileSync(f))
const article=(title,props={})=>route.apply({category:'international_military',title,lat:35.7,lon:51.4,place:'Tehran',country:'IR',city:'Tehran',source:'wire',props})
const test=article('TEHRAN (Reuters) — Military strikes on Cuba')
assert.match(test.place,/^Cuba .*approximate country/)
assert(test.lon<0 && test.props.source_location.place==='Tehran')
assert.equal(test.country,'')
assert.deepEqual(route.apply(structuredClone(test)),test)
for(const title of ['WASHINGTON — Officials announce talks in London','Tehran: US may launch strikes on Cuba','Attack in Havana and strikes on Ukraine','Military strike in Georgia','Strikes at undisclosed sites','Military strike on Cuba or Russia','GDELT report · Tehran']){
  const e=article(title)
  assert.equal(e.lat,null,title);assert.equal(e.lon,null,title)
  assert.equal(e.props.geo_precision,'Unverified')
}
assert.match(article('GDELT report · Tehran',{article:'https://example.org/strikes-in-havana'}).place,/^Havana/)
const approved={name:'Verified area',lat:46,lon:8,verified:true,source_url:'https://example.org/'}
assert.equal(article('Wire news',{event_location:approved}).lat,46)
assert.equal(article('Wire news',{event_location:{...approved,verified:false}}).lat,null)
assert.equal(route.apply({source:'UCDP',category:'international_military',title:'Event',lat:51,lon:1}).lat,51)
const military=read('data/gdelt.json').events.map(route.apply).filter(e=>e.category==='international_military')
for(const e of military){
  assert(e.props.military_geo==='6.8')
  if(e.lat==null)assert.equal(e.lon,null)
  else assert(/area center only|Documented event location/.test(e.props.geo_basis))
}
console.log(military.length,'military news records,',military.filter(e=>e.lat!=null).length,'with an area or documented location')
const {rows}=read('assets/facilities/index.json')
assert.equal(new Set(rows.map(x=>x.id)).size,rows.length)
assert(rows.length>19000)
const counts=[0,0,0,0]
for(const r of rows){
  assert(r.name&&[0,1,2,3].includes(r.stage))
  if(r.lat==null)assert.equal(r.lon,null)
  else{
    assert(Number.isFinite(r.lat)&&Number.isFinite(r.lon)&&Math.abs(r.lat)<=90&&Math.abs(r.lon)<=180&&(r.lat||r.lon))
    counts[r.stage]++
  }
  if(r.source===1)assert(!r.owner)
  if(r.original==='Status not published')assert.equal(r.stage,3)
  if(r.original==='under_construction')assert.equal(r.stage,1)
  if(r.original==='Planned')assert.equal(r.stage,2)
}
assert(counts.every(x=>x>0))
assert(rows.some(r=>/Gallatin/.test(r.name)&&r.stage===0&&r.operator.includes('Meta')))
console.log('Public records',rows.length,'with owners',rows.filter(r=>r.owner).length,'mapped by status before loading local network archive',counts)
