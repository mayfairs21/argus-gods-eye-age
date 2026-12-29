"""Omniscope history recorder. Run once per cycle. No deployment or data pruning."""
import argparse, collections, datetime as dt, gzip, hashlib, json, os, pathlib, sqlite3, time, urllib.request
from urllib.parse import urljoin,urlsplit
Path=pathlib.Path
root=Path(__file__).resolve().parents[1]
UTC=dt.timezone.utc
def stamp(t):return int(dt.datetime.fromisoformat(t.replace('Z','+00:00')).timestamp())
def day(t):return dt.datetime.fromtimestamp(t,UTC).date().isoformat()
def encode(d):return json.dumps(d,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False).encode()
def digest(b):return hashlib.sha256(b).hexdigest()
Q='https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_month.geojson'
L='https://mesonet.agron.iastate.edu/geojson/lsr.geojson'
N='https://api.weather.gov/alerts/active?status=actual'
T='https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items?f=json&state_code=47&parameter_code=00065&limit=1000'
E='https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=30'
def download(url):
    orig=urlsplit(url).netloc
    seen=set(); data=None
    while url:
        if url in seen or urlsplit(url).netloc!=orig or urlsplit(url).scheme!='https':raise ValueError('bad page')
        seen.add(url)
        with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Omniscope history recorder'}),timeout=35) as res:
            page=json.load(res)
        if not data:data=page
        else:data['features'].extend(page['features'])
        link=next((x['href'] for x in page.get('links',[]) if x.get('rel')=='next'),None) or (page.get('pagination') or {}).get('next')
        url=urljoin(url,link) if link else None
    if isinstance(data.get('numberMatched'),int) and len(data['features'])!=data['numberMatched']:raise ValueError('count mismatch')
    return data
def lsr_url(a,b):
    iso=lambda t:dt.datetime.fromtimestamp(t,UTC).strftime('%Y-%m-%dT%H:%MZ')
    return L+'?sts='+iso(a)+'&ets='+iso(b)
def lsr_range(a,b):
    f=download(lsr_url(a,b))['features']
    if len(f)>=10000:
        m=(a+b)//120*60
        if m<=a or m>=b:raise ValueError('unresolved provider cap')
        yield from lsr_range(a,m);yield from lsr_range(m,b)
    else:yield from f
def event(key,src,cat,ts,pt,title,props,url='',severity=2,geom=None):
    xy=pt or [None,None]
    r=dict(id='hist-'+cat+'-'+str(key),source=src,category=cat,ts=ts,lon=xy[0],lat=xy[1],title=title,props=props,url=url,severity=severity)
    if geom:r['geom']=geom
    return r
