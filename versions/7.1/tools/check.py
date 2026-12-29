"""Verify Omniscope 7.1 static dependencies and content-addressed snapshots."""
from pathlib import Path
import json,hashlib,re
site=Path(__file__).resolve().parents[1]/'site'
for s in re.findall(r'(?:href|src)="([^"]+)"',(site/'index.html').read_text(encoding='utf-8')):
    if not s.startswith(('http','#')):assert (site/s).is_file(),s
d=site/'data'
for f in json.loads((d/'files.json').read_bytes()):
    path=d/f
    assert path.is_file() and path.stat().st_size<25*1024**2,f
    if not f.endswith('.json'):continue
    obj=json.loads(path.read_bytes())
    if isinstance(obj,dict) and obj.get('age_parts'):
        data=bytearray()
        for block,size in obj['age_parts']:
            chunk=(d/block).read_bytes()
            assert len(chunk)==size and block=='block-'+hashlib.sha256(chunk).hexdigest()+'.bin',block
            data.extend(chunk)
        assert len(data)==obj['bytes'] and hashlib.sha256(data).hexdigest()==obj['sha256'],f
        print(f,len(data),'bytes verified')
        json.loads(data)
g=json.loads((site/'assets/wind.json').read_bytes())
assert len(g['u'])==len(g['v'])==65160
print('Omniscope 7.1 files verified')
import gzip, collections, datetime
idx=json.loads((site/'history/index.json').read_bytes())
n=0
for entry in idx['days']:
    observed=0
    counts=collections.Counter()
    if 'partKinds' in entry:assert len(entry['partKinds'])==len(entry['parts'])
    for i,name in enumerate(entry['parts']):
        data=(site/'history'/name).read_bytes()
        assert hashlib.sha256(data).hexdigest()+'.gz'==name,name
        records=json.loads(gzip.decompress(data))
        for e in records:
            if 'partKinds' in entry:assert e['category']==entry['partKinds'][i]
            assert datetime.datetime.fromtimestamp(e['ts'],datetime.timezone.utc).date().isoformat()==entry['day']
            counts[e['category']]+=1
        observed+=len(records)
    assert dict(counts)==entry['counts']
    assert observed==entry['count']==sum(entry['counts'].values()),entry['day']
    n+=observed
assert n==idx['count']
print(n,'history observations verified')

rec=site/'recovery'
ri=json.loads((rec/'index.json').read_bytes())
assert ri['asOf']==idx['created']
for f in [ri['features'],'places.bin',*ri['power'].values()]:
    assert (rec/f).stat().st_size<25*1024**2
    json.load(gzip.open(rec/f))
print('Recovery clock, features, places and power data verified')

for page in ['planning.html','recovery.html']:
    for ref in re.findall(r'(?:href|src)="([^"]+)"',(site/page).read_text(encoding='utf-8')):
        if not ref.startswith(('http','#')) and ref!='./':
            assert (site/ref).is_file(),ref
for name in ['bridges','markets','projects','field']:
    json.loads((site/'planning'/(name+'.json')).read_bytes())
print('Planning and Recovery static assets verified')
