"""Build auditable fixed-time examples from ORNL quarter hours and NOAA grids."""
import csv, hashlib, re, sys
import pandas as pd
import numpy as np
import chaos862 as z
from model861 import observed,epoch,KEYS,LEADS,LIMIT,read,save,ROOT
from weather863 import EXTRA,Path,dt
OUT=z.OUT
FILES={2024:('53581661','13183facf56c196c061a238303c87973'),2025:('62164877','cd2feb1282a42fb048cb6885398bc1cc')}

def customers(path,year,modeled=False):
    """Import FIPS, total and provenance. Reject contradictory/ambiguous inputs."""
    out={}
    with open(path,encoding='utf-8-sig',newline='') as stream:
        for row in csv.DictReader(stream):
            norm={re.sub('[^a-z0-9]','',k.lower()):v.strip() for k,v in row.items()}
            def field(*names):
                return next((norm[k] for k in names if k in norm),'')
            f=field('countyfips','fips','fipscode','countyfipscode').zfill(5)
            if f not in KEYS:continue
            v=field('customers','numberofcustomers','totalcustomers','customercount','numcustomers','ncustomers','count')
            kind='modeled' if modeled else field('customertype','type','sourcetype','customercounttype').lower()
            if kind=='measured':kind='collected'
            if kind not in ('modeled','mixed','collected') or f in out:raise ValueError(('Check provenance or duplicate',f))
            n=float(v.replace(',',''))
            if not n.is_integer() or n<=0:raise ValueError(f)
            out[f]=[int(n),kind,year]
    if not out:raise ValueError('No pilot counties found. Check county FIPS column.')
    return out

def tables(home,year):
    source,md5=FILES[year]
    raw=home/(source+'.csv')
    cache=home/(md5+'.npy')
    if cache.exists():return np.load(cache,mmap_mode='r')
    with raw.open('rb') as f:
        if hashlib.file_digest(f,'md5').hexdigest()!=md5:raise ValueError('Incomplete or changed EAGLE-I file')
    table=np.full((len(KEYS),(366 if year==2024 else 365)*96),-1,dtype='int32')
    count=0
    for d in pd.read_csv(raw,chunksize=400000,dtype={'fips_code':str},usecols=['fips_code','run_start_time','customers_out']):
        d=d[d.fips_code.str[:2].isin(['22','47','48'])]
        if d.empty:continue
        i=pd.Index(KEYS).get_indexer(d.fips_code)
        t=(pd.to_datetime(d.run_start_time,utc=True)-pd.Timestamp(f'{year}-01-01',tz='UTC')).dt.total_seconds().to_numpy()
        v=pd.to_numeric(d.customers_out,errors='coerce').to_numpy()
        ok=(i>=0)&(t>=0)&(t%900==0)&(t<table.shape[1]*900)&(v>=0)
        np.maximum.at(table,(i[ok],(t[ok]/900).astype(int)),v[ok].astype(int))
        count+=int(ok.sum())
    print(year,'records',count,'distinct',int((table>=0).sum()),flush=True)
    np.save(cache,table)
    return table

def recovery(a):
    # Time to the fourth consecutive sub-threshold reading. Right censor at first gap.
    low=0
    for i,v in enumerate(a[:192],1):
        if v<0:return np.nan,(i-1)/4
        low=low+1 if v<LIMIT else 0
        if low==4:return i/4,i/4
    return np.nan,min(192,len(a))/4

def attach(df,home,c,h,table):
    year=int(c[:4])
    start=(epoch(c)-epoch(str(year)+'010100'))//900+4*h
    a=table[:,start+1:start+25]
    y,n,peak,first=observed(a)
    if 'outcome' in df:
        assert np.array_equal(df.outcome.fillna(-1),y) and np.array_equal(df.readingCount,n)
    df['outcome']=np.where(y>=0,y,np.nan)
    df['readingCount']=n
    df['peak']=np.where(n>0,peak,np.nan)
    df['lead']=np.where(y==1,h-6+first,np.nan)
    durations=[recovery(table[i,start+int(t*4)+1:]) if t>0 else (np.nan,np.nan) for i,t in enumerate(first)]
    df['recovery'],df['follow']=np.asarray(durations).T
    # Most recent issued observation 60-90 min before nominal release.
    t=start-4*h+24
    prior=table[:,t-6:t-3]
    df['recent']=np.where(prior[:,2]>=0,prior[:,2],np.where(prior[:,1]>=0,prior[:,1],prior[:,0]))
    df['ongoing']=np.where(df.recent<0,-1,(df.recent>=250).astype(int))
    for suffix in ['wx','analysis']:
        path=home/'wx'/f'{c}-{h}-{suffix}.json'
        if path.exists():
            for k,v in read(path).items():df['analysis' if suffix=='analysis' else k]=v
    return df

def build(home):
    raw=pd.read_csv(OUT/'chaos-pairs.csv.gz',dtype={'fips':str,'cycleUTC':str})
    frames=[]
    for year in FILES:
        table=tables(home,year)
        for c in sorted([k for k in list(raw.cycleUTC.unique())+EXTRA if k.startswith(str(year))]):
            extra=z.compute(home,c,z.bundle_load()) if c in EXTRA else None
            for h in LEADS:
                if extra:
                    r=extra[h]
                    df=pd.DataFrame({k:r[k] for k in ['mean','regional','analog','original','novelty']})
                    df['p10']=r['low'];df['p90']=r['high']
                    df['cycleUTC']=c;df['fips']=KEYS;df['leadHours']=h
                else:
                    df=raw[(raw.cycleUTC==c)&(raw.leadHours==h)].copy()
                assert df.fips.tolist()==KEYS
                frames.append(attach(df,home,c,h,table))
    d=pd.concat(frames,ignore_index=True)
    d=d[['cycleUTC','fips','leadHours','mean','regional','analog','original','novelty','p10','p90','temp','dbz','gust','recent','ongoing','readingCount','outcome','peak','lead','recovery','follow','analysis']]
    print(d.isna().sum())
    d.to_csv(ROOT/'muse/examples863.csv.gz',index=False,float_format='%.9g')
if __name__=='__main__':
    home=Path(sys.argv[1])
    if sys.argv[2:] and sys.argv[2]=='tables':
        for year in FILES:tables(home,year)
    else:build(home)