def parse(name,d,geo):
    if name=='quakes':
        if len(d['features'])!=d['metadata']['count']:raise ValueError('USGS count mismatch')
        for f in d['features']:
            p=f['properties'];x=f['geometry']['coordinates']
            if p['type']!='earthquake':continue
            yield event(f['id'],'USGS','earthquake',p['time']/1000,x,p['title'],dict(magnitude=p['mag'],depth_km=x[2],status=p['status'],updated=p['updated'],source_id=f['id']),p['url'],min(10,max(1,round((p['mag'] or 0)*1.45))))
    if name=='lsr':
        for f in d:
            p=f['properties'];ts=stamp(p['valid']);kind=p['typetext'];mag=p.get('magnitude')
            title=kind.title()+(' · '+str(mag)+' '+(p.get('unit') or '') if mag else '')+' · '+str(p.get('city') or p.get('county'))+', '+str(p['state'])
            ident=digest(encode(p))
            url='https://mesonet.agron.iastate.edu/wx/afos/p.php?pil='+p['product_id'] if p.get('product_id') else L
            yield event(ident,'NWS via IEM','storm_report',ts,f['geometry']['coordinates'],title,p,url,8 if kind in ('TORNADO','FLASH FLOOD') else 4)
    if name=='nws':
        for f in d['features']:
            p=f['properties'];g=f.get('geometry')
            if p['status']!='Actual':continue
            pt=None
            if g and g['type'] in ('Polygon','MultiPolygon'):
                r=(g['coordinates'][0] if g['type']=='Polygon' else g['coordinates'][0][0])[:-1]
                pt=[sum(x[i] for x in r)/len(r) for i in (0,1)]
            else:
                for code in (p.get('geocode') or {}).get('UGC',[]):
                    pt=geo.get('zones',{}).get(code)
                    if pt:break
                if not pt:
                    for code in (p.get('geocode') or {}).get('SAME',[]):
                        pt=geo['counties'].get(code[-5:])
                        if pt:break
            details={k:p.get(k) for k in ['event','sent','expires','areaDesc','messageType','severity','description','instruction','geocode']}
            details['position']='polygon' if g else 'area reference only' if pt else 'unlocated'
            yield event(p['id'],'NWS','weather_alert',stamp(p['sent']),pt,p['event']+' · '+p['areaDesc'],details,f['id'],{'Severe':8,'Extreme':10,'Moderate':5}.get(p['severity'],2),g)
    if name=='tn':
        for f in d['features']:
            p=f['properties'];sid=p['monitoring_location_id'];ts=stamp(p['time'])
            yield event(sid+'-'+str(ts),'USGS Water','river_height',ts,f['geometry']['coordinates'],str(p['value'])+' '+str(p['unit_of_measure'])+' · '+geo.get('stations',{}).get(sid,sid),p,'https://waterdata.usgs.gov/monitoring-location/'+sid.removeprefix('USGS-')+'/')
    if name=='eonet':
        for e in d['events']:
            for g in e['geometry']:
                if g['type']!='Point':continue
                ts=stamp(g['date'])
                yield event(e['id']+'-'+str(ts)+'-'+digest(encode(g['coordinates']))[:10],'NASA EONET','storm_track' if e['categories'][0]['id']=='severeStorms' else 'natural_event',ts,g['coordinates'],e['title'],dict(event_id=e['id'],type=e['categories'][0]['title'],observation=g),e['link'],5)
    if name in ('power-outages','lightning'):
        for r in d['events']:
            ts=d['generated'];pr=dict(r.get('props') or {})
            if name=='lightning':
                # GOES GLM file end in year, ordinal day, hour, minute and second.
                import re
                m=re.search(r'_e(\d{13})',r['id'])
                if not m:raise ValueError('missing GLM file time')
                ts=int(dt.datetime.strptime(m[1],'%Y%j%H%M%S').replace(tzinfo=UTC).timestamp())
                pr['time_basis']='GLM granule end'
            else:
                pr.update(time_basis='snapshot time, not outage onset',position='county reference only')
            yield event(r['id']+'-'+str(ts),('NOAA GOES GLM' if name=='lightning' else 'MassOutage'),r['category'],ts,[r.get('lon'),r.get('lat')],r['title'],pr,'https://www.star.nesdis.noaa.gov/GOES/' if name=='lightning' else 'https://massoutage.com/',r['severity'])
def write_atomic(p,b):
    tmp=p.with_suffix(p.suffix+'.part')
    tmp.write_bytes(b);os.replace(tmp,p)
def open_db(path):
    path.parent.mkdir(parents=True,exist_ok=True)
    db=sqlite3.connect(path,timeout=60)
    db.executescript("""CREATE TABLE IF NOT EXISTS observations(id TEXT PRIMARY KEY, ts REAL, day TEXT, kind TEXT, payload BLOB);
    CREATE INDEX IF NOT EXISTS calendar ON observations(day,ts,id);
    CREATE TABLE IF NOT EXISTS coverage(kind TEXT, day TEXT, PRIMARY KEY(kind,day));
    CREATE TABLE IF NOT EXISTS runs(ts INTEGER,source TEXT,received INTEGER,status TEXT);
    CREATE TABLE IF NOT EXISTS revisions(id TEXT, changed INTEGER, payload BLOB);""")
    return db
def store(db,rows,clock):
    total=0
    for r in rows:
        b=encode(r);old=db.execute('select payload from observations where id=?',(r['id'],)).fetchone()
        total+=1
        if old and old[0]==b:continue
        if old:db.execute('insert into revisions values(?,?,?)',(r['id'],clock,old[0]))
        db.execute('replace into observations values(?,?,?,?,?)',(r['id'],r['ts'],day(r['ts']),r['category'],b))
    return total
def restore(db,out):
    p=out/'index.json'
    if not p.exists():return
    idx=json.loads(p.read_bytes())
    with db:
        for d in idx['days']:
            n=0
            for f in d['parts']:
                b=(out/f).read_bytes()
                if digest(b)+'.gz'!=f:raise ValueError('corrupt seed')
                n+=store(db,json.loads(gzip.decompress(b)),idx['created'])
            if n!=d['count']:raise ValueError('incomplete seed')
            for k in d['coverage']:db.execute('insert or ignore into coverage values (?,?)',(k,d['day']))
        for name,r in idx['health'].items():db.execute('insert into runs values(?,?,?,?)',(r['at'],name,r['rows'],r['status']))
