"""Sensitivity experiments for Foresight. Never replace the frozen 8.6.1 score."""
import datetime as dt,json,gzip,time
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
from scipy.special import expit,logit
from model861 import ROOT,UTC,KEYS,LEADS,FIPS,NEAR,read,save,matrix,epoch
import gefs862 as gefs
import hrrr861 as hrrr
OUT=ROOT/'foresight'
BASE=read(ROOT/'muse/weights861.json')
assert BASE['keys']==KEYS
PRIOR=np.array(BASE['prior'])
STATES=np.array([x[1] for x in FIPS.values()])
REGIONS=np.array([s if s!='TX' else ('West TX' if x< -100 else 'Central TX' if x< -96 else 'East TX') for _,s,x,y in FIPS.values()])
REPLAYS=['2024091000','2024092600','2024122600']
NEW=gefs.NEW
def ordered(d):return [d[k] for k in KEYS]
def wind(work,c,h):return np.array(ordered(read(work/'hrrr'/f'{c}-{h}.json')['gust']))
def field(work,c,h,m,k):
    a=read(gefs.name(work/'gefs',c,h,m,k))
    if a['source']!=gefs.remote(c,h,m):raise ValueError('Mismatched source')
    return np.array(a['values'],float)
def vectors(work,c):
    early=wind(work,c,6)-wind(work,c,1)
    for h in LEADS:
        g=wind(work,c,h)
        x=matrix(dict(zip(KEYS,g)),h,PRIOR)
        yield h,x,np.column_stack([g,x[:,2],early,PRIOR])
def water(work,c,h):
    return np.column_stack([field(work,c,h,1,k) for k in ('soil','rain')])
def interaction(x,w):
    g=x[:,0]/10.;s=w[:,0];rain=np.log1p(w[:,1])
    return np.column_stack([x,g*g,s,rain,g*s,g*rain,s*rain])
def tree_score(x):
    z=np.full(len(x),BASE['bias'])
    for tree in BASE['trees']:
        f,t,l,r,w=np.asarray(tree).T
        f,l,r=f.astype(int),l.astype(int),r.astype(int)
        k=np.zeros(len(x),int);ii=np.arange(len(x))
        for _ in range(len(tree)):
            active=l[k]!=0
            if not np.any(active):break
            i=ii[active];j=k[i]
            k[i]=np.where(x[i,f[j]]<=t[j],l[j],r[j])
        z+=w[k]
    a,b=BASE['cal']
    return expit(a+b*np.clip(z,-np.log(99999),np.log(99999)))
def simulate(x,ensemble):
    if not np.isfinite(ensemble).all():raise ValueError('Missing gust')
    g=np.maximum(0,x[:,0]+ensemble-ensemble.mean(axis=0))
    batch=np.tile(x,(len(g),1));batch[:,0]=g.ravel()
    batch[:,1]=np.maximum(0,batch[:,0]-12)
    batch[:,2]=(g@NEAR.T).ravel()
    ps=tree_score(batch).reshape(g.shape)
    lo,mid,hi=np.quantile(ps,[.1,.5,.9],axis=0)
    return dict(member=ps.T,mean=ps.mean(axis=0),low=lo,median=mid,high=hi,maximum=ps.max(axis=0),
        agree=(np.abs(ps-mid)<=.05).mean(axis=0),gustRange=np.ptp(g,axis=0))
def analog(a,ref):
    x,y,t=[np.asarray(ref[k]) for k in ('x','y','t')]
    u=(a-np.array(ref['mu']))/np.array(ref['sd'])
    dist,j=cKDTree(x).query(u,k=min(len(x),160))
    q=np.zeros(len(u));cnt=np.zeros(len(u),int)
    for i in range(len(u)):
        indices=[];dates={}
        for jj in j[i]:
            if dates.get(t[jj],0)>=3:continue
            dates[t[jj]]=dates.get(t[jj],0)+1;indices.append(jj)
            if len(indices)==25:break
        cnt[i]=len(indices)
        q[i]=np.mean(y[indices]) if indices else np.nan
    return q,dist[:,0]/ref['p95'],cnt
