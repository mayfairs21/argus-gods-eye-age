"""One pass per Muse cycle. Keep cache, authorization and logs OUTSIDE web root."""
import datetime as dt,csv,os,sys,time,json,requests,tempfile,re,io,calendar
from urllib.parse import urljoin,urlparse
from pathlib import Path
from inventory import OUT,save,number,build
from geography import pack
from collections import defaultdict
CACHE=Path(os.getenv('ATLAS_CACHE',Path.home()/'.omniscope-81'))
CACHE.mkdir(parents=True,exist_ok=True)
meta=OUT/'sources.json'
status=json.loads(meta.read_text()) if meta.exists() else {}
def stamp():return dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
def get(url,**kw):
 for attempt in range(4):
  try:
   r=requests.get(url,timeout=(12,180),**kw)
   if r.status_code in (401,403,404):break
   r.raise_for_status();return r
  except requests.RequestException:
   if attempt<3:time.sleep(2**(attempt+1))
 raise RuntimeError('Source unavailable')
def cycle(name,ttl,fn):
 rec=status.setdefault(name,{})
 if time.time()-rec.get('epoch',0)<ttl and '--force' not in sys.argv:return
 rec['attempt']=stamp()
 try:
  n=fn();rec.update(last=stamp(),epoch=time.time(),count=n,state='cached')
 except Exception as e:rec.update(state='failed • retained last success',error=type(e).__name__)
 save('sources.json',status);print(name,rec['state'],flush=True)
def source(key,url):
 return (CACHE/key).read_bytes() if '--cache-input' in sys.argv else get(url).content
def observations():
 url='https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items?f=json&parameter_code=00060,00065&limit=50000'
 items={};seen=set()
 while url:
  assert url not in seen and urlparse(url).hostname=='api.waterdata.usgs.gov'
  seen.add(url);j=json.loads(source('gobs',url))
  for f in j['features']:
   p=f['properties'];id=p['monitoring_location_id'].removeprefix('USGS-')
   if not f.get('geometry'):continue
   x,y=f['geometry']['coordinates'][:2];v=items.setdefault(id,[x,y,{}])[2];k=p['parameter_code']
   if k not in v or v[k][2]<p['time']:v[k]=[number(p['value']),p['unit_of_measure'],p['time'],p.get('approval_status')]
  url=next((r['href'] for r in j['links'] if r['rel']=='next'),None)
 if not items:raise ValueError()
 pack('usgs.bin',items);return len(items)
def forecasts():
 rows=[]
 for r in json.loads(source('ga','https://api.water.noaa.gov/nwps/v1/gauges'))['gauges']:
  a=[r['lid'],r['name'],r['longitude'],r['latitude']]
  for mode in ('observed','forecast'):
   s=r['status'].get(mode) or {}
   v=number(s.get('primary'))
   a.append([v,s.get('primaryUnit'),s.get('validTime'),s.get('floodCategory')] if v!=None and v>-999 and not str(s.get('validTime')).startswith('0001') else None)
  rows.append(a)
 if not rows:raise ValueError()
 pack('nwps.bin',rows);return len(rows)
def odin():
 data=json.loads(source('odin-export','https://ornl.opendatasoft.com/api/explore/v2.1/catalog/datasets/odin-real-time-outages-county/exports/json?select=communitydescriptor,metersaffected,reportedstarttime,utility_id,statuskind,county,state'))
 by=defaultdict(list)
 for r in data:
  k=str(r['communitydescriptor'])
  if re.fullmatch('[0-9]{5}',k):by[k].append([r['utility_id'],r['reportedstarttime'],r['metersaffected']])
 save('odin.json',dict(time=stamp(),incidents=by));return len(by)
def county(rows):
 d={}
 for r in rows:
  k=str(r.get('fips','')).zfill(5);v=number(r.get('out'));n=number(r.get('total'));t=number(r.get('time'))
  if not re.fullmatch('[0-9]{5}',k) or k=='00000' or v==None or v<0 or not t:continue
  if k in d and t<=d[k][0]:continue
  d[k]=[t,v,n if n and n>=v else None,r.get('source')]
 return d
def outages():
 snap=json.loads((OUT.parent/'data/power-outages.json').read_text())
 d=county(dict(fips=e.get('props',{}).get('fips') or e['id'].removeprefix('massoutage-'),out=e['props'].get('customers_out'),total=e['props'].get('customers_tracked'),time=e.get('ts') or snap['generated'],source=e.get('source')) for e in snap['events'])
 if not d:raise ValueError()
 save('now.json',d)
 day=dt.datetime.fromtimestamp(snap['generated'],dt.timezone.utc).date().isoformat()
 p=OUT/'archive'/(day+'.json')
 archive=json.loads(p.read_text()) if p.exists() else {}
 for k,row in d.items():
  a=archive.setdefault(k,[])
  if not a or row[0]>a[-1][0]:a.append(row[:3])
 save('archive/'+p.name,archive);save('days.json',sorted(x.stem for x in p.parent.glob('*.json')))
 return len(d)