def publish(db,out,clock):
    out.mkdir(parents=True,exist_ok=True)
    days=[];health={}
    for ts,name,n,status in db.execute('select * from runs order by rowid'):health[name]=dict(at=ts,rows=n,status=status)
    for date, in db.execute('select day from observations union select day from coverage order by day'):
        counts=collections.Counter();parts=[];items=[];size=0;partKinds=[];current=None
        def flush():
            if not items:return
            b=gzip.compress(b'['+b','.join(items)+b']',compresslevel=4,mtime=0)
            name=digest(b)+'.gz'
            if not (out/name).exists() or digest((out/name).read_bytes())!=name[:-3]:write_atomic(out/name,b)
            parts.append(name);partKinds.append(current);items.clear()
        for kind,payload in db.execute('select kind,payload from observations where day=? order by kind,ts,id',(date,)):
            if current!=kind:flush();current=kind;size=0
            if len(payload)>8000000:raise ValueError('oversized individual observation')
            if size+len(payload)>8000000:flush();size=0
            counts[kind]+=1;size+=len(payload)+1;items.append(payload)
        flush()
        days.append(dict(day=date,parts=parts,partKinds=partKinds,counts=counts,count=sum(counts.values()),coverage=[x[0] for x in db.execute('select kind from coverage where day=? order by kind',(date,))]))
    idx=dict(format=1,created=clock,days=days,health=health,count=db.execute('select count(*) from observations').fetchone()[0])
    write_atomic(out/'index.json',encode(idx))
    print('Published',idx['count'],'reports across',len(days),'UTC dates')
    return idx
def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--state',type=Path,default=root/'state/history.sqlite3')
    ap.add_argument('--site',type=Path,default=root/'site')
    ap.add_argument('--data',type=Path,help='staged Omniscope data directory with outage and GLM snapshots')
    ap.add_argument('--seed',type=Path,help='offline backfill inputs')
    ap.add_argument('--publish-only',action='store_true')
    args=ap.parse_args();out=args.site/'history'
    db=open_db(args.state)
    if not db.execute('select count(*) from observations').fetchone()[0]:restore(db,out)
    geo=json.loads((args.site/'assets/geocodes.json').read_bytes())
    clock=int(time.time())
    failures=[]
    sources={'quakes':Q,'lsr':L,'nws':N,'tn':T,'eonet':E}
    if args.data:sources.update({'power-outages':None,'lightning':None})
    if not args.publish_only:
        for name,url in sources.items():
            try:
                a=b=None
                if url is None:
                    d=json.loads((args.data/(name+'.json')).read_bytes())
                elif name=='lsr':
                    if args.seed:
                        a=stamp('2026-11-28T00:00Z');b=stamp('2026-12-28T17:00Z');d=[]
                        for t in range(a,b,172800):
                            features=json.loads((args.seed/('lsr-'+day(t))).read_bytes())['features']
                            if len(features)>=10000:raise ValueError('incomplete source')
                            d.extend(features)
                    else:
                        last=db.execute("select max(ts) from runs where source='lsr' and status='ok'").fetchone()[0]
                        b=clock//60*60;a=((last-172800) if last else (b-30*86400))//60*60
                        d=list(lsr_range(a,b))
                else:d=json.loads((args.seed/name).read_bytes()) if args.seed else download(url)
                if name=='nws':
                    from services import phones
                    folder=args.site/'foresight'
                    folder.mkdir(exist_ok=True)
                    notices=list(phones(parse('nws',d,geo),geo,clock))
                    write_atomic(folder/'notices.json',encode(dict(at=clock,rows=notices)))
                if name=='quakes':b=d['metadata']['generated']//1000;a=b-30*86400
                with db:
                    n=store(db,parse(name,d,geo),clock)
                    if a is not None:
                        for t in range((a+86399)//86400*86400,b//86400*86400,86400):
                            db.execute('insert or ignore into coverage values (?,?)',('earthquake' if name=='quakes' else 'storm_report',day(t)))
                    db.execute('insert into runs values(?,?,?,?)',(clock,name,n,'ok'))
                print(name,n,flush=True)
            except Exception as ex:
                print(name,'failed',str(ex)[:130],flush=True)
                with db:db.execute('insert into runs values(?,?,?,?)',(clock,name,0,'failed'))
                failures.append(name)
    if not db.execute('select count(*) from observations').fetchone()[0]:raise SystemExit('No history available')
    publish(db,out,clock);db.close()
    if failures:raise SystemExit('Retained prior observations for unavailable sources: '+', '.join(failures))
if __name__=='__main__':main()
