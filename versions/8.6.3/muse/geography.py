"""Build compressed state geography and a generalized low-zoom fallback."""
import json,io,zipfile,shapefile,gzip,sys
from collections import defaultdict
from shapely.geometry import shape,mapping,box
from shapely import to_geojson,set_precision
from inventory import OUT, save
def pack(name,d):
 p=OUT/name;p.parent.mkdir(exist_ok=True,parents=True)
 b=gzip.compress(json.dumps(d,separators=(',',':')).encode(),6,mtime=0)
 p.with_suffix('.tmp').write_bytes(b);p.with_suffix('.tmp').replace(p)
def geo(census,*water):
 z=zipfile.ZipFile(census)
 def ext(e):return io.BytesIO(z.read(next(i for i in z.namelist() if i.endswith('.'+e))))
 rdr=shapefile.Reader(shp=ext('shp'),shx=ext('shx'),dbf=ext('dbf'))
 groups=defaultdict(list);idx=[]
 for s in rdr.iterShapeRecords():
  r=s.record;g=shape(s.shape.__geo_interface__).simplify(.001,preserve_topology=True)
  groups[r.STUSPS].append([r.GEOID,json.loads(to_geojson(set_precision(g,.0001,mode='pointwise')))])
  idx.append([r.GEOID,r.NAMELSAD,r.STUSPS,[round(x,5) for x in g.bounds]])
 for st,sh in groups.items():pack('county/'+st+'.bin',sh)
 save('counties.json',idx)
 print(len(idx),'counties')
 rows=[];zones=[box(-171,15,-60,73),box(170,50,180,72)]
 for file in water:
  for f in json.load(open(file))['features']:
   if not f['geometry']:continue
   p=f['properties'];g=shape(f['geometry'])
   if not any(g.intersects(b) for b in zones):continue
   rows.append([p.get('name_en') or p.get('name') or p.get('NAME'),p.get('featurecla'),p.get('min_zoom') or 3,[round(x,5) for x in g.bounds],json.loads(to_geojson(set_precision(g.simplify(.002),.0001,mode='pointwise')))])
 pack('overview.bin',rows);print(len(rows),'overview features')
if __name__=='__main__':geo(*sys.argv[1:])
