"""Offline smoke tests for the adaptive forecast, gates, labels and Muse integration."""
import tempfile
from pathlib import Path
import pilot861 as pilot,live863 as live,chaos862 as chaos
from report863 import *
from history863 import recovery,customers
model=read(MODEL)
summary=read(OUT/'adaptive-score.json')
d=pd.read_csv(OUT/'adaptive-ledger.csv.gz',dtype={'cycleUTC':str,'fips':str})
assert not d.duplicated(['cycleUTC','fips','leadHours']).any()
assert (d.outcome.isna()==(d.readingCount<18)).all()
assert (d.outcome.dropna()==(d.peak[d.outcome.notna()]>=250)).all()
assert len(d)==74340 and (d['sample']=='held-out').sum()==14455
assert d.loc[d['sample']=='development','cycleUTC'].max()==model['last']<min(EXTRA)
assert not set(EXTRA)&set(NEW)
assert all(v['model'] for v in model['models'].values())
assert np.allclose(d[['w_'+k for k in METHODS]].sum(axis=1),1)
assert d.adaptive.between(0,1).all()
assert (d[['by'+str(k) for k in TARGETS]].diff(axis=1).iloc[:,1:]>=0).all().all()
assert d.weather.all() and d.analysis.notna().all()
for sample,key in [('held-out','test'),('reviewed','legacy')]:
    x=d[d['sample']==sample].dropna(subset=['outcome'])
    for k in METHODS+['adaptive','prior']:
        ref=summary[key]['groups']['All'][k]
        assert abs(((x[k]-x.outcome)**2).mean()-ref['brier'])<1e-6
        assert ref['miss']==sum((x[k]<.2)&(x.outcome==1))
        assert ref['false']==sum((x[k]>=.2)&(x.outcome==0))
    assert x.loc[(x.adaptive>=.2)!=(x.outcome==1),'flags'].str.contains('adaptive').all()
    assert set(x.cycleUTC)==set(EXTRA if key=='test' else NEW)
    print(sample,len(x),summary[key]['groups']['All']['adaptive']['skill'])
test=d[d.cycleUTC==EXTRA[0]].copy()
original=predict(prepare(test),model).adaptive
test[['outcome','peak','readingCount','recovery','analysis']]=0
assert np.allclose(original,predict(prepare(test),model).adaptive)
assert recovery([0]*4)==(1.,1.) and np.isnan(recovery([0,-1,0,0,0,0])[0])
p=update(.1,.1,.1,0,.7)
assert abs(update(p,.1,.1,.7,.7)-p)<1e-10
assert abs(update(p,.1,.2,.7,0)-.2)<1e-10
for c in EXTRA+NEW+REPLAYS+['latest']:
    x=json.loads(gzip.decompress((OUT/f'adaptive-{c}.bin').read_bytes()))
    assert set(map(int,x['frames']))==set(LEADS) and all(len(a)==413 for a in x['frames'].values())
    if c!='latest':
        for h in LEADS:
            frame=d[(d.cycleUTC==c)&(d.leadHours==h)].sort_values('fips')
            assert np.allclose([r[x['cols'].index('adaptive')] for r in x['frames'][str(h)]],frame.adaptive,atol=1e-6)
with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp);live.OUT=path
    file=path/'customers.csv'
    file.write_text('County FIPS,Customers,Customer Type\n22001,300,collected\n22003,700,mixed\n22005,900,modeled\n')
    dbref={'2025':customers(file,2025)}
    assert denominator(dbref,2024,'22001') is None
    assert denominator(dbref,2025,'22003')==[700,'mixed',2025]
    db=pilot.connect(path)
    shadow=read(OUT/'pilot-latest.json')
    ensemble=json.loads(gzip.decompress((OUT/'chaos-latest.bin').read_bytes()))
    t=shadow['issue'];run=shadow['run']
    pilot.issue(db,shadow)
    try:
        live.record(db,ensemble,{},{});raise AssertionError('reconstruction accepted')
    except ValueError:pass
    ensemble['kind']='shadow'
    with db:chaos.record(db,{**ensemble,'frames':{int(k):v for k,v in ensemble['frames'].items()}})
    c=pd.Timestamp(run,unit='s',tz='UTC').strftime('%Y%m%d%H')
    fields={(c,h):{k:[r[x['cols'].index(k)] for r in x['frames'][str(h)]] for k in ['temp','dbz','gust']} for h in LEADS}
    with db:
        for _ in range(2):live.record(db,ensemble,fields,{})
    assert db.execute('SELECT count(*) FROM forecast863').fetchone()[0]==2065
    with db:live.publish(db,path,run,t,False)
    def snap():return json.loads(gzip.decompress((path/'adaptive-latest.bin').read_bytes()))
    a=snap()
    pilot.ingest(db,t+900,{KEYS[0]:[[t-2700,900]]})
    with db:live.publish(db,path,run,t+900,False)
    b=snap()
    assert a['frames']['12'][0][-1]!=b['frames']['12'][0][-1]
    with db:live.publish(db,path,run,t+900,False)
    assert b==snap()
    pilot.ingest(db,t+21600,{f:[[t+900*i,300 if j==0 else 2] for i in range(1,25)] for j,f in enumerate(KEYS[:2])})
    pilot.verify(db,t+43200)
    with db:live.publish(db,path,run,t+43200,False)
    result=read(path/'adaptive-live.json')['groups']['All']
    assert result['n']==2 and result['empty']==411 and result['events']==1
    assert live.learn(db,model,t+43201)==2
    db.close()
print('8.6.3 checks passed.')
