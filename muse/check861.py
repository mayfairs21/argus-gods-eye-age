"""Offline release checks. No live reads or writes to the deployed warehouse."""
import tempfile,gzip,csv
from pilot861 import *
from model861 import score
with tempfile.TemporaryDirectory() as tmp:
    db=connect(Path(tmp));d=read(PUBLIC/'pilot-latest.json')
    issue(db,d);issue(db,d)
    count=db.execute('SELECT COUNT(*) FROM predictions').fetchone()[0]
    assert count==len(KEYS)*len(LEADS)
    t=d['issue']
    # Complete positive, explicit zero, sparse and late reports.
    rows={KEYS[i]:[[t+q*900,300 if i==0 and q>=5 else 0] for q in range(1,25 if i<2 else 16)] for i in range(3)}
    ingest(db,t+21600,rows)
    ingest(db,t+44000,{KEYS[3]:rows[KEYS[0]]})
    assert not verify(db,t+43199)['overall']['n']
    s=verify(db,t+43200)
    assert s['overall']['n']==2 and s['overall']['events']==1 and s['unscored']==411
    assert verify(db,t+43300)==s
    db.close()
with gzip.open(PUBLIC/'pilot-ledger.csv.gz','rt') as stream:
    rows=list(csv.DictReader(stream))
    eligible=[r for r in rows if r['outcome']!='']
    assert all(int(r['valid_readings'])>=18 for r in eligible)
    assert all(int(r['cycle_utc'])>=2024090100 for r in rows)
    def col(key):return np.array([float(r[key]) for r in eligible])
    s=score(col('outcome'),col('probability'),col('historical_baseline'))
    ref=read(PUBLIC/'pilot-score.json')['overall']
    for k in ('n','events','hits','misses','false'):assert s[k]==ref[k]
    assert abs(s['brier']-ref['brier'])<1e-6
    print('Verified ledgers, deduplication, delayed scoring and missing data.',len(rows),'test rows,',s['n'],'scored.')
