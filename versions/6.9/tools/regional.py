"""Regional screening and forward verification. No individual locations in output."""
import json,re,math
from collections import defaultdict,Counter
from classify import classify
from record import encode,stamp
D=86400
# A channel is a pressure reading on [0,1]. Missing channels are unknown.
DOMAINS={
 'International military actions and tensions':(['incidents','tension'],[7,30]),
 'Flood':(['floodAlerts','rainfall','riverStage','soilSaturation'],[1,3]),
 'Wildfire':(['fireAlerts','thermal','drought','wind'],[1,3]),
 'Storm':(['stormAlerts','wind','rainfall'],[1,3]),
 'Humanitarian':(['drought','displacement','foodPrices','severeAlerts'],[7,30]),
 'Economy':(['currency','inflation','commodities','marketNews','economicShock'],[7,30]),
 'Grid':(['outages','demand','temperature'],[1,3]),
 'Supply':(['portCongestion','shippingDelays','stormAlerts','tradeNews'],[1,7]),
 'Health':(['localBulletins','caseGrowth','environment'],[7,30])}
def cell(lat,lon):
    return f'{min(8,int((lat+90)//20))}.{min(17,int((lon+180)//20))}'
def score(values):
    return round(100*(.6*max(values)+.4*sum(values)/len(values)))
def analogs(rows,days):
    # One origin per non-overlapping forecast period. Rows arrive newest first.
    last=None;hits=n=0
    for issued,initial,actual in rows:
        if last is not None and last-issued<days*D:continue
        n+=1;hits+=int(actual-initial>=10);last=issued
        if n==120:break
    return dict(samples=n,hits=hits,p=round((hits+1)/(n+2),6) if min(hits,n-hits)>=3 and n>=20 else None)

