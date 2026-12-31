"""Reproducible outage hindcast. No forecast inputs from the validation or target window."""
import datetime as dt,json,math,os,gzip,csv
from pathlib import Path
from hrrr861 import counties,LEADS,UTC,ROOT,pilot_dates
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
import sklearn
FIPS=counties()
KEYS=list(FIPS)
START=1704067200
LIMIT=250
CUT=.2
BANDS=[0,.025,.05,.1,.2,.4,.6,.8,1.0001]
HOURS=(54,60,66,72)
def epoch(c):return int(dt.datetime.strptime(c,'%Y%m%d%H').replace(tzinfo=UTC).timestamp())
def clock(t):return dt.datetime.fromtimestamp(t,UTC).isoformat()
def read(p):return json.loads(p.read_text())
def save(path,d):
    path.parent.mkdir(parents=True,exist_ok=True)
    tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(d,separators=(',',':'),allow_nan=False,ensure_ascii=False));tmp.replace(path)
def regional():
    a=np.array([v[2:] for v in FIPS.values()])
    dist=np.linalg.norm((a[:,None]-a)*[94,111],axis=-1)
    near=((dist<=80)&(dist>0)).astype(float)
    return near/np.maximum(1,near.sum(axis=1)[:,None])
NEAR=regional()
def labels(file,work):
    # 15-minute ORNL runs; retain explicit zero, leave every missing cell unknown.
    dest=work/'quarter.npy'
    if dest.exists() and dest.stat().st_mtime>file.stat().st_mtime:return np.load(dest,mmap_mode='r')
    table=np.full((len(KEYS),366*96),-1,dtype='int32')
    for d in pd.read_csv(file,chunksize=250000,dtype={'fips_code':str},usecols=['fips_code','customers_out','run_start_time']):
        i=pd.Index(KEYS).get_indexer(d.fips_code.str.zfill(5))
        time=(pd.to_datetime(d.run_start_time,utc=True)-pd.Timestamp('2024-01-01',tz='UTC')).dt.total_seconds().to_numpy()
        value=pd.to_numeric(d.customers_out,errors='coerce').to_numpy()
        ok=(time>=0)&(time<table.shape[1]*900)&(time%900==0)&(value>=0)&(i>=0)
        np.maximum.at(table,(i[ok],(time[ok]/900).astype(int)),value[ok].astype(int))
    np.save(dest,table);return table
def observed(a):
    valid=(a>=0).sum(axis=1)
    hit=a>=LIMIT
    y=np.where(valid>=18,hit.any(axis=1).astype(int),-1)
    first=np.where(y==1,(hit.argmax(axis=1)+1)*.25,-1)
    return y,valid,a.max(axis=1),first
def priors(table):
    # Frozen January reference. No data from the first training issue or later.
    a=table[:,:31*96]
    valid=(a>=0).sum(axis=1)
    rate=((a>=LIMIT).sum(axis=1)+1)/(valid+50)
    avg=np.log1p(a.clip(0)).sum(axis=1)/(valid+1)
    return np.stack([np.log(rate),valid/a.shape[1],avg],axis=1)
def matrix(gust,h,prior):
    g=np.array([gust[f] for f in KEYS])
    return np.column_stack((g,np.maximum(0,g-12),NEAR@g,np.full(len(g),h/48),prior))
def loadcycle(store,c,prior):
    for h in LEADS:
        p=store/f'{c}-{h}.json'
        if not p.exists():continue
        grid=read(p)
        if grid['cycle']!=c or grid['h']!=h:raise ValueError('Forecast run mismatch')
        yield h,matrix(grid['gust'],h,prior),grid['received']
def logodds(p):
    a=np.clip(p,1e-5,1-1e-5)
    return np.log(a/(1-a)).reshape(-1,1)
