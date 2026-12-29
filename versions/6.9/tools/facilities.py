"""Build Omniscope's public facility directory from pinned releases. Python 3.10 and Node 18."""
import argparse,csv,io,hashlib,json,math,re,subprocess,unicodedata,urllib.request,gzip
from pathlib import Path
from collections import Counter,defaultdict
from record import write_atomic,encode,root
ATLAS='https://raw.githubusercontent.com/kiankyars/datacenter-atlas/main/'
RING='https://raw.githubusercontent.com/Ringmast4r/Global-Data-Center-Map/'
def key(s):
    return re.sub('[^a-z0-9]+','',unicodedata.normalize('NFKD',s.lower()).encode('ascii','ignore').decode())
def valid(lat,lon):
    return all(isinstance(x,(int,float)) and math.isfinite(x) for x in (lat,lon)) and abs(lat)<=90 and abs(lon)<=180 and bool(lat or lon)
def stage(status):
    if status in ('operational','partially_operational','Operating'):return 0
    if status in ('under_construction','site_preparation','shell','mep_electrical','commissioning','foundations','civil_works','clearing'):return 1
    if status in ('announced','permitted','proposed','Planned'):return 2
    if status in ('Canceled','cancelled','paused'):return None
    return 3
def build(args):
    out=root/'site/assets/facilities'
    out.mkdir(exist_ok=True)
    def raw(url,cache):
        if args.cache:return (args.cache/cache).read_bytes()
        with urllib.request.urlopen(url,timeout=90) as r:return r.read()
    def get(path):return raw(ATLAS+'verified_construction_core/'+args.release+'/'+path,path)
    manifest=json.loads(get('manifest.json'))
    def checked(path):
        b=get(path)
        if hashlib.sha256(b).hexdigest()!=manifest['files'][path]['sha256']:raise ValueError('Checksum mismatch '+path)
        return b
    projects=list(csv.DictReader(io.StringIO(checked('projects.csv').decode('utf-8-sig'))))
    second=RING+args.revision+'/'
    other=json.loads(raw(second+'datacenters.json','datacenters.json'))
    if len(other)<1000 or len(projects)!=manifest['counts']['projects']:raise ValueError('Incomplete inventory')
    notices={'Atlas-attribution.txt':checked('ATTRIBUTION.txt'),'CDLA.txt':get('CDLA-Permissive-2.0.txt'),
          'Atlas-terms.txt':raw(ATLAS+'DATA_LICENSE.md','atlaslicense'),'Global-map-license.txt':raw(second+'LICENSE','LICENSE')}
    rows=[]
    for r in projects:
        status=r['last_observed_physical_status'];k=stage(status)
        if k is None:continue
        lat,lon=float(r['latitude']),float(r['longitude'])
        if not valid(lat,lon):lat=lon=None
        rows.append(dict(id='a'+r['project_id'],name=r['name'],place=r['country'],owner=r['owner'],operator=r['operator'],
             stage=k,original=status,scope=r['geometry_use_scope'],asOf=r['status_as_of'],lat=lat,lon=lon,
             link=r['status_source_url'],geoLink=r['geometry_source_url'],campus=r['site_id'],source=0))
    cities=json.loads((root/'site/assets/cities.json').read_bytes())
    cc=json.loads(subprocess.check_output(['node','-e',"""const x=new Intl.DisplayNames('en',{type:'region'}),names={}
for(const [s] of require('./site/assets/cities.json')){const c=s.slice(-2);if(/^[A-Z]{2}$/.test(c))names[x.of(c)]=c}
console.log(JSON.stringify(names))"""],cwd=root))
    geo=defaultdict(list)
    for name,lat,lon,city in cities:
        a=name.split(', ')
        geo[(key(a[0]),a[-1])].append((lat,lon))
    us=defaultdict(list)
    state_names={code:title for title,code,*_ in json.load(gzip.open(root/'site/assets/states.bin'))}
    states={key(name):code for code,name in state_names.items()}
    for title,code,x,y,*_ in json.load(gzip.open(root/'site/assets/places.bin')):
        name=re.sub(r' (?:city|town|village|CDP|borough|municipality|urban county|consolidated government)$','',title,flags=re.I)
        us[(key(name),code)].append((y,x,name))
    def city_context(r,place):
        country=cc.get(r['country'])
        city=(r.get('city') or '').strip()
        address=(r.get('address') or '').strip()
        st=(r.get('state') or '').strip()
        state=states.get(key(st),st.upper())
        if country=='US':
            m=re.search(r'(?:^|,)\s*([^,0-9]+),\s*([A-Za-z ]+?)(?:\s+\d{5}(?:-\d{4})?)?(?:,\s*(?:USA|United States(?: of America)?))?$',address,re.I)
            if m:
                candidate=states.get(key(m[2]),m[2].upper())
                if candidate in state_names:city,state=m[1].strip(),candidate
            else:
                m=re.search(r'\b\d{5}(?:-\d{4})?\s+([^,0-9]+?)\s+(?:USA|United States)$',address,re.I)
                if m and city and key(m[1]).startswith(key(city)):city=m[1].strip()
            if state in state_names:
                places=us.get((key(city),state),[])
                if len(places)==1:
                    y,x,name=places[0]
                    return y,x,f'{name}, {state_names[state]}, {r["country"]}'
            return None,None,place
        if not city and address and ',' in address:
            parts=[x.strip() for x in address.split(',')]
            if key(parts[-1])==key(r['country']):city=re.sub(r'^\d{4,6}\s+','',parts[-2])
        if len(key(city))>=3 and country:
            hits=geo.get((key(city),country),[])
            if len(hits)==1:
                y,x=hits[0]
                return y,x,city+', '+r['country']
        return None,None,place
    seen=set();combined=0
    for r in sorted(other,key=lambda x:not x.get('status')):
        status=r.get('status') or 'Status not published';k=stage(status)
        if k is None:continue
        label=(r['name'] or 'Unnamed facility').strip();co=(r['company'] or '').strip()
        place=', '.join(filter(None,[r.get('city'),r.get('state'),r['country']]))
        uid=hashlib.sha256(encode([label,co,place,r.get('address'),status,r.get('city_coords')])).hexdigest()[:20]
        if uid in seen:continue
        seen.add(uid);lat=lon=None
        scope='No verified map location'
        xy=r.get('city_coords') or []
        if k!=3 and len(xy)==2 and valid(*xy) and 17<=xy[0]<=72 and -180<=xy[1]<=-60:
            lat,lon=xy;scope='approximate_project_or_area'
            matches=[a for a in rows if a['source']==0 and a['lat'] is not None and abs(a['lat']-lat)<.006 and abs(a['lon']-lon)<.006 and
                 (key(a['name'])==key(label) or (key(label) and key(label) in key(a['name']) and key(co) and key(co) in key(a['operator'])))]
            if len(matches)==1:
                matches[0]['also']=label+' · '+co+' · '+status;combined+=1;continue
        elif k==3:
            lat,lon,place=city_context(r,place)
            if lat is not None:scope='City center only'
        rows.append(dict(id='g'+uid,name=label,company=co,place=place,lat=lat,lon=lon,stage=k,original=status,scope=scope,source=1))
    if len({r['id'] for r in rows})!=len(rows):raise ValueError('Duplicate identifier')
    for name,b in notices.items():write_atomic(out/name,b)
    write_atomic(out/'index.json',encode(dict(release=args.release,revision=args.revision,merged=combined,rows=rows)))
    print('Public records',len(rows),'cross-listings merged',combined,'mapped by stage',Counter(r['stage'] for r in rows if r['lat'] is not None))
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--cache',type=Path)
    p.add_argument('--release',default='2026-12-09-research-twohundredfourteenth')
    p.add_argument('--revision',default='e50beeea90fe9a1fd44c91f69b6a2cc123489118')
    build(p.parse_args())
