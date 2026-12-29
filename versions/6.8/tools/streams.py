"""Public observations for the 15-minute VM cycle. Never used as outcomes."""
import argparse,json,os,time,ssl,socket,struct,urllib.request,urllib.parse,math
from concurrent.futures import ThreadPoolExecutor
from record import encode,stamp,root,Path,write_atomic
HERE=Path(__file__).resolve().parent
FEEDS=json.loads((HERE/'streams.json').read_bytes())
BIKES='https://gbfs.lyft.com/gbfs/1.1/bkn/en/station_information.json'
def fetch(url):
    req=urllib.request.Request(url,headers={'User-Agent':'Omniscope/6.8 public observation dashboard','Accept':'application/json'})
    with urllib.request.urlopen(req,timeout=12) as res:
        body=res.read(24500001)
        if len(body)>24500000:raise ValueError('Oversized response')
        return json.loads(body)
def hsl():
    # MQTT 3.1.1, clean session, read-only QoS 0 journey position subscription.
    def string(s):return struct.pack('!H',len(s))+s
    host='mqtt.hsl.fi'
    with socket.create_connection((host,8883),timeout=6) as sock,ssl.create_default_context().wrap_socket(sock,server_hostname=host) as conn:
        def exact(n):
            b=b''
            while len(b)<n:
                part=conn.recv(n-len(b))
                if not part:raise EOFError()
                b+=part
            return b
        def read():
            typ=exact(1)[0]>>4;n=0
            for i in range(4):
                b=exact(1)[0];n+=(b&127)<<(7*i)
                if b<128 and n<=1048576:return typ,exact(n)
            raise ValueError()
        def send(tag,b):
            if len(b)>127:raise ValueError()
            conn.sendall(bytes([tag,len(b)])+b)
        send(16,string(b'MQTT')+bytes([4,2,0,30])+string(b'age'+os.urandom(7).hex().encode()))
        if read()!=(2,b'\x00\x00'):raise ValueError()
        send(130,b'\x00\x01'+string(b'/hfp/v2/journey/ongoing/vp/#')+b'\x00')
        stop=time.monotonic()+5;vehicles={}
        while time.monotonic()<stop:
            try:tag,b=read()
            except socket.timeout:break
            if tag==9 and b[-1]==128:raise ValueError()
            if tag!=3:continue
            v=json.loads(b[2+int.from_bytes(b[:2],'big'):]).get('VP') or {}
            if v.get('veh') and v.get('lat') and v.get('long'):vehicles[(v.get('oper'),v['veh'])]=v
        send(224,b'')
        if not vehicles:raise ValueError()
        return list(vehicles.values())
def ts(value):
    if not value:return None
    try:return int(value)
    except (TypeError,ValueError):return stamp(str(value))
def amount(v):
    a=float(v)
    if not math.isfinite(a) or a<=0:raise ValueError()
    return f'{a:,.2f}'
