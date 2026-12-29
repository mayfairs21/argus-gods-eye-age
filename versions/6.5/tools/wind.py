"""Convert NOAA 1-degree GFS 10m winds into a small global animation grid.
Usage: python tools/wind.py 20261228 06   (pip install eccodes)
Optional third argument: local GRIB2 file with just the U and V fields.
"""
import datetime,json,sys,pathlib,urllib.request,tempfile
import eccodes as ec
day,hour=sys.argv[1:3]
t=datetime.datetime.strptime(day+hour,'%Y%m%d%H').replace(tzinfo=datetime.timezone.utc)
url=f'https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.{day}/{hour}/atmos/gfs.t{hour}z.pgrb2.1p00.f000'
def request(u,headers={}):
 with urllib.request.urlopen(urllib.request.Request(u,headers=headers),timeout=45) as r:return r.read()
if len(sys.argv)>3: f=open(sys.argv[3],'rb')
else:
 idx=request(url+'.idx').decode().splitlines()
 i=next(i for i,l in enumerate(idx) if ':UGRD:10 m above ground:' in l)
 assert ':VGRD:10 m above ground:' in idx[i+1]
 start,end=[int(idx[j].split(':')[1]) for j in (i,i+2)]
 f=tempfile.TemporaryFile()
 f.write(request(url,{'Range':f'bytes={start}-{end-1}'}));f.seek(0)
data={'source':url,'time':int(t.timestamp())}
for component in ('u','v'):
 h=ec.codes_grib_new_from_file(f)
 assert ec.codes_get(h,'shortName')=='10'+component
 assert ec.codes_get(h,'Ni')==360 and ec.codes_get(h,'Nj')==181
 assert ec.codes_get(h,'dataDate')==int(day) and ec.codes_get(h,'dataTime')==int(hour)*100
 assert ec.codes_get(h,'latitudeOfFirstGridPointInDegrees')==90 and ec.codes_get(h,'longitudeOfFirstGridPointInDegrees')==0
 data[component]=[round(v*10) for v in ec.codes_get_values(h)]
 ec.codes_release(h)
out=pathlib.Path(__file__).resolve().parents[1]/'site/assets/wind.json'
out.with_suffix('.tmp').write_text(json.dumps(data,separators=(',',':')))
out.with_suffix('.tmp').replace(out)
print(out,t)
