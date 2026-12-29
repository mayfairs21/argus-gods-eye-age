"""County model integrity, geographic matching and independent forward scores."""
import sqlite3,gzip,json
import foresight as f, counties as c
from record import root
site=root/'site'
view=json.loads((site/'foresight/index.json').read_bytes())
local=json.load(gzip.open(site/'foresight'/view['countyFile']))
assert local['t']==view['t'] and local['archived']==view['archived']
names,aliases=c.lookup(site,view['states'])
assert names['47165']==['TN','Sumner County']
assert aliases['TN','sumner']!=aliases['KS','sumner']
assert ('VA','fairfax') not in aliases
assert c.assign([{'category':'storm_report','props':{'state':'TN','county':'Unknown'}}],aliases)==([],1)
assert set(names)==set(local['areas'])
for code,e in local['areas'].items():
    for k in c.KINDS:
        if not e[k]:
            assert not e['history'];continue
        assert e[k]['n']>=14 and e['history']
        for i in (0,1):
            arr=[r[i] for r in e[k]['values']]
            assert len(arr)==4 and arr==sorted(arr) and 0<=min(arr)<=max(arr)<=1
# Isolate verification from the state ledger. No early scoring, double scoring or edits.
db=sqlite3.connect(':memory:')
t=view['t'];D=f.D
data={'47165':{'road':[t+1200],'flood':[]}}
batch={'47165':{k:{'values':[[.4,.3]]*4} for k in c.KINDS}}
def issue(at,coverage):
    return c.forward(f,db,data,at,coverage,batch)[0]
coverage=set(range(t//D,t//D+10))
assert not issue(t,coverage)['road']
assert not issue(t+2*D,coverage)['road']
assert not issue(t+6*D,set())['road']
totals=issue(t+6*D+900,coverage)
for i in range(4):
    assert totals['road']['47165'][i][1]==1 and totals['flood']['47165'][i][1]==0
assert issue(t+6*D+1800,coverage)==totals
assert c.unpack(db.execute('select predictions from county_issues where t=?',(t,)).fetchone()[0])['47165']['flood'][0]==[.4,.3]
print('County matching, probability bounds, forward scoring delay, missing dates and immutability passed.')
from crime import build,month,label
import datetime as dt,tempfile
from pathlib import Path
with tempfile.TemporaryDirectory() as folder:
    path=Path(folder)/'county.csv'
    body='fips,month,category,count\n'+''.join('47165,'+label(month('2022-12')+n,12)+',V,12\n' for n in range(48))
    def result(text):
        path.write_text(text)
        study=build(dt.date(2026,12,29),view['t'],sqlite3.connect(':memory:'),county_file=path)
        return [a for a in study['cards'] if a.get('fips')]
    r=result(body)[0]
    assert r['area']=='Sumner County, TN' and r['target']=='2027-01' and r['model']['point']==12
    assert result(body.replace('47165','99999'))==[]
    assert result(body+'47165,2026-11,V,8\n')==[]
    assert result(body.replace('47165,2025-01,V,12\n',''))[0]['model'] is None
print('County crime import, lead, incomplete rows, duplicates and geography passed.')