def parse(fmt,d):
    rows=[];asof=None
    def row(a,b='',t=None,url='',point=None):
        if not a:raise ValueError('Missing label')
        if point and not (-90<=float(point[0])<=90 and -180<=float(point[1])<=180):point=None
        rows.append([str(a),str(b),ts(t),url if url and url.startswith('https://') else '',point])
    if fmt=='gtfs':
        asof=ts(d['header']['timestamp'])
        for e in d['entity']:
            a=e.get('alert')
            if not a:continue
            texts=a.get('header_text',a.get('headerText',{})).get('translation',[])
            if not texts:continue
            title=next((x['text'] for x in texts if x.get('language') in ('en','en-US')),texts[0]['text'])
            routes=sorted({r.get('route_id') or r.get('routeId') for r in a.get('informed_entity',a.get('informedEntity',[])) if r.get('route_id') or r.get('routeId')})
            periods=a.get('active_period',a.get('activePeriod',[]))
            state='Notice'
            if periods and asof:
                if any((ts(p.get('start')) or 0)<=asof<(ts(p.get('end')) or math.inf) for p in periods):state='In effect at snapshot'
                elif any((ts(p.get('start')) or 0)>asof for p in periods):state='Scheduled'
                else:state='Past'
            row(title,state+' · '+(', '.join(routes) or 'Network notice'),asof)
        if d['entity'] and not rows:raise ValueError()
    elif fmt=='tfl':
        for e in d:
            statuses=e['lineStatuses']
            issue=' · '.join(dict.fromkeys(s.get('statusSeverityDescription') or {4:'Planned closure',5:'Partial closure',20:'Closed'}.get(s['statusSeverity'],'Unknown') for s in statuses))
            row(e['name'],issue or 'No status')
    elif fmt=='gbfs':
        places={p['station_id']:p for p in fetch(BIKES)['data']['stations']}
        asof=ts(d.get('last_updated'))
        for e in d['data']['stations']:
            p=places.get(e['station_id'],{})
            row(p.get('name') or e['station_id'],str(e['num_bikes_available'])+' bikes · '+str(e['num_docks_available'])+' docks',e.get('last_reported'),point=[p['lat'],p['lon']] if p else None)
    elif fmt=='hsl':
        for v in d:row('Line '+str(v.get('desi') or v.get('route') or '—'),v.get('dir') or 'Journey',v['tst'],point=[v['lat'],v['long']])
    elif fmt=='outbreak':
        asof=ts(d['generated_at'])
        for c in d['clusters']:
            row(c.get('disease_canonical') or c.get('disease_guess') or c.get('syndrome_guess') or 'Unclassified',
                'Unverified · WHO region '+(c.get('who_region') or 'unspecified')+' · '+str(c.get('hit_count','—'))+' signals',c.get('last_seen'))
    elif fmt=='qc':
        for e in d['rows']:
            row(e['name'],str(e.get('region',''))+' · stretcher occupancy '+(str(e['occPct'])+'%' if e.get('occPct') is not None else 'unknown'),e.get('ts') or d.get('updatedAt'))
    elif fmt=='inc':
        for e in d['data']:
            row(e.get('cable_name') or 'Cable signal',str(e['status'])+' · '+str(e['alert_type']),e.get('detected_at_utc'),e.get('url'))
    elif fmt=='quake':
        for e in d['features']:
            p=e['properties'];x,y=e['geometry']['coordinates'][:2]
            row('M '+str(p['mag'])+' · '+p['flynn_region'],'EMSC · may overlap USGS',p['time'],point=[y,x])
    elif fmt=='hn':
        for e in d['hits']:row(e['title'],'Hacker News · community submission',e['created_at'],'https://news.ycombinator.com/item?id='+str(int(e['objectID'])))
    elif fmt=='openf':
        for e in d:row(e['session_name'],e['location']+' · '+e['country_name']+(' · canceled' if e.get('is_cancelled') else ''),e['date_start'])
    elif fmt=='coin':
        x=d['data']['coin'];asof=ts(x['priceAt']);row(x['symbol']+' / USD',amount(x['price']),asof,x.get('coinrankingUrl'))
    elif fmt=='cp':
        asof=ts(d['last_updated']);row(d['symbol']+' / USD',amount(d['quotes']['USD']['price']),asof)
    elif fmt=='cb':
        x=d['data'];row(x['base']+' / '+x['currency'],amount(x['amount']))
    elif fmt=='bin':
        asof=int(d['closeTime'])//1000;row(d['symbol'],amount(d['lastPrice'])+' USDT · '+str(d['priceChangePercent'])+'% over 24h',asof)
    elif fmt=='cc':
        asof=ts(d['timestamp']);row('BTC / JPY',amount(d['last']),asof)
    elif fmt=='owm':
        asof=ts(d['dt']);row('Gallatin, TN',str(d['main']['temp'])+' °F · '+d['weather'][0]['description'],asof)
    elif fmt=='wapi':
        for e in d['forecast']['forecastday']:
            row('Gallatin, TN · '+e['date'],str(e['day']['mintemp_f'])+' – '+str(e['day']['maxtemp_f'])+' °F · '+e['day']['condition']['text'])
    elif fmt=='fx':
        asof=ts(d['timestamp'])
        for code,v in sorted(d['rates'].items()):row(d['base']+' / '+code,v,asof)
    else:raise ValueError()
    if not rows and fmt not in ('gtfs','outbreak','inc','quake'):raise ValueError()
    return asof,rows
