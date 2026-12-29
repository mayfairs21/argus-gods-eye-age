"""Sequential evaluation of weather-report models. All training uses settled calls."""
import math, json, re
from collections import defaultdict
from itertools import combinations
from statistics import mean
from record import encode
D=86400
H=(1,6,24,72)
MODELS=('Reference','Recalibrated','Weighted')
def setup(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS learned(issued INTEGER,kind TEXT,h INTEGER,state TEXT,
     x BLOB,raw REAL,cal REAL,weighted REAL,eligible INTEGER,leader TEXT,
     PRIMARY KEY(kind,h,issued,state));
    CREATE TABLE IF NOT EXISTS fits(day INTEGER,kind TEXT,payload BLOB,PRIMARY KEY(day,kind));
    CREATE TABLE IF NOT EXISTS changes(ts INTEGER,kind TEXT,prior TEXT,leader TEXT,reason TEXT,PRIMARY KEY(ts,kind));
    CREATE INDEX IF NOT EXISTS calls_due ON calls(issued) WHERE y IS NULL;
    """)
def vector(r,state,context,kind):
    feats={'offset':1,'region '+state:1}
    for key in ('rain','ice','wind','recent','accel','surge'):
        if r.get(key):feats[key]=min(2,math.log2(1+r[key]))
    for source,title,*_ in context:
        if source=='NWS' and re.search('flood|rain'+('|wind|ice|winter|storm|snow|fog' if kind=='road' else ''),title,re.I):feats['NWS advisory']=1
        if source=='USGS':feats['gauge rise' if '+' in title else 'gauge fall']=1
        if source=='NOAA RFC':feats['river outlook']=1
    for a,b in combinations(sorted(k for k in feats if k!='offset' and not k.startswith('region ')),2):
        feats[a+' × '+b]=1
    return feats
def sigmoid(x):return 1/(1+math.exp(-max(-16,min(16,x))))
def logit(p):return math.log(max(.0001,p)/max(.0001,1-p))
def band(p):return min(9,int(10*p))
def train(rows):
    # Logistic residuals relative to the reference forecast, with L2 shrinkage.
    n=len(rows);hits=sum(r['y'] for r in rows)
    model=dict(n=n,hits=hits,ready=False,weights={},cal={},support={})
    if n<300 or min(hits,n-hits)<20 or len({r['t']//D for r in rows})<7:return model
    bands=defaultdict(lambda:[0,0,0])
    dataset=[];weights=defaultdict(float);support=defaultdict(int)
    for r in rows:
        p=r['p'][0];x=r['x'];a=bands[band(p)]
        a[0]+=1;a[1]+=r['y'];a[2]+=p
        dataset.append((logit(p),x,r['y']))
        for k in x:support[k]+=1
    for i,(count,ys,ps) in bands.items():
        # Estimate a shrunken log-odds adjustment within each forecast band.
        model['cal'][str(i)]=max(-1.5,min(1.5,logit((ys+60*ps/count)/(count+60))-logit(ps/count)))
    # Coordinate descent. Update the cached logit after each coordinate.
    # Logistic curvature is at most 1/4, including when many inputs coincide.
    columns=defaultdict(list)
    logits=[];labels=[]
    for i,(z,x,y) in enumerate(dataset):
        logits.append(z);labels.append(y)
        for k,v in x.items():columns[k].append((i,v))
    for k in list(columns):
        if ' × ' in k and support[k]<30:del columns[k]
    bounds={k:.25*sum(x*x for _,x in col) for k,col in columns.items()}
    for _ in range(14):
        for k,col in columns.items():
            penalty=30 if ' × ' in k else 16 if k.startswith('region ') else 6
            gradient=sum((labels[i]-sigmoid(logits[i]))*v for i,v in col)-penalty*weights[k]
            new=max(-1.5,min(1.5,weights[k]+gradient/(bounds[k]+penalty)))
            change=new-weights[k]
            for i,v in col:logits[i]+=v*change
            weights[k]=new
    model.update(ready=True,support=dict(support),weights={k:round(v,6) for k,v in weights.items() if v})
    return model
def candidates(model,p,x):
    if not model['ready']:return [p,p,p]
    c=model['cal'].get(str(band(p)),0)
    w=sum(model['weights'].get(k,0)*v for k,v in x.items())
    return [p,round(sigmoid(logit(p)+c),6),round(sigmoid(logit(p)+max(-2,min(2,w))),6)]
def evaluate(rows,leader):
    eligible=[r for r in rows if r['eligible']]
    hits=sum(r['y'] for r in eligible)
    times={r['t'] for r in eligible}
    # Compare same pre-outcome forecasts on identical windows.
    scores=[mean((r['p'][j]-r['y'])**2 for r in eligible) for j in range(3)] if eligible else [None]*3
    blocks=defaultdict(list)
    for r in eligible:blocks[r['t']//(7*D)].append(r)
    wins=[sum(sum((r['p'][j]-r['y'])**2-(r['p'][leader]-r['y'])**2 for r in b)<-1e-9 for b in blocks.values()) for j in range(3)]
    recent=sorted({r['t'] for r in rows},reverse=True)
    drift=False;before=after=None
    if len(recent)>=12:
        # Compare the same rolling policy on the latest four origins and up to 24 earlier origins.
        a,b=set(recent[:4]),set(recent[4:28])
        def loss(part):return mean((r['p'][leader]-r['y'])**2 for r in rows if r['t'] in part)
        before,after=loss(b),loss(a)
        drift=after>1.5*before+.005
    return dict(n=len(eligible),hits=hits,origins=len(times),weeks=len(blocks),wins=wins,scores=scores,
                ready=len(times)>=8 and min(hits,len(eligible)-hits)>=20 and len(blocks)>=3,
                drift=drift,priorError=before,recentError=after)
def select(stats,leader,locked):
    if locked:return leader,'14-day hold after model change'
    if not all(r['ready'] for r in stats):return leader,'Collecting non-overlapping forecast windows'
    avg=[mean(r['scores'][j] for r in stats) for j in range(3)]
    for j in sorted(range(3),key=avg.__getitem__):
        if j==leader or avg[j]>=.98*avg[leader]:continue
        if any(r['scores'][j]>r['scores'][leader]*1.02+1e-6 for r in stats):continue
        if sum(r['wins'][j]>r['weeks']/2 for r in stats)<3:continue
        return j,'Lower forward error across horizons and repeated weekly wins'
    return leader,'No challenger passed all comparison checks'
def fetch(db,t,k,h):
    for a,s,x,p,c,w,eligible,y in db.execute('''SELECT l.issued,l.state,l.x,l.raw,l.cal,l.weighted,l.eligible,c.y
      FROM learned l JOIN calls c USING(issued,state,kind,h)
      WHERE l.kind=? AND l.h=? AND l.issued>=? AND c.y IS NOT NULL AND c.settled<=? ORDER BY l.issued,l.state''',(k,h,t-120*D,t)):
        yield dict(t=a,state=s,x=json.loads(x),p=[p,c,w],eligible=eligible,y=y)
def daily(db,t,k):
    day=t//D
    cached=db.execute('select payload from fits where day=? and kind=?',(day,k)).fetchone()
    if cached:return json.loads(cached[0])
    last=db.execute('select ts,leader from changes where kind=? order by ts desc limit 1',(k,)).fetchone()
    leader=MODELS.index(last[1]) if last else 0
    stats=[];models=[]
    for h in H:
        rows=list(fetch(db,t,k,h))
        models.append(train(rows))
        stats.append(evaluate(rows,leader))
    best,reason=select(stats,leader,last and last[0]>t-14*D)
    if best!=leader:
        db.execute('insert into changes values(?,?,?,?,?)',(t,k,MODELS[leader],MODELS[best],reason))
    payload=dict(fitted=t,leader=MODELS[best],evaluated=MODELS[leader],reason=reason,stats=stats,models=models)
    db.execute('insert into fits values(?,?,?)',(day,k,encode(payload)))
    return payload
def apply(db,t,k,current,context,preview):
    job=daily(db,t,k)
    leader=MODELS.index(job['leader'])
    due=[]
    for h in H:
        last=db.execute('select max(issued) from learned where kind=? and h=?',(k,h)).fetchone()[0]
        due.append(not preview and (last is None or t-last>=3600*h))
    for s,r in current.items():
        x=vector(r,s,context[s],k)
        r['candidates']=[];prev=[0]*3;qualified=True
        for i,(h,row,model) in enumerate(zip(H,r['values'],job['models'])):
            # Keep cumulative probability ordered independently for every policy.
            preds=[max(a,b) for a,b in zip(candidates(model,row[0],x),prev)]
            qualified=qualified and model['ready']
            row[0]=preds[leader];prev=preds;r['candidates'].append(preds)
            if due[i]:
                db.execute('insert into learned values(?,?,?,?,?,?,?,?,?,?)',(t,k,h,s,encode(x),*preds,int(qualified),job['leader']))
    job['changes']=db.execute('select ts,prior,leader,reason from changes where kind=? order by ts desc limit 20',(k,)).fetchall()
    return job
