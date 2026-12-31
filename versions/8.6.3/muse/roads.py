import zipfile,io,shapefile,sys
from geography import pack
def roads(file):
 z=zipfile.ZipFile(file)
 def get(s):return io.BytesIO(z.read(next(n for n in z.namelist() if n.endswith(s))))
 r=shapefile.Reader(shp=get('.shp'),shx=get('.shx'),dbf=get('.dbf'))
 a=[]
 for s in r.iterShapeRecords():
  if not s.record.FULLNAME:continue
  for part in s.shape.__geo_interface__['coordinates'] if s.shape.shapeType==3 and len(s.shape.parts)>1 else [s.shape.points]:
   a.append([s.record.FULLNAME,list(s.shape.bbox),[[round(x,6),round(y,6)] for x,y in part]])
 pack('streets-47165.bin',a);print(len(a))
if __name__=='__main__':roads(sys.argv[1])
