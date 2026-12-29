"""Verify AGE 4.0 static dependencies and content-addressed snapshots."""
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
print('AGE 4.0 files verified')
