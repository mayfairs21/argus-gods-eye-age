"""Publish separate internet and phone observations. No network probes."""
import sys,argparse, gzip, json, re, time, urllib.request
from pathlib import Path
from record import stamp, encode, digest, write_atomic, root
sys.path.insert(0,str(root/'integration'))
from build_disease import resolve, PLACES
VOICE='https://status.twilio.com/api/v2/incidents.json'
def internet(data):
    p=json.loads((data/'events-recent.json').read_bytes())
    if 'age_parts' in p:
        b=bytearray()
        for f,n in p['age_parts']:
            if not re.fullmatch('block-[a-f0-9]{64}.bin',f):raise ValueError()
            part=(data/f).read_bytes()
            if len(part)!=n or digest(part)!=f[6:-4]:raise ValueError()
            b.extend(part)
        if digest(b)!=p['sha256']:raise ValueError()
        p=json.loads(b)
    rows=[]
    for e in p['events']:
        if e.get('category')!='internet_outage' or e.get('source')!='ioda_outages':continue
        x=e['props'];scope=x.get('entity_type')
        if scope not in ('country','region'):continue
        name=x.get('region_name') or e['title'].split(':')[-1].split(' (')[0].strip()
        status={True:'Ongoing',False:'Recovered'}.get(x.get('ongoing'),'Unknown')
        rows.append(dict(id='net-'+e['id'],source='IODA',category='internet_outage',ts=e['ts'],
            title=name+' · Internet disruption',place=name,country=e.get('country'),status=status,
            lat=e.get('lat'),lon=e.get('lon'),url='https://ioda.inetintel.cc.gatech.edu/',
            props={**x,'service_scope':scope,'reported_status':status}))
    return p['generated'],rows

def phones(events,geo,now):
    for e in events:
        p=e['props'];event=p.get('event') or ''
        if p.get('messageType') not in ('Alert','Update'):continue
        if not re.search(r'911|telephone|civil emergency|local area emergency|administrative message|law enforcement|communications',event,re.I):continue
        message=' '.join((event,p.get('description') or '')).lower().replace('9-1-1','911')
        disruption=r'(?:outages?|disrupt\w*|interrupt\w*|unavailable|down\b|out of service|unable to (?:call|reach)|cannot (?:call|reach)|not (?:available|working)|loss of)'
        service=r'\b(?:911|telephone|cell(?:ular)? (?:service|phone|network)|mobile (?:service|phone|network)|phone (?:lines?|service)|landline|voice service)\b'
        if not re.search(service+r'[^.\n]{0,54}'+disruption+'|'+disruption+r'[^.\n]{0,54}'+service,message):continue
        if re.search(r'\b(test message|exercise|this is a test|no (?:911 |telephone |phone )?outage|possible (?:911 |telephone |phone )?outage)\b',message):continue
        expires=stamp(p['expires']) if p.get('expires') else None
        if not expires or expires<=now or e['ts']>now:continue
        resolved=bool(re.search(r'(?:911|telephone|phone service)[^.]{0,48}(?:restored|resolved|operational again)|outage (?:is|has been) resolved',message))
        status='Recovered' if resolved else 'Notice'
        codes=set(c[-5:] for c in (p.get('geocode') or {}).get('SAME',[]) if re.fullmatch(r'0\d{5}',c))
        coords=geo['counties'].get(next(iter(codes))) if len(codes)==1 and len((p.get('geocode') or {}).get('SAME',[]))==1 else None
        scope='County' if coords else 'Area only'
        yield dict(id='tel-'+e['id'],title=e['title'],category='phone_disruption',ts=e['ts'],place=p.get('areaDesc') or 'Area unspecified',
            source='NWS emergency notices',url=e['url'],status=status,lat=coords[1] if coords else None,lon=coords[0] if coords else None,
            props=dict(service_scope='Public emergency notice',reported_status=status,geo_precision=scope,expires=p['expires'],description=p.get('description')))
def voice(data):
    for r in data['incidents']:
        name=r['name']
        if re.search(r'voice (?:insights|log|archives)|dashboard|console|analytics|metrics',name,re.I):continue
        if not re.search(r'\b(?:voice|calls?|calling|telephony|sip trunking|pstn)\b',name,re.I):continue
        if re.search(r'\b(?:sms|mms|messaging|video|whatsapp)\b',name,re.I) and not re.search(r'\bvoice\b',name,re.I):continue
        status={'resolved':'Recovered','postmortem':'Recovered','monitoring':'Monitoring','investigating':'Investigating','identified':'Identified'}.get(r['status'],'Unknown')
        key,scope=resolve(name)
        pin=key and scope=='Country / territory'
        coords=PLACES[key] if pin else (None,None)
        area=key.title()+' · provider route' if pin else 'Provider incident · see title for coverage'
        yield dict(id='voice-'+r['id'],title=name,category='phone_disruption',source='Twilio Voice',place=area,
            url=r.get('shortlink') or 'https://status.twilio.com/',status=status,ts=stamp(r['updated_at']),lat=coords[0],lon=coords[1],
            props=dict(geo_precision=scope if pin else 'Unplaced',service_scope='Twilio routes only',started=r.get('started_at') or r.get('created_at'),reported_status=status,resolved=r.get('resolved_at')))
def publish(site,data,snapshot):
    out=site/'foresight/services.json';out.parent.mkdir(exist_ok=True)
    old=json.loads(out.read_bytes()) if out.exists() and not snapshot else {}
    h=json.loads((site/'history/index.json').read_bytes())
    t=h['created'] if snapshot else int(time.time())
    def alerts():
        if not snapshot:
            p=json.loads((site/'foresight/notices.json').read_bytes())
            if h['health']['nws']['status']!='ok' or p['at']!=h['health']['nws']['at']:raise ValueError()
            return p['at'],p['rows']
        geo=json.loads((site/'assets/geocodes.json').read_bytes())
        rows=[]
        for day in h['days'][-7:]:
            for k,f in zip(day['partKinds'],day['parts']):
                if k=='weather_alert':rows.extend(phones(json.load(gzip.open(site/'history'/f)),geo,t))
        return h['health']['nws']['at'],rows
    def provider():
        req=urllib.request.Request(VOICE,headers={'User-Agent':'Omniscope service monitor'})
        with urllib.request.urlopen(req,timeout=15) as response:return t,list(voice(json.load(response)))
    sources={}
    for key,get in [('IODA',lambda:internet(data)),('NWS',alerts),('Twilio',provider)]:
        if snapshot and key=='Twilio':
            saved=json.loads((root/'tools/voice-preview.json').read_bytes())
            sources[key]=dict(at=saved['at'],state='Archived',rows=list(voice(saved)));continue
        try:
            at,rows=get()
            state='Archived' if snapshot else 'No records' if key=='IODA' and not rows else 'Snapshot'
            sources[key]=dict(at=at,state=state,rows=rows)
        except Exception as ex:
            print(key,type(ex).__name__)
            prior=old.get('sources',{}).get(key,{})
            sources[key]=dict(at=prior.get('at'),state='Unavailable',rows=prior.get('rows',[]))
    write_atomic(out,encode(dict(at=t,archived=snapshot,sources=sources)))
    print({k:(s['state'],len(s['rows'])) for k,s in sources.items()})
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--site',type=Path,default=root/'site')
    p.add_argument('--data',type=Path)
    p.add_argument('--snapshot',action='store_true')
    a=p.parse_args();publish(a.site,a.data or a.site/'data',a.snapshot)
