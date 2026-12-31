"""Extract only surface gust messages from NOAA HRRR GRIB2 via HTTP range requests."""
import concurrent.futures as cf, datetime as dt, gzip, json, time, urllib.request as net, os
from pathlib import Path
import numpy as np
from pyproj import Proj
import eccodes as ec
ROOT=Path(__file__).resolve().parents[1]
LEADS=(6,12,24,36,48)
STATES=('TX','LA','TN')
UTC=dt.timezone.utc
def counties():
    counties={f:[name,s,b] for f,name,s,b in json.loads((ROOT/'atlas/counties.json').read_text()) if s in STATES}
    cells={}
    for name,s,x,y,*_ in json.load(gzip.open(ROOT/'assets/counties.bin')):
        if s in STATES:cells[name,s]=[x,y]
    return {f:[name,s,*cells.get((name,s),[(b[0]+b[2])/2,(b[1]+b[3])/2])] for f,(name,s,b) in sorted(counties.items())}
def fetch(url,rng=None):
    headers={'User-Agent':'Omniscope-County-Foresight/8.6.1'}
    if rng:headers['Range']='bytes=%d-%d'%rng
    with net.urlopen(net.Request(url,headers=headers),timeout=35) as r:
        if rng and (r.status!=206 or not r.headers['Content-Range'].startswith('bytes %d-%d/'%rng)):raise ValueError('Range mismatch')
        data=r.read(8_000_000)
        if rng and len(data)!=rng[1]-rng[0]+1:raise ValueError('Truncated GRIB')
        return data
def extract(raw,cycle,h,geo):
    gr=ec.codes_new_from_message(raw)
    try:
        get=lambda k:ec.codes_get(gr,k)
        assert int(cycle[:8])==get('dataDate') and int(cycle[8:])*100==get('dataTime') and h==get('endStep')
        assert get('gridType')=='lambert' and get('units')=='m s**-1'
        project=Proj(proj='lcc',R=get('radius'),lat_1=get('Latin1InDegrees'),lat_2=get('Latin2InDegrees'),lat_0=get('LaDInDegrees'),lon_0=get('LoVInDegrees'))
        a,b=project(get('longitudeOfFirstGridPointInDegrees'),get('latitudeOfFirstGridPointInDegrees'))
        x,y=project(*zip(*[v[2:4] for v in geo.values()]))
        i=np.rint((np.array(x)-a)/get('DxInMetres')).astype(int)
        j=np.rint((np.array(y)-b)/get('DyInMetres')).astype(int)
        assert get('jScansPositively') and not get('iScansNegatively') and not get('jPointsAreConsecutive')
        arr=ec.codes_get_values(gr).reshape(get('Ny'),get('Nx'))
        assert min(i.min(),j.min())>=3 and i.max()+3<arr.shape[1] and j.max()+3<arr.shape[0]
        values=np.maximum.reduce([arr[j+dy,i+dx] for dy in (-3,0,3) for dx in (-3,0,3)])
        if not np.isfinite(values).all() or values.min()<0 or values.max()>150:raise ValueError('Missing gusts')
        return dict(zip(geo,np.round(values,2).tolist()))
    finally:ec.codes_release(gr)
def one(job):
    directory,cycle,h,geo=job
    path=directory/f'{cycle}-{h}.json'
    if path.exists():return path
    url=f'https://noaa-hrrr-bdp-pds.s3.amazonaws.com/hrrr.{cycle[:8]}/conus/hrrr.t{cycle[8:]}z.wrfsfcf{h:02d}.grib2'
    for attempt in range(3):
        try:
            lines=fetch(url+'.idx').decode().splitlines()
            k=next(i for i,s in enumerate(lines) if ':GUST:surface:' in s and f':{h} hour fcst:' in s)
            rng=int(lines[k].split(':')[1]),int(lines[k+1].split(':')[1])-1
            values=extract(fetch(url,rng),cycle,h,geo)
            part=path.with_suffix('.part')
            part.write_text(json.dumps(dict(cycle=cycle,h=h,source=url,received=int(time.time()),gust=values),separators=(',',':')))
            part.replace(path);return path
        except Exception as err:
            if attempt==2:print('Unavailable',cycle,h,str(err)[:95],flush=True);return None
            time.sleep(1+attempt*2)
def collect(directory,cycles,workers=5):
    directory.mkdir(exist_ok=True,parents=True)
    geo=counties()
    with cf.ThreadPoolExecutor(workers) as pool:
        tasks=[pool.submit(one,(directory,c,h,geo)) for c in cycles for h in LEADS]
        for i,t in enumerate(cf.as_completed(tasks),1):
            t.result()
            if not i%25:print('Forecast grids checked',i,len(tasks),flush=True)
def pilot_dates():
    # Fixed six-day sample, with added case windows. Leave gaps between partitions.
    dates=[dt.date(2024,1,2)+dt.timedelta(days=6*i) for i in range(61)]
    dates={d.strftime('%Y%m%d00') for d in dates if d.day<=25 or d.month not in [4,6,8,12]}
    dates.update('2024'+d+'00' for d in ['0108','0115','0202','0314','0409','0425','0516','0527','0707','0708','0910','0911','0926','0927','1104','1226'])
    return sorted(dates)
def gfs(job):
    """Operational global model context after 48 h. No extrapolation of the outage model."""
    directory,cycle,h,geo=job
    path=directory/f'gfs-{cycle}-{h}.json'
    if path.exists():return path
    step=h+6
    url=f'https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.{cycle[:8]}/{cycle[8:]}/atmos/gfs.t{cycle[8:]}z.pgrb2.0p25.f{step:03}'
    for attempt in range(3):
        try:
            lines=fetch(url+'.idx').decode().splitlines()
            k=next(i for i,s in enumerate(lines) if ':GUST:surface:' in s and f':{step} hour fcst:' in s)
            raw=fetch(url,(int(lines[k].split(':')[1]),int(lines[k+1].split(':')[1])-1))
            gr=ec.codes_new_from_message(raw)
            try:
                get=lambda k:ec.codes_get(gr,k)
                assert get('gridType')=='regular_ll' and not get('jScansPositively') and get('endStep')==step
                assert get('dataDate')==int(cycle[:8]) and get('dataTime')==int(cycle[8:])*100 and get('units')=='m s**-1'
                a=ec.codes_get_values(gr).reshape(get('Nj'),get('Ni'))
                vals={f:round(float(a[round((90-y)*4),round((x%360)*4)]),2) for f,(_,_,x,y) in geo.items()}
                assert min(vals.values())>=0 and max(vals.values())<150
                path.write_text(json.dumps(dict(cycle=cycle,h=h,source=url,received=int(time.time()),gust=vals)))
                return path
            finally:ec.codes_release(gr)
        except Exception as e:
            if attempt==2:print('GFS unavailable',h,str(e)[:65])
def context(directory,cycle):
    geo=counties()
    with cf.ThreadPoolExecutor(4) as pool:list(pool.map(gfs,[(directory,cycle,h,geo) for h in (54,60,66,72)]))

if __name__=='__main__':
    import sys
    collect(Path(sys.argv[1]),pilot_dates(),int(sys.argv[2]) if len(sys.argv)>2 else 5)

    for cycle in ('2024091000','2024092600','2024122600'):context(Path(sys.argv[1]),cycle)
