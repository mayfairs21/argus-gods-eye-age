"""Same-window comparisons, coverage accounting and error investigations."""
import json,gzip
from adaptive863 import *
from history863 import EXTRA,customers
from chaos862 import NEW,REPLAYS,saveframe

def value(x):return round(float(x),7) if np.isfinite(x) else None
def rate(a,b):return value(a/b) if b else None
def metrics(d,k):
    p=d[k].to_numpy();y=d.outcome.to_numpy()
    hits=(p>=.2)&(y==1);n=len(y);yes=int(y.sum())
    miss=yes-int(hits.sum());false=int(((p>=.2)&(y==0)).sum())
    ece=0;bins=[]
    for lo,hi in zip(BANDS,BANDS[1:]):
        m=(p>=lo)&(p<hi)
        if m.any():
            ece+=abs((p[m]-y[m]).sum())
            bins.append([lo,min(hi,1),int(m.sum()),value(p[m].mean()),value(y[m].mean())])
    lead=d.lead[hits].dropna()
    eligible=(d.ongoing==0)&(y==1)&d.lead.notna()
    return dict(brier=value(np.mean((p-y)**2)) if n else None,bias=value((p-y).mean()) if n else None,
        ece=rate(ece,n),miss=miss,false=false,missRate=rate(miss,yes),falseRate=rate(false,n-yes),
        far=rate(false,false+hits.sum()),lead=value(lead.median()) if len(lead) else None,
        early=int((eligible&hits&(d.lead>=6)).sum()),eligible=int(eligible.sum()),bins=bins)

def compare(d,full=False):
    a=d[d.outcome.notna()]
    out=dict(total=len(d),n=len(a),empty=int((d.readingCount==0).sum()),sparse=int(d.readingCount.between(1,17).sum()),
             events=int(a.outcome.sum()),observedSparse=int(((d.peak>=250)&(d.readingCount<18)).sum()))
    for k in (METHODS+['prior','adaptive'] if full else ['mean','adaptive']):
        m=metrics(a,k)
        m['skill']=value(1-m['brier']/out['mean']['brier']) if k!='mean' and out['mean']['brier'] else None
        if not full:m.pop('bins')
        out[k]=m
    if full:
        out['thresholds']=[]
        for cut in [.10,.125,.15,.175,.20,.25,.30]:
            flagged=a.adaptive>=cut
            out['thresholds'].append([cut,int(((a.outcome==1)&~flagged).sum()),int(((a.outcome==0)&flagged).sum()),
                int(((a.outcome==1)&(a.ongoing==0)&flagged&(a.lead>=6)).sum())])
        s=a[(a.outcome==1)&a.peak.notna()&a.severity.notna()]
        rec=s[s.recovery.notna()|(s.follow>=6)]
        out.update(severityN=len(s),peakMAE=value((s.peak-s.severity).abs().mean()) if len(s) else None,
            recoveryN=len(rec),recoveryBrier=value(((rec.by6-(rec.recovery<=6).astype(float))**2).mean()) if len(rec) else None)
    return out

def diagnose(d,model):
    d=d.copy()
    d['flags']=''
    def add(m,s):d.loc[m,'flags']+=s+' | '
    y=d.outcome
    for k in ['mean','adaptive']:
        add((d[k]<.2)&(y==1),k+' miss');add((d[k]>=.2)&(y==0),k+' false alarm')
    add(d.readingCount==0,'no readings')
    add(d.readingCount.between(1,17),'sparse readings')
    add((d.readingCount<18)&(d.peak>=250),'partial threshold crossing')
    add(d.recent<0,'prior observation missing')
    add(~d.weather,'forecast fields incomplete')
    add(d.novelty>1,'unusual analog distance')
    add(d.regime.map({k:v['n'] for k,v in model['models'].items()}).fillna(0)<200,'limited regime sample')
    add(d.analysis.isna(),'gust check unavailable')
    diff=d.gust-d.analysis
    add(diff>=5,'gust high vs analysis')
    add(diff<=-5,'gust low vs analysis')
    add(d.outcome.eq(1)&(d.peak>2*d.severity),'peak underestimated')
    add(d.outcome.eq(1)&(2*d.peak<d.severity),'peak overestimated')
    add((d.by6<.2)&(d.recovery<=6),'faster relief')
    add((d.by6>.8)&(d.follow>=6)&~(d.recovery<=6),'slower relief')
    group=d.groupby(['state','regime','leadHours'])
    resid=(d.adaptive-y).groupby([d.state,d.regime,d.leadHours]).transform('mean')
    ok=group.outcome.transform('count')>=40
    add(ok&(resid>.05),'group high bias')
    add(ok&(resid<-.05),'group low bias')
    d['flags']=d['flags'].str.rstrip(' |')
    return d

