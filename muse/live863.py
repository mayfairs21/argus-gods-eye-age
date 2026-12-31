"""Muse shadow forecasts, replaceable evidence and recurring verification."""
import time,sqlite3
import weather863
from report863 import *
from chaos862 import saveframe
from pilot861 import prior_obs,packed
def init(db):
    db.execute('CREATE TABLE IF NOT EXISTS issues863(run INTEGER PRIMARY KEY,issued INTEGER,payload BLOB)')
    db.execute('''CREATE TABLE IF NOT EXISTS forecast863(
        run INTEGER,county TEXT,h INTEGER,regime TEXT,region TEXT,mean REAL,analog REAL,regional REAL,specialist REAL,
        prior REAL,adaptive REAL,logLR REAL,recent INTEGER,gust REAL,novelty REAL,severity REAL,by6 REAL,weather INTEGER,
        PRIMARY KEY(run,county,h))''')
    db.execute('''CREATE TABLE IF NOT EXISTS belief863(
        county TEXT,valid INTEGER,seen INTEGER,prior REAL,lr REAL,p REAL,PRIMARY KEY(county,valid))''')
    db.execute('CREATE TABLE IF NOT EXISTS analysis863(run INTEGER,h INTEGER,valuesJSON TEXT,PRIMARY KEY(run,h))')

def weather(home,c):
    return weather863.collect(home/'wx863',[c],5)

def assemble(x,wx,obs,alerts,model):
    c=pd.Timestamp(x['run'],unit='s',tz='UTC').strftime('%Y%m%d%H')
    frames=[]
    for h in LEADS:
        f=pd.DataFrame(x['frames'][str(h)],columns=x['cols'])
        d=f[['mean','regional','analog','novelty','low','high']].rename(columns={'low':'p10','high':'p90'})
        d['fips']=KEYS;d['cycleUTC']=c;d['leadHours']=h
        for k in ['temp','gust','dbz']:d[k]=(wx.get((c,h)) or {}).get(k,np.nan)
        d['recent']=[obs.get(f,-1) for f in KEYS]
        d['tropical']=[any(('Hurricane' in v[0] or 'Tropical Storm' in v[0]) and v[1]>=x['issue'] for v in alerts.get(f,[])) for f in KEYS]
        frames.append(d)
    return predict(prepare(pd.concat(frames)),model)

def learn(db,model,at):
    # Only settled predictions available before issue. Relative influence grows
    # with sample count. Holdout and packaged replay outcomes never enter here.
    q=pd.read_sql_query('''SELECT f.mean,f.analog,f.regional,f.specialist,f.region,f.regime,
        f.h AS leadHours,o.y AS outcome FROM forecast863 f JOIN outcomes o USING(run,county,h)
        WHERE o.y>=0 AND o.at<? AND f.weather=1''',db,params=(at,))
    if len(q):
        for k,v in performance(q).items():
            base=model['performance'].get(k,[0]*len(v))
            model['performance'][k]=[a+b for a,b in zip(base,v)]
    return len(q)