def compute(work,c,bundle):
    offset=np.array([bundle['region'][r] for r in REGIONS])
    result={};prev=None;last=0
    for h,x,a in vectors(work,c):
        e=np.stack([field(work,c,h,m,'gust') for m in gefs.MEMBERS])
        r=simulate(x,e)
        r['analog'],r['novelty'],r['neighbors']=analog(a,bundle['analogs'][str(h)])
        r['original']=tree_score(x)
        r['regional']=expit(logit(r['original'])+offset)
        water0=water(work,c,h)
        r['soil'],r['rain']=water0.T
        for key in ['main','cross']:
            model=bundle[key]
            values=interaction(x,water0)[:,:len(model['w'])]
            r[key]=expit(values@np.array(model['w'])+model['bias'])
        width=r['high']-r['low'];r['width']=width
        r['growth']=np.full(len(KEYS),np.nan) if prev is None else np.log((width+.01)/(prev+.01))/(h-last)
        prev=width;last=h
        result[h]=r
    return result
def tidy(v):
    if not np.isfinite(v):return None
    return round(float(v),6)
def output(c,result,issued,kind):
    cols='mean low median high maximum agree width growth analog novelty neighbors regional main cross soil rain gustRange original'.split()
    frames={}
    for h,r in result.items():
        frames[h]=[[tidy(r[k][i]) for k in cols]+[[tidy(v) for v in r['member'][i]]] for i in range(len(KEYS))]
    return dict(run=epoch(c),issue=issued,created=int(time.time()),kind=kind,members=gefs.MEMBERS,cols=cols+['members'],frames=frames)
def saveframe(path,d):
    tmp=path.with_suffix('.part')
    tmp.write_bytes(gzip.compress(json.dumps(d,separators=(',',':'),allow_nan=False).encode(),compresslevel=6));tmp.replace(path)
def bundle_load():return json.loads(gzip.decompress((ROOT/'muse/support862.bin').read_bytes()))
def prepare(home,c):
    folder=home/'gefs'
    with hrrr.cf.ThreadPoolExecutor(2) as pool:
        gust=pool.submit(gefs.collect,folder,[c],6)
        wet=pool.submit(gefs.collect,folder,[c],2,(1,),('soil','rain'))
        early=hrrr.one((home/'hrrr',c,1,FIPS))
        if not (early and gust.result() and wet.result()):raise ValueError('Incomplete ensemble')
    return compute(home,c,bundle_load())
def init(db):
    db.execute('CREATE TABLE IF NOT EXISTS ensemble862(run INTEGER PRIMARY KEY,issued INTEGER,payload BLOB)')
    db.execute('CREATE TABLE IF NOT EXISTS shadow862(run INTEGER,county TEXT,h INTEGER,p REAL,PRIMARY KEY(run,county,h))')
def record(db,payload):
    init(db)
    if payload['kind']!='shadow' or not db.execute('SELECT 1 FROM issues WHERE run=? AND at=?',(payload['run'],payload['issue'])).fetchone():
        raise ValueError('Expected a matching shadow issue')
    for h in LEADS:
        vals=payload['frames'][h]
        if len(vals)!=len(KEYS):raise ValueError('Incomplete county sample')
        db.executemany('INSERT OR IGNORE INTO shadow862 VALUES(?,?,?,?)',[(payload['run'],k,h,row[0]) for k,row in zip(KEYS,vals)])
    db.execute('INSERT OR IGNORE INTO ensemble862 VALUES(?,?,?)',(payload['run'],payload['issue'],gzip.compress(json.dumps(payload,separators=(',',':')).encode())))
def publish(db,run):
    init(db)
    r=db.execute('SELECT payload FROM ensemble862 WHERE run=?',(run,)).fetchone()
    if r:saveframe(OUT/'chaos-latest.bin',json.loads(gzip.decompress(r[0])))
    elif (OUT/'chaos-latest.bin').exists():
        old=json.loads(gzip.decompress((OUT/'chaos-latest.bin').read_bytes()))
        if old['run']!=run:saveframe(OUT/'chaos-latest.bin',dict(run=run,kind='unavailable',frames={}))
    rows=db.execute("""SELECT p.county,p.h,p.p,s.p,o.y FROM shadow862 s
       JOIN predictions p USING(run,county,h) JOIN outcomes o USING(run,county,h) WHERE o.y>=0""").fetchall()
    report={}
    for label,subset in [('All',rows),('TX',[r for r in rows if r[0].startswith('48')]),('48',[r for r in rows if r[1]==48])]:
        if not subset:continue
        p,q,y=np.array([r[2:] for r in subset]).T
        report[label]=dict(n=len(y),original=tidy(np.mean((y-p)**2)),mean=tidy(np.mean((y-q)**2)))
    return report
