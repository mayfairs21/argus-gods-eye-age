"""Frozen adaptive outage challenger. No observations of a target enter its issued forecast."""
import numpy as np
import pandas as pd
from scipy.special import expit,logit,softmax
from sklearn.linear_model import LogisticRegression,Ridge
from chaos862 import KEYS,REGIONS,STATES,LEADS,ROOT,OUT,read,save,epoch
REG=dict(zip(KEYS,REGIONS.tolist()))
STATE=dict(zip(KEYS,STATES.tolist()))
EXPERTS=['Tropical','Thunderstorm','Winter','Heat','Ordinary']
METHODS=['mean','analog','regional','specialist']
FEATURES=['wind','windTail','warm','cold','echo','leadScale','tx','tn','mean','analog','regional','spread','novelty']
BANDS=[0,.025,.05,.1,.2,.4,.6,.8,1.0001]
TARGETS=[1,3,6,12,24,48]
MODEL=ROOT/'muse/adaptive863.json'

def prepare(d):
    d=d.copy().reset_index(drop=True)
    d['state']=d.fips.map(STATE);d['region']=d.fips.map(REG)
    d['tx']=(d.state=='TX').astype(int);d['tn']=(d.state=='TN').astype(int)
    d['spread']=d.p90-d.p10;d['leadScale']=d.leadHours/48
    d['weather']=d[['gust','temp','dbz']].notna().all(axis=1)
    d['wind']=d.gust.fillna(7)
    d['windTail']=(d.wind-13).clip(lower=0)
    d['echo']=(d.dbz.fillna(0)-15).clip(lower=0)
    d['cold']=(7-d.temp.fillna(17)).clip(lower=0)
    d['warm']=(d.temp.fillna(17)-27).clip(lower=0)
    # A known tropical system at initialization and local wind are both required.
    if 'tropical' not in d:
        d['tropical']=d.cycleUTC.isin(['2024091000','2024091100','2024092600','2024092700'])
    tropical=d.tropical & (d.wind>=9)
    severe=(d.dbz>=40)|((d.dbz>=28)&(d.wind>=13))
    d['regime']=np.select([~d.weather,tropical,d.temp<=1,severe,d.temp>=33],
        ['Unknown','Tropical','Winter','Thunderstorm','Heat'],'Ordinary')
    d['signal']=np.select([d.recent<0,d.recent>=250,d.recent>=50],['missing','high','raised'],'low')
    return d

def fit_linear(d,y,weight=None,regression=False):
    x=d[FEATURES].to_numpy(float);avg=x.mean(axis=0);sd=x.std(axis=0).clip(.05)
    if regression:
        m=Ridge(alpha=80)
    else:
        if len(set(y))<2:return None
        m=LogisticRegression(C=.08,max_iter=400)
    m.fit((x-avg)/sd,y,sample_weight=weight)
    coef=m.coef_.ravel()/sd
    return {'w':coef.tolist(),'b':float(np.ravel(m.intercept_)[0]-avg@coef)}
def linear(d,m):
    return d[FEATURES].to_numpy(float)@np.asarray(m['w'])+m['b']

def specialists(d):
    # Borrow background information with small weights when local support is scarce.
    d=d[d.weather]
    models={}
    for e in EXPERTS:
        inside=d.regime==e
        n=int(inside.sum());pos=int(d.outcome[inside].sum())
        wt=np.where(inside,1.,min(.08,90/max(len(d)-n,1)))
        model=fit_linear(d,d.outcome,wt) if n>0 else None
        models[e]=dict(n=n,positive=pos,cycles=int(d.cycleUTC[inside].nunique()),model=model)
    return models

def route(d,models):
    p=d['mean'].to_numpy().copy()
    for e,m in models.items():
        mask=d.regime==e
        if mask.any() and m['model']:
            p[mask]=expit(linear(d[mask],m['model']))
    return np.clip(p,.001,.999)

def groups(d):
    h=d.leadHours.astype(str)
    return [pd.Series('all',index=d.index), 'H'+h,'R'+d.regime,
            d.region+'|'+h,d.region+'|'+h+'|'+d.regime]

