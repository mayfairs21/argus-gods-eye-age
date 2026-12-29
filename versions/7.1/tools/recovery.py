"""Build a 30-day public recovery view from verified History parts (offline)."""
import argparse, collections, gzip, json, re
from pathlib import Path
from counties import lookup, key as county_key
from record import digest, encode, write_atomic, root, day

def build(site):
    src=site/'history'
    dest=site/'recovery'
    dest.mkdir(exist_ok=True)
    idx=json.loads((src/'index.json').read_bytes())
    end=idx['created']
    start=end-30*86400
    states={a[1] for a in json.load(gzip.open(site/'assets/states.bin'))}
    _,aliases=lookup(site,states)
    tracks=collections.defaultdict(list)
    power=collections.defaultdict(lambda:collections.defaultdict(list))
    scans=set()
    reports=[]
    areas=[]
    for d in idx['days']:
        if d['day']<day(start):continue
        for kind,part in zip(d['partKinds'],d['parts'],strict=True):
            if kind not in ['power_outage','storm_track','weather_alert','storm_report']:continue
            blob=(src/part).read_bytes()
            if part!=digest(blob)+'.gz':raise ValueError('History hash mismatch '+part)
            for e in json.loads(gzip.decompress(blob)):
                ts=int(e['ts'])
                if not start<=ts<=end:continue
                p=e['props']
                pt=[e['lon'],e['lat']]
                if kind=='power_outage':
                    m=re.search(r'massoutage-(\d{5})-',e['id'])
                    if not m or p.get('customers_out') is None:continue
                    fips=m[1]
                    scans.add(ts)
                    power[fips[:2]][fips].append([ts,p['customers_out'],p.get('customers_tracked')])
                elif kind=='storm_track' and None not in pt:
                    tracks[p['event_id']].append([ts,pt,e['title']])
                elif kind=='storm_report' and None not in pt and re.search('FLOOD|TORNADO|HURRICANE|TROPICAL STORM',p['typetext'],re.I):
                    reports.append(dict(type='Feature',geometry=dict(type='Point',coordinates=pt),
                        properties=dict(kind='report',county=aliases.get((p.get('state'),county_key(p.get('county') or ''))),name=e['title'],time=ts,source=e['source'],note=p.get('remark') or '',url=e.get('url'))))
                elif kind=='weather_alert' and e.get('geom') and 'flood' in p['event'].lower():
                    areas.append(dict(type='Feature',geometry=e['geom'],properties=dict(kind='warning',name=e['title'],time=ts,
                        source=e['source'],note='Bulletin area • expires '+str(p['expires']),url=e.get('url'))))
    features=reports+areas
    for key,path in tracks.items():
        path.sort()
        for i, (ts,pt,name) in enumerate(path):
            if not i or abs(path[i-1][1][0]-pt[0])>180:continue
            features.append(dict(type='Feature',geometry=dict(type='LineString',coordinates=[path[i-1][1],pt]),
                properties=dict(kind='track',name=name,source='NASA EONET',time=ts,note='Observed fixes • '+key)))
    def save(obj,stem):
        raw=gzip.compress(encode(obj),compresslevel=4,mtime=0)
        if len(raw)>24_000_000:raise ValueError('Recovery shard exceeds static file limit')
        name=stem+'.bin'
        if not (dest/name).exists() or (dest/name).read_bytes()!=raw:write_atomic(dest/name,raw)
        return name
    files={k:save(v,'power-'+k) for k,v in power.items()}
    if not (dest/'places.bin').exists():
        places=[[name,st,x,y] for name,st,x,y,_,_ in json.load(gzip.open(site/'assets/places.bin'))]
        save(places,'places')
    meta=dict(asOf=end,start=start,power=files,scans=sorted(scans),features=save(features,'hazards'))
    write_atomic(dest/'index.json',encode(meta))
    print('Recovery:',len(features),'hazard features,',sum(len(a) for a in power.values()),'counties with power readings')
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--site',type=Path,default=root/'site')
    build(parser.parse_args().site)