KEYED={
    'owm':('Weather','OpenWeather · Gallatin','OPENWEATHER_API_KEY','https://api.openweathermap.org/data/2.5/weather?lat=36.388&lon=-86.447&units=imperial&appid=','https://openweathermap.org/'),
    'wapi':('Weather','WeatherAPI · Gallatin','WEATHERAPI_KEY','https://api.weatherapi.com/v1/forecast.json?q=36.388,-86.447&days=3&key=','https://www.weatherapi.com/'),
    'fx':('Markets','ExchangeRatesAPI','EXCHANGERATES_API_KEY','https://api.exchangeratesapi.io/v1/latest?access_key=','https://exchangeratesapi.io/')}
def run(site,preview=False):
    p=site/'foresight/streams.json';p.parent.mkdir(exist_ok=True)
    prior=json.loads(p.read_bytes()) if p.exists() and not preview else {}
    sources=FEEDS+[(k,g,n,k,public) for k,(g,n,env,base,public) in KEYED.items()]
    archive=json.loads((HERE/'stream-preview.json').resolve().read_bytes()) if preview else {}
    now=int(time.time())
    def load(spec):
        key,group,name,fmt,url=spec
        base=dict(group=group,name=name,url=url,state='Awaiting collection',last=None,at=None,rows=[])
        old=prior.get(key,{})
        if key in KEYED and not os.getenv(KEYED[key][2]):return key,dict(base,state='Key required')
        if key=='outbreak' and os.getenv('AGE_ENCLAI_NC')!='1':return key,dict(base,state='Noncommercial opt-in')
        if preview:return key,{**base,**archive.get(key,{})}
        if key=='fx' and old.get('checked') and 0<=now-old['checked']<86400:return key,old
        try:
            if key in KEYED:
                g,n,env,prefix,_=KEYED[key];url=prefix+urllib.parse.quote(os.environ[env],safe='')
            d=hsl() if fmt=='hsl' else fetch(url)
            if fmt=='outbreak':
                seen=set()
                while d.get('next_cursor'):
                    cursor=d['next_cursor']
                    if cursor in seen or len(seen)>100:raise ValueError()
                    seen.add(cursor);more=fetch(url+'&'+urllib.parse.urlencode({'cursor':cursor}))
                    d['clusters'].extend(more['clusters']);d['next_cursor']=more.get('next_cursor')
                if d.get('eligible_total',len(d['clusters']))!=len(d['clusters']):raise ValueError()
            at,rows=parse(fmt,d)
            result=dict(base,state='Snapshot' if rows else 'No notices',checked=now,last=now,at=at,rows=rows)
            if len(encode(result))>12000000:raise ValueError()
            return key,result
        except Exception as ex:
            # Never include full URLs, error messages or credentials in the export.
            return key,{**base,**old,'checked':now,'state':'Unavailable','error':type(ex).__name__}
    with ThreadPoolExecutor(max_workers=6) as pool:out=dict(pool.map(load,sources))
    write_atomic(p,encode(out))
    print(len(out),'source entries,',sum(len(a['rows']) for a in out.values()),'records')
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--site',type=Path,default=root/'site')
    parser.add_argument('--snapshot',action='store_true')
    a=parser.parse_args();run(a.site,a.snapshot)