def performance(d):
    loss=d[METHODS].sub(d.outcome,axis=0).pow(2)
    out={}
    for key in groups(d):
        for name,x in loss.groupby(key):
            out[name]=[len(x),*x.sum().tolist()]
    return out

def weights(d,perf):
    # Hierarchical shrinkage of mean squared error. Reused slices are smoothing
    # targets, never treated as independent evidence in a likelihood calculation.
    risk=np.full((len(d),len(METHODS)),.15)
    for key,k in zip(groups(d),[10,200,150,100,60]):
        s=np.array([perf.get(v,[0,0,0,0,0]) for v in key])
        risk=(s[:,1:]+k*risk)/(s[:,:1]+k)
    w=softmax(-45*risk,axis=1)
    w[~d.weather.to_numpy()]=[1,0,0,0]
    return w

def learn_evidence(d):
    # Estimate likelihood ratios conditioned on lead and broad risk band.
    estimates={}
    for h in LEADS:
        a=d[(d.leadHours==h)&(d.signal!='missing')]
        for band in range(3):
            b=a[np.digitize(a.prior,[.1,.25])==band]
            for s in ['low','raised','high']:
                def ratio(frame,strength,base):
                    n=frame.groupby('outcome').size()
                    count=frame[frame.signal==s].groupby('outcome').size()
                    return [(count.get(y,0)+strength*base[y])/(n.get(y,0)+strength) for y in [0,1]]
                ref=ratio(a,6,[1/3]*2)
                neg,pos=ratio(b,45,ref)
                estimates[f'{h}|{band}|{s}']=float(np.clip(np.log(pos/neg),-1.5,1.5))
    return estimates

def update(previous,old_prior,new_prior,old_log_lr,new_log_lr):
    # Subtract superseded weather and observation evidence before replacing it.
    safe=lambda p:logit(np.clip(p,1e-8,1-1e-8))
    return expit(safe(previous)+safe(new_prior)-safe(old_prior)+new_log_lr-old_log_lr)

def evidence(d,model):
    bands=np.digitize(d.prior,[.1,.25])
    return np.array([model['evidence'].get(f'{h}|{b}|{s}',0.) for h,b,s in zip(d.leadHours,bands,d.signal)])

def train(d):
    d=d[d.outcome.notna()].copy().reset_index(drop=True)
    assert d.cycleUTC.max()<'2025010100'
    # Leave entire calendar blocks out. All cycles of Francine and Helene
    # are held together, as are the adjacent November storm cycles.
    month=d.cycleUTC.str[:6]
    for block in sorted(month.unique()):
        fold=month==block
        d.loc[fold,'specialist']=route(d[fold],specialists(d[~fold]))
    perf=performance(d)
    d['prior']=(weights(d,perf)*d[METHODS].to_numpy()).sum(axis=1)
    events=d[(d.outcome==1)&d.weather]
    severity=fit_linear(events,np.log(events.peak),regression=True)
    survival={}
    for end in TARGETS:
        rows=events[events.recovery.notna()|(events.follow>=end)]
        y=(rows.recovery<=end).astype(int)
        survival[str(end)]=dict(n=len(rows),success=int(y.sum()),model=fit_linear(rows,y))
    return dict(models=specialists(d),performance=perf,evidence=learn_evidence(d),severity=severity,
                recovery=survival,n=len(d),events=len(events),last=d.cycleUTC.max())

def predict(d,model):
    d=d.copy()
    d['specialist']=route(d,model['models'])
    w=weights(d,model['performance'])
    for i,k in enumerate(METHODS):d['w_'+k]=w[:,i]
    d['prior']=(w*d[METHODS].to_numpy()).sum(axis=1)
    d['logLR']=evidence(d,model)
    d['adaptive']=update(d.prior,d.prior,d.prior,0,d.logLR)
    d['severity']=np.round(np.exp(linear(d,model['severity'])).clip(250,1e7))
    last=np.zeros(len(d))
    for end in TARGETS:
        m=model['recovery'][str(end)]
        p=expit(linear(d,m['model'])) if m['model'] else np.full(len(d),(m['success']+1)/(m['n']+2))
        last=np.maximum(last,p)
        d['by'+str(end)]=last
    d.loc[~d.weather,['severity']+['by'+str(t) for t in TARGETS]]=np.nan
    return d
