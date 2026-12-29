"""Compact offline paths for the two Foresight maps. Rebuild if boundaries change."""
import json,gzip,math
from pathlib import Path
a=Path(__file__).resolve().parents[1]/'site/assets'
def path(points,tol):
    out=[];px=py=-999
    for x,y in points:
        if abs(x-px)+abs(y-py)<tol:continue
        px,py=x,y;out.append(f'{x:.1f},{y:.1f}')
    return 'M'+' '.join(out)+'Z' if len(out)>2 else ''
def project(x,y):
    if code=='AK':return 105+((x+152+180)%360-180)*2.35,378-(y-62)*4.8
    if code=='HI':return 223+(x+157)*11,399-(y-20.8)*11
    if code=='PR':return 535+(x+66.5)*27,410-(y-18.2)*27
    d=(x+96)*.011
    return 415+2.18*(1260-y*17)*math.sin(d),-400+(1260-y*17)*math.cos(d)
def coords(p):
    x=y=0
    for i in range(0,len(p),2):
        x+=p[i];y+=p[i+1]
        if code=='HI' and x< -16100000:continue
        yield project(x/1e5,y/1e5)
states={}
for name,code,x,y,box,polys in json.load(gzip.open(a/'states.bin')):
    if code in ('GU','AS','MP','VI'):continue
    states[code]=[round(v) for v in project(x,y)]+[''.join(path(coords(p),1.15) for p in polys)]
world=''
for f in json.loads((a/'land.json').read_bytes())['features']:
    g=f['geometry']
    for polygon in [g['coordinates']] if g['type']=='Polygon' else g['coordinates']:
        world+=path((((x+180)*2,(90-y)*2) for x,y in polygon[0]),1.3)
(a/'risk-map.json').write_text(json.dumps(dict(states=states,world=world)),encoding='utf-8')
