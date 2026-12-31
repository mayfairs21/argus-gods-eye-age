"""Offline ensemble, calibration and missing-outcome checks."""
import tempfile,csv
import pilot861 as pilot
from chaos862 import *
import chaos862
score=read(OUT/'chaos-score.json')
with gzip.open(OUT/'chaos-pairs.csv.gz','rt') as f:
    ledger=list(csv.DictReader(f))
assert len(ledger)==59885
for year in ('2024','2025'):
    test=[r for r in ledger if r['cycleUTC'].startswith(year)]
    assert all((r['outcome']=='')==(int(r['readingCount'])<18) for r in test)
    for label,keep in [('All',lambda r:True),('TX',lambda r:r['fips'].startswith('48')),('48',lambda r:r['leadHours']=='48')]:
        g=score[year]['groups'][label]
        pairs=[r for r in test if r['outcome']!='' and keep(r)]
        assert len(pairs)==g['scored']
        for k in ['original','mean','regional','analog']:
            assert abs(np.mean([(float(r[k])-int(r['outcome']))**2 for r in pairs])-g[k]['brier'])<1e-7
for c in REPLAYS+NEW+['latest']:
    x=json.loads(gzip.decompress((OUT/f'chaos-{c}.bin').read_bytes()))
    d=read(OUT/('pilot-latest.json' if c=='latest' else f'replay-{c}.json'))
    assert (x['issue'],x['run'])==(d['issue'],d['run'])
    for h,frame in x['frames'].items():
        assert len(frame)==413
        for i,r in enumerate(frame):
            assert abs(r[-2]-d['frames'][h][i][0])<1e-6
            assert r[1]<=r[2]<=r[3]<=r[4] and abs(r[0]-sum(r[-1])/8)<2e-6
with tempfile.TemporaryDirectory() as temp:
    chaos862.OUT=Path(temp)
    db=pilot.connect(Path(temp));pilot.issue(db,d)
    try:record(db,x);raise AssertionError('replay accepted')
    except ValueError:pass
    x['frames']={int(k):v for k,v in x['frames'].items()};x['kind']='shadow'
    with db:record(db,x);record(db,x)
    assert db.execute('SELECT COUNT(*) FROM shadow862').fetchone()[0]==2065
    t=d['issue'];pilot.ingest(db,t+21600,{KEYS[0]:[[t+900*q,0] for q in range(1,25)]})
    pilot.verify(db,t+43200)
    assert publish(db,d['run'])['All']['n']==1
    db.close()
print('Verified paired scores, replay times, spread, shadow ledger and missing reports.')
