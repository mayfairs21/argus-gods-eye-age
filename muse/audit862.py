"""Evaluate frozen models on original test windows and disjoint 2025 storm blocks."""
from chaos862 import *
from model861 import observed,BANDS,CUT,labels,priors
from scipy.optimize import brentq
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
import csv,pandas as pd,sys
DIMS=['original','mean','analog','regional','main','cross']
def table25(path):
    rows=np.full((len(KEYS),365*96),-1,dtype='int32')
    for d in pd.read_csv(path,chunksize=250000,dtype={'fips_code':str},usecols=['fips_code','customers_out','run_start_time']):
        i=pd.Index(KEYS).get_indexer(d.fips_code.str.zfill(5))
        t=(pd.to_datetime(d.run_start_time,utc=True)-pd.Timestamp('2025-01-01',tz='UTC')).dt.total_seconds().to_numpy()
        v=pd.to_numeric(d.customers_out,errors='coerce').to_numpy()
        ok=(t>=0)&(t<365*86400)&(t%900==0)&(v>=0)&(i>=0)
        np.maximum.at(rows,(i[ok],(t[ok]/900).astype(int)),v[ok].astype(int))
    return rows
def actual(table,c,h):
    i=(epoch(c)-epoch(c[:4]+'010100'))//900+4*h
    return observed(table[:,i+1:i+25])
def reference(a,y,t):
    mu=a.mean(axis=0);sd=np.maximum(a.std(axis=0),1e-6)
    x=(a-mu)/sd
    dist=np.concatenate([cKDTree(x[t!=day]).query(x[t==day])[0] for day in np.unique(t)])
    return dict(mu=mu.tolist(),sd=sd.tolist(),x=np.round(x,5).tolist(),y=y.tolist(),t=t.tolist(),p95=float(np.percentile(dist,95)))
def fit(work,table,cycles):
    train=[];cal=[];refs={}
    assert np.allclose(priors(table),PRIOR)
    for c in cycles:
        if not '202402'<=c[:6]<='202408':continue
        for h,x,a in vectors(work,c):
            y=actual(table,c,h)[0];mask=y>=0
            if c[:6]<='202406':
                refs.setdefault(str(h),[]).append((a[mask],y[mask],np.full(mask.sum(),int(c))))
                v=interaction(x,water(work,c,h));mask&=np.isfinite(v).all(axis=1)
                train.append((v[mask],y[mask]))
            else:
                cal.append((tree_score(x)[mask],y[mask],REGIONS[mask]))
    out={'analogs':{},'region':{}}
    for h,pairs in refs.items():out['analogs'][h]=reference(*[np.concatenate(v) for v in zip(*pairs)])
    x,y=[np.concatenate(v) for v in zip(*train)]
    for kind,z in [('main',x[:,:-3]),('cross',x)]:
        scaler=StandardScaler().fit(z)
        m=LogisticRegression(C=.25,max_iter=500).fit(scaler.transform(z),y)
        w=m.coef_[0]/scaler.scale_
        out[kind]=dict(w=w.tolist(),bias=float(m.intercept_[0]-scaler.mean_@w))
    p,y,state=[np.concatenate(v) for v in zip(*cal)]
    for r in np.unique(state):
        mask=state==r
        out['region'][r]=float(brentq(lambda z:(expit(logit(p[mask])+z)-y[mask]).sum()+25*z,-10,10))
    saveframe(ROOT/'muse/support862.bin',out)
def metrics(y,p):
    if not len(y):return {'n':0}
    ece=0;bins=[]
    for a,b in zip(BANDS,BANDS[1:]):
        m=(p>=a)&(p<b)
        if m.any():
            ece+=np.abs(np.sum(p[m]-y[m]))/len(y)
            bins.append([a,min(1,b),int(m.sum()),tidy(p[m].mean()),tidy(y[m].mean())])
    return dict(n=len(y),brier=round(float(((y-p)**2).mean()),8),ece=tidy(ece),bias=tidy(p.mean()-y.mean()),
        hits=int(((p>=CUT)&(y==1)).sum()),false=int(((p>=CUT)&(y==0)).sum()),miss=int(((p<CUT)&(y==1)).sum()),bins=bins)
