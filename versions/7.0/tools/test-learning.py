"""Exercise closed-loop learning and leakage guards with synthetic issued forecasts."""
import sqlite3,random
from learning import *
rng=random.Random(128)
db=sqlite3.connect(':memory:')
db.execute('CREATE TABLE calls(issued INTEGER,state TEXT,kind TEXT,h INTEGER,p REAL,b REAL,y INTEGER,settled INTEGER,PRIMARY KEY(issued,state,kind,h))')
setup(db)
regions=['S'+str(i) for i in range(52)]
def simulate(t):
    active={s:rng.random()<.32 for s in regions}
    # Constant, deliberately low reference with a strong weather signal.
    data={s:dict(values=[[p,.1,0,0] for p in (.05,.08,.13,.18)],rain=2*active[s],wind=int(active[s])) for s in regions}
    context={s:[('NWS','Flood warning')] if active[s] else [] for s in regions}
    info=apply(db,t,'flood',data,context,False)
    for s,row in data.items():
        assert all(a[0]<=b[0] for a,b in zip(row['values'],row['values'][1:]))
        v=rng.random()
        for h,x in zip(H,row['values']):
            y=int(v<(.8 if active[s] else .01))
            db.execute('insert into calls values(?,?,?,?,?,?,?,?)',(t,s,'flood',h,x[0],.1,y,t+2*D+h*3600))
    return info
first=simulate(0)
assert first['leader']=='Reference' and not first['models'][0]['ready']
assert not list(fetch(db,2*D,'flood',1))
assert len(list(fetch(db,2*D+3600,'flood',1)))==52
for i in range(1,70):
    info=simulate(i*D)
    if i<20:assert info['leader']=='Reference'
assert info['leader']=='Weighted',info['reason']
assert all(r['ready'] for r in info['stats'])
assert info['models'][0]['weights']['rain']>0
assert 'rain × wind' in info['models'][0]['weights']
assert info['changes'] and info['changes'][0][1:3]==('Reference','Weighted')
orig=list(db.execute('select p from calls where issued=0 order by state,h'))
assert all(v[0] in (.05,.08,.13,.18) for v in orig)
assert daily(db,69*D+900,'flood')['leader']=='Weighted'
assert db.execute('select count(*) from changes').fetchone()[0]==1
# A weak model cannot promote and a superior reference can regain selection.
bad=[dict(ready=True,scores=[.1,.2,.3],wins=[3,0,0],weeks=3) for i in H]
assert select(bad,0,False)[0]==0
assert select(bad,2,False)[0]==0
assert select(bad,2,True)[0]==2
assert select(bad[:3]+[dict(bad[-1],ready=False)],2,False)[0]==2
assert evaluate([dict(t=i,p=[.1,.1,.1],y=int(i>=10),eligible=True) for i in range(14)],0)['drift']
assert not evaluate([],0)['drift']
print('Synthetic 70-day test passed including promotion, data cutoffs, drift, ordering and fallback.',info['changes'])
