"""Local regression checks. Run after publishing new atlas files to a staging directory."""
import json,sys,math,gzip,glob
from pathlib import Path
from refresh import county,OUT
get=lambda s:json.loads((OUT/s).read_text(encoding='utf8'))
a=get('plants.json');p=a['rows'];ids={e['id'] for e in p}
assert len(ids)==len(p)
d={k:v for path in (OUT/'units').glob('*.json') for k,v in json.loads(path.read_text(encoding='utf8')).items()}
assert ids==d.keys()
assert sum(len(r['units']) for r in d.values())==sum(a['counts'].values())
assert set('TN CA TX AK HI'.split())<={e['state'] for e in p}
assert {'Existing','Proposed','Under construction','Retired'}<={k for e in p for k in e['groups']}
assert any('Solar' in e['fuels'] and 'Battery' in e['fuels'] for e in p)
assert {'Coal','Gas'}<=set(next(r['fuels'] for r in p if r['id']=='3403'))
for e in p:
 r=d[e['id']]
 assert math.isclose(sum((u[3] or 0) for u in r['units'] if u[1]=='Existing'),e['mw'] or 0,abs_tol=.001)
 for y,h in r['history'].items():
  if 'cf' in h:
   import calendar
   assert len(h['values'])==12 and h['annual']!=None
   assert abs(h['annual']*100/h['basis']/(8784 if calendar.isleap(int(y)) else 8760)-h['cf'])<.001
v=dict(fips='47165',time=42,out=12,total=100)
rows=county([v,v,{**v,'out':24,'time':41},{**v,'fips':'47037','out':0},{**v,'fips':'47039','out':None},{**v,'fips':'47041','total':4}])
assert len(rows)==3 and rows['47165'][1]==12 and rows['47037'][1]==0 and rows['47041'][2]==None
assert set(get('now.json'))<={r[0] for r in get('counties.json')}
print(len(p),'unique plants;',sum(a['counts'].values()),'unit records;',len(get('now.json')),'counties reporting')
