"""NOAA GEFS perturbed forecast subset for the three-state research pilot."""
from hrrr861 import ROOT,LEADS,counties,fetch,cf,Path,ec,np,time,json
MEMBERS=tuple(range(1,9))
FIELDS={'gust':':GUST:surface:', 'soil':':SOILW:0-0.1 m below ground:', 'rain':':APCP:surface:'}
NEW=['2025031400','2025040200','2025040400','2025070300','2025070500']
GEO=counties()
X,Y=np.array([a[2:] for a in GEO.values()]).T
def remote(c,h,m):
    return f'https://noaa-gefs-pds.s3.amazonaws.com/gefs.{c[:8]}/{c[8:]}/atmos/pgrb2sp25/gep{m:02}.t{c[8:]}z.pgrb2s.0p25.f{h:03}'
def name(folder,c,h,m,k='gust'):return folder/f'{c}-{h:02}-{m:02}-{k}.json'
def decode(raw,c,h,m,k):
    msg=ec.codes_new_from_message(raw)
    try:
        get=lambda key:ec.codes_get(msg,key)
        if (get('dataDate'),get('dataTime'),get('endStep'),get('perturbationNumber'))!=(int(c[:8]),int(c[8:])*100,h,m):raise ValueError('Run metadata mismatch')
        if get('gridType')!='regular_ll' or get('jScansPositively') or get('Ni')!=1440 or get('Nj')!=721:raise ValueError('Grid mismatch')
        if k=='gust' and (get('units')!='m s**-1' or (get('parameterCategory'),get('parameterNumber'))!=(2,22)):raise ValueError('Unexpected gust parameter')
        if k=='rain' and get('startStep')!=h-6:raise ValueError('Expected 6h precipitation')
        a=ec.codes_get_values(msg).reshape(721,1440)
        if get('bitmapPresent'):a[a==get('missingValue')]=np.nan
        y=(90-Y)*4;x=(X%360)*4
        i=x.astype(int);j=y.astype(int);dx=x-i;dy=y-j
        v=(1-dy)*((1-dx)*a[j,i]+dx*a[j,i+1])+dy*((1-dx)*a[j+1,i]+dx*a[j+1,i+1])
        valid=np.isfinite(v)&(v>=0)&(v<={'gust':150,'rain':1200,'soil':1.01}[k])
        if k=='gust' and not valid.all():raise ValueError('Invalid wind cells')
        return [round(float(t),4) if ok else None for t,ok in zip(v,valid)]
    finally:ec.codes_release(msg)
def get_job(job):
    folder,c,h,m,fields=job
    url=remote(c,h,m)
    for attempt in range(3):
        try:
            todo=[k for k in fields if not name(folder,c,h,m,k).exists()]
            if not todo:return True
            if todo==['gust'] and not attempt:
                raw=fetch(url,(0,1099999))
                a=int.from_bytes(raw[8:16],'big')
                b=a+int.from_bytes(raw[a+8:a+16],'big')
                if b>len(raw) or raw[a:a+4]!=b'GRIB':raise ValueError('Use index')
                messages={'gust':raw[a:b]}
            else:
                lines=fetch(url+'.idx').decode().splitlines()
                messages={}
                for k in todo:
                    n=next(i for i,l in enumerate(lines) if FIELDS[k] in l)
                    a,b=[int(l.split(':')[1]) for l in lines[n:n+2]]
                    messages[k]=fetch(url,(a,b-1))
            for k,raw in messages.items():
                values=decode(raw,c,h,m,k)
                dest=name(folder,c,h,m,k)
                tmp=dest.with_suffix('.tmp')
                tmp.write_text(json.dumps({'source':url,'received':int(time.time()),'values':values},separators=(',',':')))
                tmp.replace(dest)
            return True
        except Exception as e:
            if attempt==2:print('Unavailable',c,h,m,fields,repr(e)[:120],flush=True);return False
            time.sleep(1+attempt)
def collect(folder,cycles,workers=6,members=MEMBERS,fields=('gust',)):
    folder.mkdir(parents=True,exist_ok=True)
    jobs=[(folder,c,h,m,fields) for c in cycles for h in LEADS for m in members]
    with cf.ThreadPoolExecutor(workers) as pool:
        tasks=[pool.submit(get_job,j) for j in jobs]
        for i,t in enumerate(cf.as_completed(tasks),1):
            t.result()
            if not i%50:print(i,len(jobs),flush=True)
    return all(t.result() for t in tasks)
if __name__=='__main__':
    import sys
    work=Path(sys.argv[1]);d=json.loads((ROOT/'foresight/pilot-score.json').read_text())
    with cf.ThreadPoolExecutor(2) as pool:
        a=pool.submit(collect,work,['2026123106']+NEW+list(d['cases']),15)
        b=pool.submit(collect,work,['2026123106']+NEW+d['cycles'],12,(1,),('soil','rain'))
        assert a.result() and b.result()