def score(y,p,b,persist=None,lead=None):
    y,p,b=map(np.asarray,(y,p,b))
    if not len(y):return {'n':0}
    def loss(px,yy=y):return round(float(np.mean((px-yy)**2)),7)
    bs,base=loss(p),loss(b)
    pos=y==1;alert=p>=CUT
    bins=[]
    for lo,hi in zip(BANDS,BANDS[1:]):
        m=(p>=lo)&(p<hi)
        if m.any():bins.append([lo,min(1,hi),int(m.sum()),round(float(p[m].mean()),5),round(float(y[m].mean()),5)])
    r=dict(n=len(y),events=int(pos.sum()),brier=bs,baseline=base,skill=round(1-bs/base,4) if base else None,
      hits=int((pos&alert).sum()),false=int((~pos&alert).sum()),misses=int((pos&~alert).sum()),bins=bins)
    if persist is not None:
        v=np.asarray(persist);m=v>=0
        if m.any():r.update(persistence=loss(v[m],y[m]),paired=loss(p[m],y[m]),pairedN=int(m.sum()))
    if lead is not None and (pos&alert).any():r['lead']=float(np.median(np.asarray(lead)[pos&alert]))
    return r
def pack(job):
    m=job['model'];adj=job['adjust']
    v=dict(keys=KEYS,base=job['base'].tolist(),prior=job['prior'].tolist(),name=job['summary']['winner'],cal=[float(adj.intercept_[0]),float(adj.coef_[0,0])])
    if isinstance(m,HistGradientBoostingClassifier):
        v['bias']=float(m._baseline_prediction[0,0]);v['trees']=[]
        for stage in m._predictors:
            v['trees'].append([[int(n['feature_idx']),float(n['num_threshold']),int(n['left']),int(n['right']),float(n['value'])] for n in stage[0].nodes])
    else:
        w=m[1].coef_[0]/m[0].scale_;v['bias']=float(m[1].intercept_[0]-m[0].mean_@w);v['coef']=w.tolist()
    return v
def portable(v,x):
    s=np.full(len(x),v['bias'],dtype=float)
    if 'coef' in v:s+=x@np.array(v['coef'])
    for tree in v.get('trees',[]):
        for i,row in enumerate(x):
            k=0
            while True:
                f,t,l,r,w=tree[k]
                if not l and not r:s[i]+=w;break
                k=l if row[f]<=t else r
    a,b=v['cal']
    return 1/(1+np.exp(-a-b*np.clip(s,-math.log(99999),math.log(99999))))

