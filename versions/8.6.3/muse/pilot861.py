"""Muse companion. Private timestamped evidence, immutable issues, delayed matching and public snapshot."""
import os,sqlite3,time,datetime as dt,gzip,json,sys,math,urllib.request,collections
from pathlib import Path
from model861 import FIPS,KEYS,ROOT,LEADS,NEAR,LIMIT,score,forecast,read,save,epoch,UTC
from hrrr861 import collect,context
import numpy as np
from shapely.geometry import shape,Point
from shapely.strtree import STRtree
PUBLIC=ROOT/'foresight'
ALERTS='https://api.weather.gov/alerts/active?area=TX,LA,TN'
def stamp(x):
    try:return int(dt.datetime.fromisoformat(str(x).replace('Z','+00:00')).timestamp())
    except (TypeError,ValueError,OverflowError):return 0
def connect(home):
    home.mkdir(parents=True,exist_ok=True)
    if home.resolve().is_relative_to(ROOT):raise ValueError('Store the warehouse outside the web root')
    db=sqlite3.connect(home/'foresight.sqlite',timeout=45)
    db.executescript("""
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS snapshots(source TEXT,captured INTEGER,payload BLOB,PRIMARY KEY(source,captured));
    CREATE TABLE IF NOT EXISTS obs(county TEXT,t INTEGER,customers INTEGER,received INTEGER,PRIMARY KEY(county,t));
    CREATE INDEX IF NOT EXISTS ot ON obs(t);
    CREATE TABLE IF NOT EXISTS issues(run INTEGER PRIMARY KEY,at INTEGER,value BLOB);
    CREATE TABLE IF NOT EXISTS predictions(run INTEGER,at INTEGER,county TEXT,h INTEGER,p REAL,baseline REAL,persist INTEGER,PRIMARY KEY(run,county,h));
    CREATE TABLE IF NOT EXISTS outcomes(run INTEGER,county TEXT,h INTEGER,at INTEGER,n INTEGER,y INTEGER,lead REAL,PRIMARY KEY(run,county,h));
    """)
    return db
def packed(v):return gzip.compress(json.dumps(v,separators=(',',':'),allow_nan=False).encode(),compresslevel=3)
def record(db,source,at,v):
    db.execute('INSERT OR IGNORE INTO snapshots VALUES(?,?,?)',(source,at,packed(v)))
def ingest(db,at,rows):
    obs=[(f,int(t),int(n),at) for f,vals in rows.items() if f in FIPS for t,n,*_ in vals if n is not None and n>=0 and 0<t<=at]
    db.executemany('INSERT OR IGNORE INTO obs VALUES(?,?,?,?)',obs)
def prior_obs(db,at):
    return {k:v for k,v in db.execute('SELECT county,customers FROM obs WHERE t BETWEEN ? AND ? AND received<=? ORDER BY t',(at-5400,at-3600,at))}
def issue(db,d):
    run,at=d['run'],d['issue']
    if d['mode']!='shadow' or run>at or not all(str(h) in d['frames'] for h in LEADS):raise ValueError('No complete forecast')
    pri=prior_obs(db,at)
    with db:
        if not db.execute('INSERT OR IGNORE INTO issues VALUES(?,?,?)',(run,at,packed(d))).rowcount:return
        for h in LEADS:
            rows=d['frames'][str(h)]
            assert len(rows)==len(KEYS)
            db.executemany('INSERT INTO predictions VALUES(?,?,?,?,?,?,?)',[(run,at,k,h,r[0],r[2],int(pri[k]>=LIMIT) if k in pri else -1) for k,r in zip(KEYS,rows)])
