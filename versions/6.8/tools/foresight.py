"""Omniscope 6.8. Run after history collection, inside the same build lock."""
import argparse, json, gzip, datetime as dt, re, math, time, sqlite3
from bisect import bisect_left
from collections import defaultdict,Counter
from pathlib import Path
from record import encode,write_atomic,digest,stamp,day,root
from regional import regional
import learning, counties, sys
D=86400
H=(1,6,24,72)
ROAD=re.compile(r'\b(?:roads?|roadways?|highways?|lanes?|interstate|freeway|parkway|route|rt|streets?|bridges?|traffic|hwy|rd|i-\d+)\b',re.I)
IMPACT=re.compile(r'\b(?:clos(?:e[ds]?|ure[s]?|ing)|block\w*|impassable|inundated|flooded|washed out|washout|shut down|shutdown|accidents?|crash\w*|pileup|stranded|water (?:over|across)|(?:tree|trees|wires?|lines?) (?:down |fell )?(?:across|on|in))\b',re.I)
def road(s):
    return bool(ROAD.search(s) and IMPACT.search(s) and not re.search(r'\b(?:no|without) (?:reported )?(?:road )?(?:clos|flood|impact|block|accident|damage)',s,re.I))
def series(rows,states):
    out={s:defaultdict(list) for s in states}
    seen=set()
    for e in rows:
        p=e['props'];s=p.get('state');product=p.get('product_id','')
        if s not in out:continue
        try:t=int(dt.datetime.strptime(product[:12],'%Y%m%d%H%M').replace(tzinfo=dt.timezone.utc).timestamp())
        except (ValueError,TypeError):continue
        k=p['typetext']
        flags=['all']
        if k in ('FLOOD','FLASH FLOOD','COASTAL FLOOD'):flags.append('flood')
        if road(p.get('remark') or ''):flags.append('road')
        if k=='RAIN' and (p.get('magf') or 0)>=0.5:flags.append('rain')
        if k in ('SNOW','BLIZZARD','FREEZING RAIN','SNOW SQUALL','SLEET','SNOW/ICE DAMAGE','FOG'):flags.append('ice')
        if 'WND' in k or 'WIND' in k or 'TORNADO' in k:flags.append('wind')
        for f in flags:
            key=(s,product,f)
            if key in seen:continue
            seen.add(key);out[s][f].append(t)
    for data in out.values():
        for v in data.values():v.sort()
    return out
def count(a,t,end):
    return bisect_left(a,end)-bisect_left(a,t)
def features(data,t,k):
    def n(f,h):return count(data[f],t-h*3600,t)
    rain=n('rain',6);ice=n('ice',6);wind=n('wind',6);recent=n(k,6)
    x=n('all',2);y=n('all',4)-x;z=n('all',6)-x-y
    surge=x>=3 and x>2*y
    accel=x-y>y-z and x>y and x>=3
    pressure=rain+(ice+wind if k=='road' else 0)
    level=(2 if recent else 0)+(1 if pressure else 0)
    if pressure>=4 or ((surge or accel) and pressure):level+=1
    return level,dict(rain=rain,ice=ice,wind=wind,recent=recent,counts=[z,y,x],surge=surge,accel=accel)