def record(db,x,wx,info):
    init(db)
    run,at=x['run'],x['issue']
    if x['kind']!='shadow' or not db.execute('SELECT 1 FROM ensemble862 WHERE run=? AND issued=?',(run,at)).fetchone():
        raise ValueError('Matching live ensemble required')
    if db.execute('SELECT 1 FROM issues863 WHERE run=?',(run,)).fetchone():return
    model=read(MODEL)
    n=learn(db,model,at)
    d=assemble(x,wx,prior_obs(db,at),info.get('alerts',{}),model)
    data=snapshot(d,run,at,'Shadow')
    data['learned']=n
    cols='fips leadHours regime region mean analog regional specialist prior adaptive logLR recent gust novelty severity by6 weather'.split()
    db.execute('INSERT INTO issues863 VALUES(?,?,?)',(run,at,packed(data)))
    db.executemany('INSERT INTO forecast863 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [(run,*r) for r in d[cols].itertuples(index=False,name=None)])

def revise(db,data,now):
    run=data['run'];model=read(MODEL)
    # Beliefs are indexed by nominal NOAA window. Exact scored windows remain immutable.
    obs=prior_obs(db,now)
    old={(f,t):(p,b,l) for f,t,p,b,l in db.execute('SELECT county,valid,p,prior,lr FROM belief863 WHERE valid>=?',(run,))}
    if 'revised' not in data['cols']:data['cols'].append('revised')
    changes=[]
    for h in LEADS:
        frame=data['frames'][str(h)]
        valid=run+h*3600
        remaining=(valid+21600-now)/3600
        prior=np.array([row[data['cols'].index('prior')] for row in frame])
        recent=np.array([obs.get(k,-1) for k in KEYS])
        d=pd.DataFrame(dict(leadHours=min(LEADS,key=lambda x:abs(x-remaining)),prior=prior,
            signal=np.select([recent<0,recent>=250,recent>=50],['missing','high','raised'],'low')))
        lr=evidence(d,model)
        p,b,l=np.asarray([old.get((f,valid),(v,v,0.)) for f,v in zip(KEYS,prior)]).T
        updated=update(p,b,prior,l,lr)
        # Once the nominal window is underway a fresh status can be a target observation.
        # Do not revise with such observations.
        for f,row,v,a,r in zip(KEYS,frame,updated,prior,lr):
            row[len(data['cols'])-1:]=[round(float(v),6) if now<=valid else None]
            if now<=valid:changes.append((f,valid,now,float(a),float(r),float(v)))
    db.executemany('INSERT OR REPLACE INTO belief863 VALUES(?,?,?,?,?,?)',changes)
    db.execute('DELETE FROM belief863 WHERE valid<?',(now-86400,))
    data['revisedAt']=now
    return data

def audit(db,home,now,download=True):
    # Keep the public report bounded. Retain all immutable rows in the private database.
    dates=db.execute('''SELECT DISTINCT run,h FROM forecast863 JOIN outcomes USING(run,county,h)
        WHERE run>=? ORDER BY run DESC''',(now-30*86400,)).fetchall()
    if not dates:return {'asOf':now,'n':0}
    gusts={(r,h):json.loads(v) for r,h,v in db.execute('SELECT * FROM analysis863 WHERE run>=?',(now-30*86400,))}
    need=[(r,h) for r,h in dates if (r,h) not in gusts]
    if download and need:
        run,h=need[0]
        c=pd.Timestamp(run,unit='s',tz='UTC').strftime('%Y%m%d%H')
        folder=home/'wx863';folder.mkdir(exist_ok=True)
        wx=weather863.extract((folder,c,h,True))
        if wx:
            gusts[run,h]=wx['gust']
            db.execute('INSERT OR IGNORE INTO analysis863 VALUES(?,?,?)',(run,h,json.dumps(wx['gust'])))
    q=pd.read_sql_query('''SELECT f.*,o.n AS readingCount,o.y AS outcome,o.lead,
        (SELECT MAX(customers) FROM obs WHERE county=f.county AND t>p.at+3600*f.h-21600
         AND t<=p.at+3600*f.h AND received<=p.at+3600*f.h+21600) AS peak
        FROM forecast863 f JOIN outcomes o USING(run,county,h) JOIN predictions p USING(run,county,h)
        WHERE f.run>=?''',db,params=(now-30*86400,)).rename(columns={'county':'fips','h':'leadHours'})
    q['outcome']=q.outcome.replace(-1,np.nan);q['weather']=q.weather.astype(bool)
    q['cycleUTC']=pd.to_datetime(q.run,unit='s',utc=True).dt.strftime('%Y%m%d%H')
    q['state']=q.fips.map(STATE);q['ongoing']=np.select([q.recent<0,q.recent>=250],[-1,1],0)
    q['recovery']=q['follow']=np.nan
    ix={k:i for i,k in enumerate(KEYS)}
    q['analysis']=[gusts[r,h][ix[f]] if (r,h) in gusts else np.nan for r,h,f in zip(q.run,q.leadHours,q.fips)]
    m=read(MODEL)
    temp=OUT/'adaptive-live.tmp'
    diagnose(q,m).to_csv(temp,index=False,compression='gzip',float_format='%.7g')
    temp.replace(OUT/'adaptive-live.csv.gz')
    return dict(asOf=now,n=len(q),**report(q,m))

def publish(db,home,run,now,download=True):
    init(db)
    row=db.execute('SELECT payload FROM issues863 WHERE run=?',(run,)).fetchone()
    if row:
        data=revise(db,json.loads(gzip.decompress(row[0])),now)
        saveframe(OUT/'adaptive-latest.bin',data)
    elif (OUT/'adaptive-latest.bin').exists():
        prev=json.loads(gzip.decompress((OUT/'adaptive-latest.bin').read_bytes()))
        if prev['run']!=run:saveframe(OUT/'adaptive-latest.bin',dict(run=run,kind='Unavailable',frames={}))
    save(OUT/'adaptive-live.json',audit(db,home,now,download))

def packaged(home):
    x=json.loads(gzip.decompress((OUT/'chaos-latest.bin').read_bytes()))
    c=pd.Timestamp(x['run'],unit='s',tz='UTC').strftime('%Y%m%d%H')
    wx=weather863.collect(home/'wx',[c],4)
    d=assemble(x,wx,{}, {},read(MODEL))
    saveframe(OUT/'adaptive-latest.bin',snapshot(d,x['run'],x['issue'],'Reconstruction'))
    save(OUT/'adaptive-live.json',{'n':0,'asOf':None})
if __name__=='__main__':
    import sys
    packaged(weather863.Path(sys.argv[1]))
