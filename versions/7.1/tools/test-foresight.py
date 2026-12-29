"""Network-free unit and integration tests. Uses a fresh temporary state."""
import json,gzip,tempfile,sys,sqlite3,shutil,contextlib,io
from pathlib import Path
from unittest.mock import patch
import foresight as f
from regional import cell,score,analogs
D=f.D
assert f.road('Water over the highway.')
assert f.road('Tree down across the road.')
assert not f.road('Gauge at Lincoln Road reached flood stage.')
assert not f.road('No road closures reported.')
assert f.count([5,6,7],5,7)==2
assert not f.covered_window(100,2*D,{0})
assert f.covered_window(100,D,{0})
assert f.summary([[.3,.2,1],[.7,.5,0]])['skill']<0
assert cell(-90,-180)=='0.0' and cell(90,180)=='8.17'
assert score([.3,.8])==70
assert analogs([(-i*D,30,50 if i%2 else 25) for i in range(40)],1)['p']==.5
assert analogs([(-i*D,30,50 if i%2 else 25) for i in range(40)],7)['p'] is None
e={'props':{'state':'TN','product_id':'202612011200-K','typetext':'FLOOD','remark':'Road closed.'}}
A=f.series([e,e],{'TN'});t=f.stamp('2026-12-01T12:00Z')
assert A['TN']['road']==[t] and A['TN']['flood']==[t]
assert f.features(A['TN'],t,'road')[0]==0 and f.features(A['TN'],t+1,'road')[0]>0
with tempfile.TemporaryDirectory() as tmp:
    site=Path(tmp)
    for folder in ('history','assets','data'):(site/folder).symlink_to(f.root/'site'/folder,target_is_directory=True)
    shutil.copytree(f.root/'site/foresight',site/'foresight')
    view=json.loads((site/'foresight/index.json').read_bytes())
    if not view['archived']:raise SystemExit('Run on a clean release')
    t=view['t'];state=site/'state.db'
    def run(at):
        with patch.object(sys,'argv',['foresight','--site',str(site),'--state',str(state)]),patch.object(f.time,'time',return_value=at):f.main()
    # Use the last source refresh as a simulated issue clock.
    issued=view['source']
    run(issued);run(issued);run(issued+900)
    db=sqlite3.connect(state)
    assert db.execute('select count(*) from calls').fetchone()[0]==832
    assert db.execute('select count(*) from issues').fetchone()[0]==2
    assert db.execute('select count(*) from calls where y is not null').fetchone()[0]==0
    first=db.execute('select p from calls order by rowid limit 1').fetchone()
    A={s:{k:[] for k in ['road','flood']} for s in view['states']}
    A['TN']['flood']=[issued+5]
    f.result(db,A,t+7*D,set(),t//D*D+7*D)
    assert db.execute('select count(*) from calls where y is not null').fetchone()[0]==0
    coverage=set(range(t//D,t//D+8))
    f.result(db,A,t+7*D,coverage,t//D*D+7*D)
    assert db.execute('select sum(y) from calls').fetchone()[0]==4
    assert db.execute('select p from calls order by rowid limit 1').fetchone()==first
    assert db.execute('select count(*) from calls where y=0').fetchone()[0]==828
    assert len(json.loads((site/'foresight/index.json').read_bytes())['ledger'])>=1
    db.close()
    try:run(t+D)
    except SystemExit as err:assert 'Stale' in str(err)
    else:raise AssertionError('stale data accepted')
    for k in ['road','flood']:
        replay=json.loads(gzip.decompress((site/'foresight'/(k+'-replay.gz')).read_bytes()))['rows']
        for i,h in enumerate(f.H):
            result=f.summary(row[3:] for row in replay if row[2]==h)
            assert result==view['scores'][k][i]
        for r in view['forecasts'][k].values():
            ps=[v[0] for v in r['values']]
            assert ps==sorted(ps) and 0<=ps[0]<=ps[-1]<=1
print('Foresight tests passed')