def compare(rows):
    q={k:np.concatenate([r[k] for r in rows]) for k in ['y','n','h','f','cycle']+DIMS}
    def report(group):
        m=group&(q['y']>=0)
        out=dict(total=int(group.sum()),scored=int(m.sum()),empty=int((group&(q['n']==0)).sum()),sparse=int((group&(q['n']>0)&(q['n']<18)).sum()),
            yes=int((m&(q['y']==1)).sum()))
        for method in DIMS:
            ok=m&np.isfinite(q[method])
            out[method]=metrics(q['y'][ok],q[method][ok])
        for method in ('mean','analog','regional'):
            assert out[method]['n']==out['scored']
            if m.any():out[method]['skill']=tidy(1-out[method]['brier']/out['original']['brier']) if out['original']['brier'] else None
        assert out['main']['n']==out['cross']['n']
        return out
    states=STATES[q['f']]
    groups={'All':q['h']>0,**{k:states==k for k in ('TX','LA','TN')},**{str(h):q['h']==h for h in LEADS},'TX48':(states=='TX')&(q['h']==48)}
    groups.update({s:REGIONS[q['f']]==s for s in ('West TX','Central TX','East TX')})
    if min(q['cycle'])>2025000000:
        groups.update({v:q['cycle']//10000==k for k,v in [(202503,'March'),(202504,'April'),(202507,'July')]})
    audit={}
    for i,f in enumerate(KEYS):
        m=q['f']==i
        audit[f]=[int(m.sum()),int((q['y'][m]>=0).sum()),int((q['n'][m]==0).sum()),int((q['y'][m]==1).sum())]
    return {'groups':{k:report(m) for k,m in groups.items()},'coverage':audit,'cycles':sorted(set(q['cycle'].tolist()))}
def base_snapshot(c,work,table,result):
    frames={}
    for h in LEADS:
        y,n,peak,_=actual(table,c,h);g=wind(work,c,h)
        frames[h]=[[tidy(result[h]['original'][i]),float(g[i]),tidy(BASE['base'][i]),int(y[i]),int(n[i]),int(peak[i])] for i in range(len(KEYS))]
    for h in (54,60,66,72):
        path=work/'hrrr'/f'gfs-{c}-{h}.json'
        if path.exists():frames[h]=[[None,g,None] for g in ordered(read(path)['gust'])]
    save(OUT/f'replay-{c}.json',dict(run=epoch(c),issue=epoch(c)+21600,mode='replay',frames=frames,model=BASE['name'],version='861.1'))
def run(work):
    d=read(OUT/'pilot-score.json')
    tables={'2024':labels(work/'eagle24.csv',work),'2025':table25(work/'eagle25.csv')}
    fit(work,tables['2024'],d['cycles'])
    b=bundle_load()
    with gzip.open(OUT/'pilot-ledger.csv.gz','rt') as f:
        old={(r['cycle_utc'],int(r['lead_h']),r['fips']):r for r in csv.DictReader(f)}
    report={'regions':b['region'],'waterTerms':b['cross']['w'][-3:]}
    used=set()
    with gzip.open(OUT/'chaos-pairs.csv.gz','wt',newline='') as f:
        csvout=csv.writer(f)
        csvout.writerow(['cycleUTC','fips','leadHours','readingCount','outcome']+DIMS+['p10','p90','within5pp','novelty']+['gep%02d'%m for m in gefs.MEMBERS])
        for year,cycles in [('2024',list(d['cases'])),('2025',NEW)]:
            rows=[];table=tables[year]
            for c in cycles:
                forecast=compute(work,c,b)
                if c in REPLAYS+NEW:
                    if c in NEW:base_snapshot(c,work,table,forecast)
                    out=output(c,forecast,epoch(c)+21600,'replay')
                    i=(epoch(c)-epoch(year+'010100'))//900+24
                    out['inputCounts']=(table[:,i-6:i-3]>=0).sum(axis=1).tolist()
                    saveframe(OUT/f'chaos-{c}.bin',out)
                for h,r in forecast.items():
                    y,n,peak,_=actual(table,c,h)
                    assert all(np.isfinite(r[k]).all() for k in ('mean','original','analog','regional'))
                    for i,k in enumerate(KEYS):
                        if year=='2024':
                            key=c,h,k
                            prev=old[key];used.add(key)
                            assert int(prev['outcome'] or -1)==y[i] and int(prev['valid_readings'])==n[i]
                            assert abs(float(prev['probability'])-r['original'][i])<.000001
                            r['original'][i]=float(prev['probability'])
                        csvout.writerow([c,k,h,n[i],int(y[i]) if y[i]>=0 else '']+[round(r[k][i],8) if np.isfinite(r[k][i]) else '' for k in DIMS+['low','high','agree','novelty']]+[round(p,7) for p in r['member'][i]])
                    rows.append(dict(y=y,n=n,h=np.full(len(KEYS),h),f=np.arange(len(KEYS)),cycle=np.full(len(KEYS),int(c)),**{k:r[k] for k in DIMS}))
                print('Paired',c,flush=True)
            report[year]=compare(rows)
    assert used==set(old) and report['2024']['groups']['All']['scored']==10274
    latest=read(OUT/'pilot-latest.json');c=dt.datetime.fromtimestamp(latest['run'],UTC).strftime('%Y%m%d%H')
    result=compute(work,c,b)
    for h in LEADS:
        assert np.max(np.abs(result[h]['original']-np.array(latest['frames'][str(h)])[:,0]))<1e-6
    saveframe(OUT/'chaos-latest.bin',output(c,result,latest['issue'],'retrospective'))
    save(OUT/'chaos-score.json',report)
if __name__=='__main__':run(Path(sys.argv[1]))