def train(work,file):
    table=labels(file,work)
    prior=priors(table)
    examples=[];used=[]
    for c in pilot_dates():
        if c<'20240201':continue
        at=epoch(c)+21600
        j=(at-START)//900
        # Last observed reading no later than one hour before nominal issue.
        v=table[:,j-4];persist=np.where(v<0,-1,(v>=LIMIT).astype(int))
        for h,X,_ in loadcycle(work/'hrrr',c,prior):
            a=j+(h-6)*4
            y,n,peak,first=observed(table[:,a+1:a+25])
            examples.append((c,h,X,y,n,peak,np.where(first>0,h-6+first,-1),persist))
            used.append(c)
    def block(start,stop):
        rows=[r for r in examples if start<=int(r[0][4:6])<=stop]
        if len(rows)!=(len([c for c in pilot_dates() if start<=int(c[4:6])<=stop])*len(LEADS)):raise ValueError('Incomplete grids for split '+str(start))
        x,y,n,peak,lead,persist=[np.concatenate([r[i] for r in rows]) for i in range(2,8)]
        f=np.tile(np.arange(len(KEYS)),len(rows));h=np.repeat([r[1] for r in rows],len(KEYS))
        dates=np.repeat([int(r[0]) for r in rows],len(KEYS));m=y>=0
        return [a[m] for a in (x,y,f,h,lead,persist,dates)]
    train,select,cal,test=[block(*d) for d in ((2,4),(5,6),(7,8),(9,12))]
    x,y,f,*_=train
    # County frequency, shrunk toward pooled training prevalence.
    b=(np.bincount(f,weights=y,minlength=len(KEYS))+20*y.mean())/(np.bincount(f,minlength=len(KEYS))+20)
    models={'Logistic regression':make_pipeline(StandardScaler(),LogisticRegression(C=.5,max_iter=800)),
            'Boosted trees':HistGradientBoostingClassifier(max_iter=90,max_leaf_nodes=9,min_samples_leaf=60,learning_rate=.055,l2_regularization=4,early_stopping=False,random_state=861)}
    comparison={}
    for name,model in models.items():
        model.fit(x,y)
        comparison[name]=score(select[1],model.predict_proba(select[0])[:,1],b[select[2]])['brier']
    winner=min(comparison,key=comparison.get);m=models[winner]
    # Fit the probability correction only on July and August.
    adjust=LogisticRegression(C=5).fit(logodds(m.predict_proba(cal[0])[:,1]),cal[1])
    def probability(x):return adjust.predict_proba(logodds(m.predict_proba(x)[:,1]))[:,1]
    xx,yy,ff,hh,ll,vv,dates=test
    pred=probability(xx)
    def metrics(mask):
        return score(yy[mask],pred[mask],b[ff[mask]],vv[mask],ll[mask])
    overall=metrics(hh>0)
    summary=dict(overall=overall,leads={str(h):metrics(hh==h) for h in LEADS},
      states={s:metrics(np.array([FIPS[KEYS[i]][1]==s for i in ff])) for s in ('TX','LA','TN')},
      cases={k:metrics(dates==int(k)) for k in sorted(set(used)) if k>='20240901'},
      rows=[len(t[1]) for t in (train,select,cal,test)],selection=comparison,winner=winner,
      support={k:int(n) for k,n in zip(KEYS,np.bincount(ff,minlength=len(KEYS)))},
      validCounties=len(set(ff)),testedCycles=len(set(dates)),cut=CUT,threshold=LIMIT,
      windows=len(test[1]),unscored=len(set(dates))*len(LEADS)*len(KEYS)-len(yy),
      complete=bool(overall['brier']<overall['baseline'] and overall.get('paired',2)<overall.get('persistence',0)),
      sklearn=sklearn.__version__,cycles=sorted(set(used)),status='Research only')
    print(winner,comparison,overall,summary['rows'],flush=True)
    job=dict(model=m,adjust=adjust,prior=prior,base=b,summary=summary,keys=KEYS)
    weights=pack(job)
    assert np.max(np.abs(portable(weights,xx)-pred))<1e-6
    save(ROOT/'muse/weights861.json',weights)
    save(ROOT/'foresight/pilot-score.json',summary)
    # Each retrospective prediction, including unscored windows. Never intermingle with prospective results.
    with gzip.open(ROOT/'foresight/pilot-ledger.csv.gz','wt',newline='') as out:
        w=csv.writer(out);w.writerow(['cycle_utc','nominal_issue_utc','fips','lead_h','probability','historical_baseline','persistence','valid_readings','reported_peak','outcome','first_crossing_h'])
        for c,h,X,Y,N,peak,L,V in examples:
            if c<'20240901':continue
            pp=probability(X)
            for i,k in enumerate(KEYS):w.writerow([c,clock(epoch(c)+21600),k,h,round(pp[i],7),round(b[i],7),V[i] if V[i]>=0 else '',N[i],peak[i] if peak[i]>=0 else '',Y[i] if Y[i]>=0 else '',L[i] if L[i]>0 else ''])
    for c in ('2024091000','2024092600','2024122600'):
        out=forecast(job,work/'hrrr',c,epoch(c)+21600,table)
        save(ROOT/f'foresight/replay-{c}.json',out)
    return job
def forecast(job,store,c,at,table=None):
    assert job['keys']==KEYS
    run=epoch(c);out=dict(run=run,issue=at,mode='replay' if table is not None else 'shadow',frames={},model=job['name'] if 'cal' in job else job['summary']['winner'],version='861.1')
    for h,X,received in loadcycle(store,c,job['prior']):
        if table is None and received>at:raise ValueError('Forecast received after issue')
        p=portable(job,X) if 'cal' in job else job['adjust'].predict_proba(logodds(job['model'].predict_proba(X)[:,1]))[:,1]
        if table is not None:
            j=(at-START)//900+(h-6)*4
            y,n,peak,first=observed(table[:,j+1:j+25])
        out['frames'][str(h)]=[[round(p[i],6),round(X[i,0],2),round(job['base'][i],6)]+([int(y[i]),int(n[i]),int(peak[i])] if table is not None else []) for i in range(len(KEYS))]
    for h in HOURS:
        p=store/f'gfs-{c}-{h}.json'
        if not p.exists():continue
        g=read(p)
        if table is None and g['received']>at:continue
        out['frames'][str(h)]=[[None,g['gust'][k],None] for k in KEYS]
    return out
if __name__=='__main__':
    import sys
    work=Path(sys.argv[1]);work.mkdir(exist_ok=True,parents=True)
    train(work,Path(sys.argv[2]))
