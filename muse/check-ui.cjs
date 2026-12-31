const assert=require('node:assert/strict')
global.window=global
global.location={hostname:'test.invalid'}
require('../atlas-core.js')
const A=National
assert.match(A.outage([2000,0,50],2000),/^0 out/)
assert.match(A.outage([1,12,100],4000),/12% · stale/)
assert.match(A.outage([1,3,0],1),/denominator unavailable/)
assert.match(A.outage(null),/No county report/)
const seen=[]
global.fetch=async url=>{
 const offset=+new URL(url).searchParams.get('resultOffset')
 seen.push(offset)
 const features=Array.from({length:Math.min(500,1203-offset)},(_,i)=>({properties:{OBJECTID:offset+i},geometry:{type:'Point',coordinates:[0,0]}}))
 return {ok:true,json:async()=>({features,properties:{exceededTransferLimit:offset+500<1203}})}
}
A.query('flow',[-88,35,-87,36]).then(r=>{assert.equal(r.length,1203);assert.deepEqual(seen,[0,500,1000]);console.log('Pagination and outage presentation passed')})