def bins(t):return t%D//21600
def train(A,k,cut,covered):
    # Only complete, previously queried dates. All horizons use the same origins.
    local=defaultdict(Counter);pool=defaultdict(Counter);allrows=Counter()
    for t in range(cut-31*D,cut-3*D,3600):
        if not all(i in covered for i in range((t-21600)//D,(t+3*D-1)//D+1)):continue
        for s,x in A.items():
            lvl=features(x,t,k)[0]
            labels=['n']+[h for h in H if count(x[k],t,t+h*3600)]
            for store in (local[s,bins(t)],pool[lvl],allrows):store.update(labels)
    return local,pool,allrows
def predict(data,k,t,s,fit):
    loc,pool,total=fit
    level,info=features(data,t,k)
    group=pool[level];region=loc[s,bins(t)]
    if region['n']<30: return None
    result=[]
    for h in H:
        prior=(total[h]+1)/(total['n']+2)
        base=(region[h]+24*prior)/(region['n']+24)
        analog=(group[h]+60*prior)/(group['n']+60)
        prob=(.25*base+.75*analog) if level else (.7*base+.3*analog)
        result.append([round(prob,6),round(base,6),group[h],region[h]])
    return dict(values=result,n=region['n'],matches=group['n'],level=level,**info)
def summary(rows):
    n=hits=0;loss=ref=0.;bins_=defaultdict(lambda:[0,0.,0])
    for p,b,y in rows:
        n+=1;hits+=y;loss+=(p-y)**2;ref+=(b-y)**2
        a=bins_[min(9,int(p*10))];a[0]+=1;a[1]+=p;a[2]+=y
    return dict(n=n,hits=hits,brier=loss/n if n else None,baseline=ref/n if n else None,
        skill=1-loss/ref if ref else None,bins=[[k,n,p/n,y/n] for k,(n,p,y) in sorted(bins_.items())])
def covered_window(a,b,covered):
    return all(i in covered for i in range(a//D,(b-1)//D+1))
def replay(A,k,cut,covered):
    rows=[]
    for date in range(cut-12*D,cut,D):
        fit=train(A,k,date,covered)
        for t in range(date,date+D,3600):
            if not covered_window(t-21600,t+3600,covered):continue
            for s,x in A.items():
                r=predict(x,k,t,s,fit)
                if not r:continue
                for h,(p,b,*_) in zip(H,r['values']):
                    end=t+h*3600
                    if end<=cut and covered_window(t,end,covered):
                        rows.append([t,s,h,p,b,int(count(x[k],t,end)>0)])
    return rows
def load(site,idx,cut):
    for d in idx['days']:
        if stamp(d['day']+'T00:00Z')<cut-48*D:continue
        for f,k in zip(d['parts'],d['partKinds']):
            if k not in ('storm_report','weather_alert','river_height'):continue
            a=(site/'history'/f).read_bytes()
            if digest(a)+'.gz'!=f:raise ValueError('history integrity failure')
            yield from json.loads(gzip.decompress(a))
def evidence(rows,t,states):
    items={s:[] for s in states};seen=set()
    for e in rows:
        if e['category']!='storm_report':continue
        p=e['props'];s=p.get('state');product=p.get('product_id','')
        if s not in items or (s,product) in seen:continue
        try:issued=int(dt.datetime.strptime(product[:12],'%Y%m%d%H%M').replace(tzinfo=dt.timezone.utc).timestamp())
        except (TypeError,ValueError):continue
        if t-21600<=issued<t:
            items[s].append([issued,product,e['url']]);seen.add((s,product))
    return {s:sorted(arr,reverse=True) for s,arr in items.items()}

def contextual(site,inputs,rows,t,states):
    signals={s:[] for s in states}
    def add(s,src,text,when,url):
        if s in signals and when<=t:signals[s].append([src,text,when,url])
    gauges=defaultdict(list)
    for r in rows:
        p=r['props']
        if r['category']=='weather_alert' and r['ts']<=t<stamp(p['expires']):
            for s in {c[:2] for c in (p.get('geocode') or {}).get('UGC',[])}:
                add(s,'NWS',p['event'],r['ts'],r['url'])
        if r['category']=='river_height' and t-4*3600<=r['ts']<=t and p.get('unit_of_measure')=='ft':
            gauges[p['monitoring_location_id']].append(r)
    for station,series_ in gauges.items():
        a,b=sorted(series_,key=lambda x:x['ts'])[::max(1,len(series_)-1)] if len(series_)>1 else (None,None)
        if a and b['ts']-a['ts']>=1800:
            try:delta=float(b['props']['value'])-float(a['props']['value'])
            except (TypeError,ValueError):continue
            if abs(delta)>=.5:add('TN','USGS',f'{station} {delta:+.2f} ft over {(b["ts"]-a["ts"])/3600:.1f} h',b['ts'],b['url'])
    def read(name):
        path=inputs/(name+'.json')
        return json.loads(path.read_bytes()) if path.exists() else {}
    lookup={x['props']['site']:x['props']['state'] for x in read('gauges').get('events',[])}
    fc=read('coverage-crests')
    if t-86400<=fc.get('generated',0)<=t:
        for r in fc['rows']:
            p=r['props']
            if t-D<=r['ts']<=t and p['max_status'] in ('minor','moderate','major'):
                add(lookup.get(p.get('usgs_site_code')),'NOAA RFC',r['title']+' · '+str(p.get('forecast_trend','')),r['ts'],r['url'])
    return signals
def result(db,A,t,covered,cut):
    pending=db.execute("SELECT issued,state,kind,h FROM calls WHERE y IS NULL AND issued+h*3600<=?",(min(cut,t-2*D),)).fetchall()
    updated=set()
    for start,s,k,h in pending:
        end=start+h*3600
        if start<cut-46*D or not covered_window(start,end,covered):continue
        updated.add(start//D)
        hits=count(A[s][k],start,end)
        db.execute('UPDATE calls SET y=?, settled=? WHERE issued=? and state=? and kind=? and h=? and y IS NULL',(int(hits>0),t,start,s,k,h))
    return updated
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--site',type=Path,default=root/'site')
    ap.add_argument('--state',type=Path,default=root/'state/foresight.sqlite3')
    ap.add_argument('--data',type=Path)
    ap.add_argument('--signals',type=Path)
    ap.add_argument('--snapshot',action='store_true',help='reconstruct archived preview only, never issue live calls')
    args=ap.parse_args();site=args.site;inputs=args.data or site/'data'
    idx=json.loads((site/'history/index.json').read_bytes())
    out=site/'foresight';out.mkdir(exist_ok=True)
    source=idx['health']['lsr']
    t=idx['created'] if args.snapshot else int(time.time())
    cut=t//D*D
    if not args.snapshot and (source['status']!='ok' or not 0<=t-source['at']<=1800):
        raise SystemExit('Stale storm history. Retaining previous issue.')
    if not args.snapshot:args.state.parent.mkdir(parents=True,exist_ok=True)
    db=sqlite3.connect(':memory:' if args.snapshot else args.state)
    db.executescript('''CREATE TABLE IF NOT EXISTS calls(issued INTEGER,state TEXT,kind TEXT,h INTEGER,p REAL,b REAL,y INTEGER,settled INTEGER,PRIMARY KEY(issued,state,kind,h));
    CREATE TABLE IF NOT EXISTS issues(quarter INTEGER PRIMARY KEY, issued INTEGER UNIQUE, data BLOB);
    CREATE TABLE IF NOT EXISTS cycles(issued INTEGER PRIMARY KEY,data BLOB);''')
    if not args.snapshot and db.execute('select 1 from issues where quarter=?',(t//900,)).fetchone():
        print('Already issued this quarter hour');return
    states={s[1]:s[0] for s in json.load(gzip.open(site/'assets/states.bin')) if s[1] not in ('AS','GU','MP','VI')}
    covered={stamp(d['day']+'T00:00Z')//D for d in idx['days'] if 'storm_report' in d['coverage']}
    rows=list(load(site,idx,cut))
    A=series([e for e in rows if e['category']=='storm_report'],states)
    view=dict(version='6.5.0',learning={},t=t,source=source['at'],archived=args.snapshot,states=states,
              products=evidence(rows,t,states),context=contextual(site,inputs,rows,t,states),forecasts={},scores={},trend={},audit={},ledger=[])
    if not covered_window(cut-7*D,cut,covered):raise SystemExit('Insufficient recent coverage')
    learning.setup(db)
    view['world']=regional(inputs,t,db,args.signals)
    if not args.snapshot:updated=result(db,A,t,covered,cut)
    for k in ('flood','road'):
        fit=train(A,k,cut,covered)
        current=view['forecasts'][k]={s:predict(x,k,t,s,fit) for s,x in A.items()}
        if not all(current.values()):raise SystemExit('Baseline unavailable')
        view['learning'][k]=learning.apply(db,t,k,current,view['context'],args.snapshot)
        if not args.snapshot:
            for s,r in current.items():
                for h,(p,b,*_) in zip(H,r['values']):
                    db.execute('INSERT INTO calls VALUES (?,?,?,?,?,?,NULL,NULL)',(t,s,k,h,p,b))
        path=out/(k+'-replay.gz')
        key=str(cut)+'-'+view['version']
        if path.exists() and (prev:=json.loads(gzip.decompress(path.read_bytes())))['key']==key:
            archive=prev['rows']
        else:
            archive=replay(A,k,cut,covered)
            write_atomic(path,gzip.compress(encode(dict(key=key,rows=archive)),mtime=0))
        view['scores'][k]=[summary(r[3:] for r in archive if r[2]==h) for h in H]
        if args.snapshot:
            train_prior=train(A,k,cut-D,covered) if t-16*900<cut else fit
            for a in range(t-16*900,t,900):
                for s,x in A.items():
                    r=predict(x,k,a,s,train_prior if a<cut else fit)
                    view['trend'].setdefault(s+k,[]).append([a]+[v[0] for v in r['values']])
    if not args.snapshot:
        db.execute('insert into issues values(?,?,?)',(t//900,t,gzip.compress(encode({key:view[key] for key in ('forecasts','learning','context','products','world','source','version')}))))
        for a,s,k,h,p in db.execute('select issued,state,kind,h,p from calls where issued>=? and issued<? order by issued,h',(t-D,t)):
            arr=view['trend'].setdefault(s+k,[])
            if not arr or arr[-1][0]!=a:arr.append([a])
            arr[-1].append(p)
    for k in ('flood','road'):
        view['audit'][k]=[summary(db.execute('select p,b,y from calls where kind=? and h=? and y is not null',(k,h))) for h in H]
    view['pending']=db.execute('select count(*) from calls where y is null').fetchone()[0]
    for d, in db.execute('select distinct issued/86400 from calls order by 1 desc'):
        name='issued-'+day(d*D)+'.gz'
        dest=out/name
        if not dest.exists() or d*D>=cut-7*D or d in updated:
            batch=db.execute('select issued,state,kind,h,p,b,y,settled from calls where issued>=? and issued<? order by issued desc,state,kind,h',(d*D,(d+1)*D)).fetchall()
            write_atomic(dest,gzip.compress(encode(batch),mtime=0))
        view['ledger'].append(name)
    view['countyFile']=counties.build(sys.modules[__name__],site,rows,t,states,covered,db,args.snapshot)
    db.commit();db.close()
    write_atomic(out/'index.json',encode(view))
    print('Foresight',day(t),len(states)*8,'estimates',len(view['world']['cells']),'regions',view['pending'],'pending')
if __name__=='__main__':main()