def regional(inputs,t,db,extra):
    signals=defaultdict(dict);health={};seismic=[];buckets=defaultdict(Counter)
    def put(c,key,value,source,at,text):
        signals[c][key]=[round(max(0,min(1,value)),3),source,at,text]
    def feed(key,age=2):
        f=inputs/(key+'.json')
        if not f.exists():health[key]=None;return []
        data=json.loads(f.read_bytes());g=data['generated'];health[key]=g
        if not 0<=t-g<=age*D:return []
        return data.get('events',data.get('rows',data.get('items',[])))
    def grouped(key,days):
        for e in feed(key):
            a,b=e.get('lat'),e.get('lon')
            if a is None or b is None or not (-90<=a<=90 and -180<=b<=180):continue
            at=e.get('ts') or health[key]
            if 0<=t-at<=days*D:yield cell(a,b),e,at
    def tally(key,c,at,n=1):
        a=buckets[c];a[key]+=n;a[key+'At']=max(a[key+'At'],at)
    for c,e,at in grouped('coverage-impacts',45):
        k=e['category']
        if k=='gdacs_eq':continue
        f={'gdacs_fl':'floodAlerts','gdacs_wf':'fireAlerts','gdacs_tc':'stormAlerts','gdacs_dr':'drought'}.get(k)
        if not f or (f!='drought' and t-at>7*D):continue
        tally(f,c,at)
        if e['props'].get('alertlevel') in ('Orange','Red'):tally('severeAlerts',c,at)
    for c,e,at in grouped('firms',2):
        acquired=stamp(e['props']['acq_date']+'T00:00Z')
        if 0<=t-acquired<=2*D:tally('thermal',c,acquired)
    for c,e,at in grouped('power-outages',1):tally('outages',c,at,e['props']['customers_out'])
    # Broad advisories must not drive local predictions or reuse legacy geocodes.
    for c,e,at in grouped('disease',30):
        if (e.get('props') or {}).get('geo_precision')=='verified_locality':tally('localBulletins',c,at)
    seen=set();routing=Counter()
    for c,e,at in grouped('gdelt',1):
        category=classify(e)[0];routing[category]+=1
        if category!='international_military':continue
        loc=e['props'].get('event_location') or {}
        if not isinstance(loc,dict) or loc.get('verified') is not True or not loc.get('name') or not str(loc.get('source_url','')).startswith('https://'):continue
        a,b=loc.get('lat'),loc.get('lon')
        if not all(type(x) in (int,float) for x in (a,b)) or not (-90<=a<=90 and -180<=b<=180 and (a or b)):continue
        c=cell(a,b)
        url=e['props'].get('url')
        if url and (c,url) not in seen:seen.add((c,url));tally('tension',c,at)
    # Explicitly identified market headlines only. No attempt to assign unlabeled news.
    lookup=[('United States|U[.]S[.]?|US|Fed|Wall Street',39,-97),('China|Chinese|yuan',35,105),('Japan|Japanese|yen',36,139),('Germany|German|eurozone',51,10),('India|Indian',22,78),('Britain|UK|British',52,-1),('Brazil',-15,-48),('Canada|Canadian',45,-76),('Mexico|Mexican',19,-99),('Australia|Australian',-35,149),('South Korea',37,127),('France|French',48,2)]
    for e in feed('economy'):
        title=e['title']
        if not 0<=t-e['ts']<3*D:continue
        for term,lat,lon in lookup:
            if re.search(r'\b(?:'+term+r')\b',title):
                if re.search('inflation|currency|rates?|decline|recession|slump|drop|tariff|debt|falls?|crisis',title,re.I):tally('marketNews',cell(lat,lon),e['ts'])
                if re.search(r'\b(?:freight|shipping|ports?|trade|tariffs?|exports?|imports?)\b',title,re.I):tally('tradeNews',cell(lat,lon),e['ts'])
    for c,a in buckets.items():
        for key,n in a.items():
            if key.endswith('At'):continue
            source,cap,unit={
            'thermal':('NASA FIRMS',100,'thermal detections, including possible non-fire heat'),
            'localBulletins':('Omniscope disease feeds',5,'bulletins in 30 days, not patient counts'),
            'outages':('MassOutage',50000,'customers out in snapshot'),
            'tension':('GDELT 2.0',300,'distinct international military news URLs in snapshot'),
            'marketNews':('Omniscope economy',8,'keyword headlines at market reference point'),
            'tradeNews':('Omniscope economy',5,'trade headlines at market reference point')
            }.get(key,('GDACS',4,'listed events'))
            put(c,key,math.log1p(n)/math.log1p(cap),source,a[key+'At'],f'{n:,} {unit}')
    incidents=[]
    for e in feed('conflict'):
        category=classify(e)[0];routing[category]+=1
        if category=='international_military':incidents.append(e)
    if incidents:
        last=max(e['ts'] for e in incidents);health['last UCDP event']=last
        if 0<=t-last<=7*D:
            pairs=defaultdict(lambda:[0,0])
            for e in incidents:
                if 0<=last-e['ts']<14*D:pairs[cell(e['lat'],e['lon'])][int((last-e['ts'])//(7*D))]+=1
            for c,(n,b) in pairs.items():put(c,'incidents',n/(n+b+5),'UCDP Candidate · CC BY 4.0',last,f'{b} → {n} events in successive weeks')
    if extra:
        for r in json.loads(extra.read_bytes()):
            a,b=r['lat'],r['lon'];key=r['channel'];v=r['value']
            if not (-90<=a<=90 and -180<=b<=180 and 0<=v<=1 and r['source'] and r['note']):raise ValueError('Invalid regional signal')
            if not r['asof']<=t<r['expires']:continue
            c=cell(a,b)
            if key in ('aftershockProbability','longTermHazard'):
                seismic.append([c,key,v,r['source'],r['asof'],r['expires'],r['note']]);continue
            if key=='bulletins':continue  # legacy broad notices cannot enter local scoring
            if key not in {k for keys,h in DOMAINS.values() for k in keys}:raise ValueError('Unknown channel '+key)
            put(c,key,v,r['source'],r['asof'],r['note'])
    db.execute('''CREATE TABLE IF NOT EXISTS outlooks(issued INTEGER, cell TEXT, domain TEXT, days INTEGER, channels TEXT, initial INTEGER, projection INTEGER, actual INTEGER, checked INTEGER, PRIMARY KEY(issued,cell,domain,days))''')
    db.executescript('''CREATE INDEX IF NOT EXISTS past ON outlooks(cell,domain,days,channels,issued DESC);
    CREATE TABLE IF NOT EXISTS chance(issued INTEGER,cell TEXT,domain TEXT,days INTEGER,p REAL,n INTEGER,PRIMARY KEY(issued,cell,domain,days));''')
    previous=db.execute('select issued,data from cycles where issued<=? order by issued desc limit 1',(t-86400,)).fetchone()
    if not previous:previous=db.execute('select issued,data from cycles order by issued desc limit 1').fetchone()
    prev=json.loads(previous[1]) if previous else {}
    cells={}
    for c,items in signals.items():
        results={}
        for domain,(keys,days) in DOMAINS.items():
            channels=[k for k in keys if k in items]
            if not channels:continue
            value=score([items[k][0] for k in channels])
            old=prev.get(c,{}).get('risk',{}).get(domain)
            change=value-old['value'] if old and old['channels']==channels else None
            future=[];probabilities=[]
            for days_out in days:
                # Damp very short differences, decay momentum toward persistence.
                drift=0 if change is None else max(-15,min(15,change))*min(1,(t-previous[0])/D)
                prediction=max(0,min(100,round(value+drift/(1+days_out/7))))
                future.append(prediction)
                rows=db.execute('''select issued, initial, actual from outlooks where cell=? and domain=? and days=? and channels=?
                and checked<? and abs(initial-?)<=15 order by issued desc''',(c,domain,days_out,','.join(channels),t,value))
                estimate=analogs(rows,days_out)
                probabilities.append(estimate)
                if estimate['p'] is not None:
                    db.execute('insert into chance values(?,?,?,?,?,?)',(t,c,domain,days_out,estimate['p'],estimate['samples']))
                db.execute('insert or ignore into outlooks values(?,?,?,?,?,?,?,null,null)',(t,c,domain,days_out,','.join(channels),value,prediction))
            results[domain]=dict(value=value,change=change,channels=channels,future=future,probabilities=probabilities)
        cells[c]=dict(signals=items,risk=results)
    db.execute('insert into cycles values(?,?)',(t,encode(cells)))
    for issued,c,domain,days,channels in db.execute('select issued,cell,domain,days,channels from outlooks where actual is null and ?-issued-days*86400 between 0 and 3600',(t,)).fetchall():
        item=cells.get(c,{}).get('risk',{}).get(domain)
        if item and ','.join(item['channels'])==channels:
            db.execute('update outlooks set actual=?,checked=? where issued=? and cell=? and domain=? and days=?',(item['value'],t,issued,c,domain,days))
    scores=db.execute('select domain,days,count(actual),avg(abs(actual-projection)),avg(abs(actual-initial)),count(*) from outlooks group by domain,days').fetchall()
    verification=db.execute('''select domain,days,count(*),avg(p),avg(actual-initial>=10),avg((p-(actual-initial>=10))*(p-(actual-initial>=10)))
       from chance join outlooks using(issued,cell,domain,days) where checked is not null group by domain,days''').fetchall()
    scores=[r for r in scores if r[0] in DOMAINS]
    verification=[r for r in verification if r[0] in DOMAINS]
    return dict(routing=routing,verification=verification,cells=cells,domains=DOMAINS,previous=previous[0] if previous else None,health=health,seismic=seismic,scores=scores)