def replay(path):
 # ORNL county time series. Import explicitly downloaded files only.
 rows=defaultdict(lambda:defaultdict(dict))
 with open(path,encoding='utf-8-sig') as f:
  for r in csv.DictReader(f):
   t=dt.datetime.fromisoformat(r['run_start_time'].replace('Z','+00:00'))
   if t.tzinfo==None:t=t.replace(tzinfo=dt.timezone.utc)
   k=str(r['fips_code']).zfill(5);v=number(r['customers_out'])
   if v!=None and v>=0 and re.fullmatch('[0-9]{5}',k):rows[t.date().isoformat()][k][int(t.timestamp())]=v
 for day,table in rows.items():save('eagle/'+day+'.json',{k:sorted(a.items()) for k,a in table.items()})
 save('eagle-days.json',sorted(x.stem for x in (OUT/'eagle').glob('*.json')))
def gridfile(data):
 table=defaultdict(list)
 it=csv.reader(io.StringIO(data.decode('utf-8-sig')));h=next(it)
 assert h[4]=='UTC Time at End of Hour' and 'Demand' in h[6]
 for r in it:
  ts=calendar.timegm(time.strptime(r[4],'%m/%d/%Y %I:%M:%S %p'))
  table[r[0]].append([ts,number(r[5]),number(r[6]),number(r[7]),{h[i].split(' from ')[1]:float(r[i]) for i in range(16,32) if number(r[i])!=None}])
 return table
def grid():
 if not os.getenv('EIA_API_KEY'):
  date=dt.date.today()-dt.timedelta(days=3)
  url='https://www.eia.gov/electricity/gridmonitor/sixMonthFiles/EIA930_BALANCE_'+str(date.year)+('_Jul_Dec' if date.month>=7 else '_Jan_Jun')+'.csv'
  data=gridfile(source('gridcsv',url))
  data={k:sorted(v,key=lambda r:r[0])[-48:] for k,v in data.items()}
 else:
  points=defaultdict(dict)
  for route in ['region-data','fuel-type-data']:
   start=(dt.datetime.now(dt.timezone.utc)-dt.timedelta(hours=48)).strftime('%Y-%m-%dT%H')
   offset=0
   while True:
    a=get('https://api.eia.gov/v2/electricity/rto/'+route+'/data/',params={'api_key':os.environ['EIA_API_KEY'],'data[0]':'value','frequency':'hourly','start':start,'offset':offset,'length':5000,'sort[0][column]':'period','sort[0][direction]':'asc'}).json()['response']
    for x in a['data']:
     ts=calendar.timegm(time.strptime(x['period'],'%Y-%m-%dT%H'))
     v=number(x.get('value'));row=points[x['respondent']].setdefault(ts,[ts,None,None,None,{}])
     if v==None:continue
     if route=='fuel-type-data':row[4][x.get('type-name') or x['fueltype']]=v
     elif x['type'] in ('DF','D','NG'):row[{'DF':1,'D':2,'NG':3}[x['type']]]=v
    offset+=len(a['data'])
    if offset>=int(a['total']):break
    if not a['data']:raise ValueError()
    time.sleep(.5)
  data={k:[v[t] for t in sorted(v) if v[t][2]!=None or v[t][3]!=None][-48:] for k,v in points.items()}
 if not any(data.values()):raise ValueError()
 save('grid.json',data);return len(data)
def files():
 save('files.json',sorted(p.relative_to(OUT).as_posix() for p in OUT.rglob('*') if p.is_file() and p.name!='files.json' and p.suffix in ('.json','.bin')))
def monthly():
 root='https://www.eia.gov/electricity/data/'
 def download(page,pattern,n=1):
  url=root+page+'/';links=re.findall('href="([^"]+)"',get(url).text)
  links=list(dict.fromkeys(urljoin(url,x) for x in links if re.search(pattern,x,re.I)))
  paths=[]
  for link in links[:n]:
   assert urlparse(link).hostname=='www.eia.gov'
   path=CACHE/link.split('/')[-1];path.write_bytes(get(link).content);paths.append(path)
  return paths
 m=download('eia860m','_generator[0-9]{4}.xlsx$')[0];a=download('eia860','eia860[0-9]{4}.zip$')[0]
 u=download('eia861','f861[0-9]{4}.zip$')[0];g=download('eia923','f923_[0-9]{4}.zip$',2)
 build(m,a,u,*g);return len(g)
if __name__=='__main__':
 if '--foresight-only' in sys.argv:
  from pilot861 import cycle as forecast_cycle
  forecast_cycle(Path(os.getenv('OMNI_WAREHOUSE',Path.home()/'.omniscope-861')));sys.exit()
 if '--eagle' in sys.argv:replay(sys.argv[sys.argv.index('--eagle')+1]);files();sys.exit()
 if '--cache-input' not in sys.argv:
  import hurricane
  cycle('NOAA hurricane',840,lambda:hurricane.refresh(save))
 for tag,fn in [('outages',outages),('ODIN',odin),('USGS',observations),('NWPS',forecasts)]:cycle(tag,840,fn)
 if '--cache-input' not in sys.argv and os.getenv('OMNI_FORESIGHT','1')=='1':
  try:
   from pilot861 import cycle as forecast_cycle
   forecast_cycle(Path(os.getenv('OMNI_WAREHOUSE',Path.home()/'.omniscope-861')))
  except Exception as e:print('Foresight cycle failed, retaining dated snapshot:',type(e).__name__,str(e)[:140],file=sys.stderr)
 cycle('EIA-930',3540 if os.getenv('EIA_API_KEY') else 86400,grid)
 if '--cache-input' not in sys.argv:cycle('EIA inventory',28*86400,monthly)
 files()
