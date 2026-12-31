"""County HRRR regime inputs and verification proxies. Cache only compact extracts."""
from hrrr861 import ec,fetch,Proj,np,Path,time,json,cf,LEADS,counties,dt,UTC
EXTRA=['2025012000','2025051600','2025062400','2025081000','2025100900','2025112300','2025121300']
GEO=counties()
def grid(raw,c,h,k):
    gr=ec.codes_new_from_message(raw)
    try:
        get=lambda key:ec.codes_get(gr,key)
        if (get('dataDate'),get('dataTime'),get('endStep'),get('gridType'))!=(int(c[:8]),int(c[8:])*100,h,'lambert'):
            raise ValueError('Grid timestamp mismatch')
        project=Proj(proj='lcc',R=get('radius'),lat_1=get('Latin1InDegrees'),lat_2=get('Latin2InDegrees'),lat_0=get('LaDInDegrees'),lon_0=get('LoVInDegrees'))
        a,b=project(get('longitudeOfFirstGridPointInDegrees'),get('latitudeOfFirstGridPointInDegrees'))
        x,y=project(*zip(*[v[2:4] for v in GEO.values()]))
        i=np.rint((np.array(x)-a)/get('DxInMetres')).astype(int)
        j=np.rint((np.array(y)-b)/get('DyInMetres')).astype(int)
        arr=ec.codes_get_values(gr).reshape(get('Ny'),get('Nx'))
        if not get('jScansPositively') or get('iScansNegatively') or get('jPointsAreConsecutive'):raise ValueError('Orientation')
        if k=='temp':v=arr[j,i]-273.15
        else:v=np.maximum.reduce([arr[j+dy,i+dx] for dx in (-3,0,3) for dy in (-3,0,3)])
        lo,hi={'gust':(0,150),'temp':(-80,65),'dbz':(-100,110)}[k]
        if not np.isfinite(v).all() or v.min()<lo or v.max()>hi:raise ValueError((k,v.min(),v.max()))
        return np.round(v,2).tolist()
    finally:ec.codes_release(gr)

def extract(job):
    folder,c,h,analysis=job
    target=folder/f'{c}-{h}-{"analysis" if analysis else "wx"}.json'
    if target.exists():return json.loads(target.read_text())
    if analysis:
        c=(dt.datetime.strptime(c,'%Y%m%d%H')+dt.timedelta(hours=h)).strftime('%Y%m%d%H')
        h=0
    url=f'https://noaa-hrrr-bdp-pds.s3.amazonaws.com/hrrr.{c[:8]}/conus/hrrr.t{c[8:]}z.wrfsfcf{h:02d}.grib2'
    data={}
    fields={'gust':':GUST:surface:'} if analysis else {'temp':':TMP:2 m above ground:','dbz':':REFC:entire atmosphere:', 'gust':':GUST:surface:'}
    for attempt in range(3):
        try:
            lines=fetch(url+'.idx').decode().splitlines()
            for k,token in fields.items():
                if k in data:continue
                pos=next(i for i,l in enumerate(lines) if token in l)
                start,end=[int(l.split(':')[1]) for l in lines[pos:pos+2]]
                data[k]=grid(fetch(url,(start,end-1)),c,h,k)
            tmp=target.with_suffix('.part');tmp.write_text(json.dumps(data));tmp.replace(target)
            return data
        except Exception as e:
            if attempt==2:print('Missing',target,repr(e),flush=True);return None
            time.sleep(1)
def collect(folder,cycles,workers=5,analysis=False):
    folder.mkdir(exist_ok=True,parents=True)
    jobs=[(folder,c,h,analysis) for c in cycles for h in LEADS]
    with cf.ThreadPoolExecutor(workers) as pool:
        return dict(zip([(c,h) for _,c,h,_ in jobs],pool.map(extract,jobs)))
if __name__=='__main__':
    import sys,chaos862 as z
    home=Path(sys.argv[1]);mode=sys.argv[2]
    cycles=list(z.read(z.OUT/'pilot-score.json')['cases'])+z.NEW+EXTRA
    if mode=='extra':
        store=home/'hrrr'
        z.hrrr.collect(store,EXTRA,8)
        with cf.ThreadPoolExecutor(6) as pool:list(pool.map(z.hrrr.one,[(store,c,1,GEO) for c in EXTRA]))
        z.gefs.collect(home/'gefs',EXTRA,10,(1,),('soil','rain'))
        z.gefs.collect(home/'gefs',EXTRA,12)
    else:
        if mode=='forecast':cycles+=['2026123106']
        result=collect(home/'wx',cycles,10,mode=='analysis')
        print('Complete',sum(bool(v) for v in result.values()),len(result))