def verify(db,now):
    # One slot per 15 minutes. No forward filling. Allow six hours for lagging reports.
    pending=db.execute('SELECT p.run,p.at,p.county,p.h FROM predictions p LEFT JOIN outcomes o USING(run,county,h) WHERE o.run IS NULL AND p.at+p.h*3600+21600<=?',(now,)).fetchall()
    values=[]
    for run,at,k,h in pending:
        end=at+h*3600;start=end-21600
        points=db.execute('SELECT t,customers FROM obs WHERE county=? AND t>? AND t<=? AND received<=? ORDER BY t',(k,start,end,end+21600)).fetchall()
        slots={(t-start-1)//900 for t,v in points}
        first=next(((t-at)/3600 for t,v in points if v>=LIMIT),None)
        y=int(first is not None) if len(slots)>=18 else -1
        values.append((run,k,h,now,len(slots),y,first))
    db.executemany('INSERT OR IGNORE INTO outcomes VALUES(?,?,?,?,?,?,?)',values)
    db.commit()
    data=db.execute('SELECT o.y,p.p,p.baseline,p.persist,o.lead,p.h FROM predictions p JOIN outcomes o USING(run,county,h) WHERE o.y>=0').fetchall()
    def stats(rows):
        return score(*zip(*[r[:5] for r in rows])) if rows else dict(n=0)
    return dict(total=db.execute('SELECT COUNT(*) FROM predictions').fetchone()[0],unscored=db.execute('SELECT COUNT(*) FROM outcomes WHERE y=-1').fetchone()[0],overall=stats(data),leads={h:stats([r for r in data if r[5]==h]) for h in LEADS})
def gauges(rows,at):
    codes=[];geoms=[]
    for state in ('TX','TN','LA'):
        for f,g in json.load(gzip.open(ROOT/f'atlas/county/{state}.bin')):
            geoms.append(shape(g));codes.append(f)
    tree=STRtree(geoms);out=collections.defaultdict(list)
    for lid,name,x,y,ob,fc in rows:
        if not x or not y or not (-108<x<-80 and 24<y<38):continue
        if not ob or not 0<=(at-stamp(ob[2]))<=21600:ob=None
        if not fc or not at<=stamp(fc[2])<=at+72*3600:fc=None
        if not (ob or fc):continue
        i=tree.query(Point(x,y),predicate='intersects')
        if len(i):out[codes[i[0]]].append([lid,name,ob,fc])
    return out
def warnings(data,at):
    out=collections.defaultdict(list)
    for f in data.get('features',[]):
        p=f.get('properties') or {}
        if p.get('status')!='Actual' or not stamp(p.get('sent'))<=at<stamp(p.get('expires')):continue
        for code in set((p.get('geocode') or {}).get('SAME',[])):
            k=str(code)[-5:]
            if k in FIPS:out[k].append([p['event'],stamp(p['expires']),p.get('id','')])
    return out
def signals(db,at,odin):
    # Short-term trend and departures use the same feed only. No interpolation over gaps.
    by=collections.defaultdict(list)
    for k,t,v in db.execute('SELECT county,t,customers FROM obs WHERE t>=? AND t<=? AND received<=? ORDER BY t',(at-31*86400,at,at)):by[k].append((t,v))
    high={i for i,k in enumerate(KEYS) if k in by and at-by[k][-1][0]<=3600 and by[k][-1][1]>=LIMIT}
    out={}
    for i,k in enumerate(KEYS):
        a=by[k];near=sum(int(NEAR[i,j]>0) for j in high)
        od=odin.get(k,[])
        if not a and not near and not od:continue
        t,v=a[-1] if a else (None,None)
        fresh=t and 0<=at-t<=3600
        hist=[v0 for t0,v0 in a if t0<=at-86400 and min((at-t0)%86400,(t0-at)%86400)<5400]
        norm=round(float(np.median(hist))) if len(hist)>=14 else None
        z=dict(t=t,n=v,near=near,norm=norm,odin=len(od))
        if fresh and norm is not None:z['delta']=v-norm
        if fresh and len(a)>=3:
            (t0,v0),(t1,v1)=a[-3:-1]
            if 300<=min(t-t1,t1-t0) and max(t-t1,t1-t0)<=2100:
                rate=(v-v1)*3600/(t-t1)
                z.update(rate=round(rate,1),accel=round((rate-(v1-v0)*3600/(t1-t0))*7200/(t-t0),1))
        if fresh and v>0 and od:z['agreement']='Two feeds · utility overlap possible'
        out[k]=z
    return out
def capture(db,at,provided=None):
    a=ROOT/'atlas'
    if not db.execute('SELECT 1 FROM obs LIMIT 1').fetchone():
        for p in sorted((a/'archive').glob('*.json'))[-31:]:ingest(db,at,read(p))
    snap=read(a/'now.json')
    ingest(db,at,{k:[v] for k,v in snap.items()})
    if provided:
        river,notices,odin=provided
    else:
        river=[]
        if 0<=at-read(a/'sources.json').get('NWPS',{}).get('epoch',0)<=10800:river=json.load(gzip.open(a/'nwps.bin'))
        try:
            with urllib.request.urlopen(urllib.request.Request(ALERTS,headers={'User-Agent':'Omniscope/8.6.1 outage research'}),timeout=15) as res:notices=json.load(res)
        except Exception:notices={}
        od=read(a/'odin.json')
        odin=od['incidents'] if 0<=at-stamp(od['time'])<=3600 else {}
    odin={k:rows for k,rows in odin.items() if k in FIPS and rows}
    g=gauges(river,at);w=warnings(notices,at)
    for tag,d in [('MassOutage',{k:v for k,v in snap.items() if k in FIPS}),('ODIN',odin),('NWPS',g),('NWS',notices)]:record(db,tag,at,d)
    for label,file in [('Foresight','foresight/index.json'),('Chronos','data/forecast.json')]:
        source=ROOT/file
        if source.exists():
            try:
                payload=read(source)
                last=db.execute('SELECT payload FROM snapshots WHERE source=? ORDER BY captured DESC LIMIT 1',(label,)).fetchone()
                if not last or json.loads(gzip.decompress(last[0]))!=payload:record(db,label,at,payload)
            except (OSError,ValueError):pass
    db.commit()
    return dict(checked=at,signals=signals(db,at,odin),gauges=g,alerts=w,nwsOK='features' in notices,nwpsOK=bool(river))
def cycle(home,provided=None):
    db=connect(home);at=int(time.time())
    # Preserve the first shipped shadow issue even on a newly installed VM.
    if not db.execute('SELECT 1 FROM issues LIMIT 1').fetchone() and (PUBLIC/'pilot-latest.json').exists():
        seed=read(PUBLIC/'pilot-latest.json')
        if seed.get('version')=='861.1' and seed['issue']<=at:issue(db,seed)
    info=capture(db,at,provided)
    # Model trained with issue six hours after the initialization; allow a short collection delay.
    run=at//21600*21600-21600
    if 21600<=at-run<25200 and not db.execute('SELECT 1 FROM issues WHERE run=?',(run,)).fetchone():
        c=dt.datetime.fromtimestamp(run,UTC).strftime('%Y%m%d%H')
        directory=home/'hrrr'
        collect(directory,[c]);context(directory,c)
        extra=None
        if time.time()-run<24300:
            try:
                import chaos862
                from concurrent.futures import ThreadPoolExecutor
                pool=ThreadPoolExecutor(1)
                try:
                    extra=pool.submit(chaos862.prepare,home,c).result(timeout=360)
                finally:
                    pool.shutdown(wait=False,cancel_futures=True)
            except Exception as err:print('GEFS sensitivity unavailable',str(err)[:150])
        wx={}
        if extra is not None and time.time()-run<24600:
            try:
                import live863
                from concurrent.futures import ThreadPoolExecutor
                pool=ThreadPoolExecutor(1)
                try:wx=pool.submit(live863.weather,home,c).result(timeout=90)
                finally:pool.shutdown(wait=False,cancel_futures=True)
            except Exception as err:print('Regime fields unavailable',str(err)[:150])
        now=int(time.time())
        d=forecast(read(ROOT/'muse/weights861.json'),directory,c,now)
        if now-run<25200 and all(str(h) in d['frames'] for h in LEADS):
            issue(db,d)
            if extra is not None:
                try:
                    payload=chaos862.output(c,extra,now,'shadow')
                    with db:chaos862.record(db,payload)
                    try:
                        import live863
                        with db:live863.record(db,json.loads(json.dumps(payload)),wx,info)
                    except Exception as err:print('Adaptive issue unavailable',str(err)[:150])
                except Exception as err:print('Could not store ensemble',str(err)[:150])
    info['monitor']=verify(db,int(time.time()))
    res=db.execute('SELECT value FROM issues ORDER BY run DESC LIMIT 1').fetchone()
    if res:save(PUBLIC/'pilot-latest.json',json.loads(gzip.decompress(res[0])))
    if res:
        try:
            import chaos862
            info['paired862']=chaos862.publish(db,json.loads(gzip.decompress(res[0]))['run'])
        except Exception as err:print('GEFS publication unavailable',str(err)[:150])
        try:
            import live863
            with db:live863.publish(db,home,json.loads(gzip.decompress(res[0]))['run'],int(time.time()))
        except Exception as err:print('Adaptive report unavailable',str(err)[:150])
    save(PUBLIC/'pilot-context.json',info)
    print('Foresight •',info['monitor']['total'],'predictions stored •',info['monitor']['overall']['n'],'scored')
    db.close()
if __name__=='__main__':
    cycle(Path(os.environ.get('OMNI_WAREHOUSE',str(Path.home()/'.omniscope-861'))))