def report(d,model):
    d=diagnose(d,model)
    out={'All':compare(d,True)}
    for k in ['state','regime','leadHours','cycleUTC']:
        for label,rows in d.groupby(k):out[str(label)]=compare(rows)
    out['TX48']=compare(d[(d.state=='TX')&(d.leadHours==48)])
    fail=d[d.outcome.notna()&((d.adaptive>=.2)!=(d.outcome==1))]
    flags=fail['flags'].str.split(' | ',regex=False).explode().value_counts()
    flags={k:int(v) for k,v in flags.items() if not k.startswith(('mean ','adaptive '))}
    worst=fail.assign(loss=(fail.adaptive-fail.outcome).abs()).nlargest(15,'loss')
    details=json.loads(worst[['fips','cycleUTC','leadHours','regime','mean','adaptive','outcome','flags']].to_json(orient='records'))
    return dict(groups=out,flags=flags,worst=details,failed=len(fail))

def coverage(d):
    return dict(all=compare(d),distribution=[int((d.readingCount==i).sum()) for i in range(25)],
        counties={k:[len(g),int(g.outcome.notna().sum()),int((g.readingCount==0).sum())] for k,g in d.groupby('fips')},
        states={k:compare(g) for k,g in d.groupby('state')})

def snapshot(d,run,issue,kind):
    cols='regime mean specialist analog regional w_mean w_specialist w_analog w_regional prior adaptive recent severity by1 by3 by6 by12 by24 by48 temp dbz gust novelty'.split()
    cols+=[k for k in ['readingCount','outcome','peak','lead','recovery','follow','analysis','flags','revised'] if k in d]
    frames={}
    for h,g in d.groupby('leadHours'):
        g=g.sort_values('fips')
        if g.fips.tolist()!=KEYS:raise ValueError('County alignment')
        frames[str(h)]=json.loads(g[cols].to_json(orient='values',double_precision=6))
    return dict(run=run,issue=issue,kind=kind,cols=cols,frames=frames)

def catalog():
    return read(OUT/'adaptive-customers.json')
def denominator(db,year,fips):
    return next((db[k][fips] for k in sorted(db,reverse=True) if int(k)<=int(year) and fips in db[k]),None)
def add_fraction(d,db):
    d=d.copy()
    rows=[denominator(db,c[:4],f) or [None,None,None] for c,f in zip(d.cycleUTC,d.fips)]
    d[['customers','type','vintage']]=pd.DataFrame(rows,index=d.index)
    d['peakShare']=(d.peak/d.customers).where((d.peak<=d.customers)&d.outcome.notna())
    return d

def build():
    raw=pd.read_csv(ROOT/'muse/examples863.csv.gz',dtype={'cycleUTC':str,'fips':str})
    d=prepare(raw)
    trainset=d[d.cycleUTC.str.startswith('2024')]
    model=train(trainset)
    save(MODEL,model)
    pred=predict(d,model)
    test=pred[pred.cycleUTC.isin(EXTRA)]
    panel=pred[pred.cycleUTC.isin(NEW)]
    dev=pred[pred.cycleUTC.str.startswith('2024')]
    result=dict(test=report(test,model),legacy=report(panel,model),
        training={k:{i:m[i] for i in ('n','positive','cycles')} for k,m in model['models'].items()},
        recovery={k:m['n'] for k,m in model['recovery'].items()},
        coverage={'2024':coverage(dev),'2025':coverage(panel),'new':coverage(test)})
    # Store no development performance claims. Replays carry a development label.
    for group in result['coverage'].values():
        for a in [group['all'],*group['states'].values()]:
            for k in ['mean','adaptive']:a.pop(k)
    save(OUT/'adaptive-score.json',result)
    for c in REPLAYS+NEW+EXTRA:
        p=diagnose(pred[pred.cycleUTC==c],model)
        saveframe(OUT/f'adaptive-{c}.bin',snapshot(p,epoch(c),epoch(c)+21600,
            'Development' if c in REPLAYS else 'Previously reviewed' if c in NEW else 'Held out'))
    export=pd.concat([diagnose(x,model) for x in (dev,panel,test)])
    export['sample']=np.select([export.cycleUTC.isin(NEW),export.cycleUTC.isin(EXTRA)],['reviewed','held-out'],'development')
    add_fraction(export,catalog()).to_csv(OUT/'adaptive-ledger.csv.gz',index=False,float_format='%.8g')
    print('Training',result['training'],'\nNew dates',result['test']['groups']['All'])
if __name__=='__main__':
    import sys
    if len(sys.argv)>1:
        db=catalog() if (OUT/'adaptive-customers.json').exists() else {}
        year=int(sys.argv[2])
        db['2024']=read(ROOT/'muse/totals2024.json')
        db[str(year)]=customers(sys.argv[1],year,modeled=year==2022)
        save(OUT/'adaptive-customers.json',db)
    build()
