#!/usr/bin/env python3
"""Public source snapshots for the existing AGE Intelligence catalog. Python 3.10+."""
import argparse, csv, email.utils, gzip, html, io, json, math, os, re, time
import urllib.request as net
from urllib.parse import urlsplit, urljoin
from pathlib import Path
from hashlib import sha256
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
import xml.etree.ElementTree as ET
from collections import defaultdict

ROOT=Path(__file__).resolve().parent
NOW=int(time.time())
UTC=timezone.utc
CACHE=ROOT/'snapshot-cache'/'coverage'
SOURCES={}
def feed(key,group,source,url,ttl=0):
    def register(fn):
        SOURCES[key]=(group,source,url,ttl,fn)
        return fn
    return register

def write(path,doc):
    tmp=path.with_suffix('.part')
    tmp.write_text(json.dumps(doc,separators=(',',':'),ensure_ascii=False,allow_nan=False),encoding='utf8')
    tmp.replace(path)

def get(url):
    req=net.Request(url,headers={'User-Agent':'AGE/3.3 public snapshot reader (argus-redesigned.pages.dev)'})
    with net.urlopen(req,timeout=17) as r:
        raw=r.read(16000001)
        if len(raw)>16000000: raise ValueError('response too large')
        if raw.startswith(b'\x1f\x8b'):
            raw=gzip.GzipFile(fileobj=io.BytesIO(raw)).read(32000001)
            if len(raw)>32000000: raise ValueError('expanded response too large')
        return raw

def reference(name,url,parse):
    path=CACHE/(name+'.json')
    if path.exists() and NOW-path.stat().st_mtime<86400: return json.loads(path.read_text())
    try:
        d=parse(get(url))
        if len(d)<1000: raise ValueError('short reference file')
        write(path,d)
        return d
    except Exception:
        if path.exists() and NOW-path.stat().st_mtime<7*86400: return json.loads(path.read_text())
        raise

def stamp(s):
    if not s: return 0
    try:
        t=datetime.fromisoformat(s.strip().replace(' UTC','+00:00').replace('Z','+00:00'))
    except ValueError: t=email.utils.parsedate_to_datetime(s)
    return int((t if t.tzinfo else t.replace(tzinfo=UTC)).timestamp())

def plain(s):return ' '.join(html.unescape(re.sub(r'<[^>]+>',' ',s or '')).split())
def uid(s):return sha256(str(s).encode()).hexdigest()[:20]
def text(b):return b.decode('utf-8-sig','replace')
def row(key,cat,title,ts=0,city='',url='',props=None,lat=None,lon=None):
    if lat is not None or lon is not None:
        try: lat,lon=round(float(lat),5),round(float(lon),5)
        except (ValueError,TypeError):return
        if not (-90<=lat<=90 and -180<=lon<=180) or (lat==0 and lon==0):return
    if url and (not url.startswith('https://') or not urlsplit(url).hostname):url=''
    return dict(id=str(key),category=cat,title=title,ts=ts,city=city,url=url,
        props={k:v for k,v in (props or {}).items() if v is not None and v!=''},lat=lat,lon=lon)

def unique(items):
    by_id={}
    for r in items:
        if r and (r['id'] not in by_id or r['ts']>by_id[r['id']]['ts']):by_id[r['id']]=r
    return list(by_id.values())

def features(url):
    if 'MapServer/' in url or 'FeatureServer/' in url:
        from pagination import arc_all
        d=arc_all(lambda u:json.loads(get(u)),url)
    else:
        d=json.loads(get(url))
    if not isinstance(d.get('features'),list) or d.get('exceededTransferLimit') or (d.get('properties') or {}).get('exceededTransferLimit'):
        raise ValueError('incomplete feature collection')
    return d['features']

def csvdata(url,required):
    reader=csv.reader(io.StringIO(text(get(url))))
    names=next(reader)
    if not set(required.split())<=set(names):raise ValueError('unexpected CSV')
    for values in reader:
        if len(values)!=len(names):continue
        d={}
        for k,v in zip(names,values):
            if v: d[k]=v if k not in d else d[k]+' / '+v
        yield d

@feed('metar','airports','NOAA Aviation Weather Center','https://aviationweather.gov/data/cache/metars.cache.csv.gz',3600)
def metar(url):
    for d in csvdata(url,'station_id observation_time latitude longitude raw_text'):
        ts=stamp(d.get('observation_time'))
        if not -600<=NOW-ts<=3*3600:continue
        name=d['station_id']
        label=' · '.join(v for v in [name,d.get('flight_category'),d.get('wx_string'),d.get('temp_c','')+' °C' if d.get('temp_c') else '',d.get('visibility_statute_mi','')+' mi visibility' if d.get('visibility_statute_mi') else ''] if v)
        yield row(name,'airport_weather',label,ts,name,'https://aviationweather.gov/data/metar/?id='+name,d,d.get('latitude'),d.get('longitude'))

@feed('pireps','aloft','NOAA Aviation Weather Center','https://aviationweather.gov/data/cache/aircraftreports.cache.csv.gz',2700)
def pireps(url):
    for d in csvdata(url,'report_type observation_time latitude longitude turbulence_intensity icing_intensity'):
        ts=stamp(d.get('observation_time'))
        if d.get('bad_location')=='TRUE' or not -600<=NOW-ts<=10800:continue
        data={k:v for k,v in d.items() if k not in ('raw_text','aircraft_ref','receipt_time')}
        label=' · '.join(k+': '+d[k] for k in ('turbulence_intensity','icing_intensity','wx_string','wind_speed_kt','temp_c') if k in d)
        if not label:continue
        yield row(uid(str(data)),d['report_type'].lower(),d['report_type']+' · '+label.replace('_',' '),ts,'','https://aviationweather.gov/data/pirep/',data,d.get('latitude'),d.get('longitude'))

@feed('ndbc','seaobs','NOAA National Data Buoy Center','https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt',5400)
def buoys(url):
    lines=text(get(url)).splitlines()
    header=lines[0].split()
    if header[:4]!=['#STN','LAT','LON','YYYY']:raise ValueError('unknown buoy file')
    fields='wind_deg wind_ms gust_ms wave_height_m dominant_period_s average_period_s wave_direction_deg pressure_hpa pressure_tendency_hpa air_c water_c dewpoint_c visibility_nmi tide_ft'.split()
    if header[8:]!='WDIR WSPD GST WVHT DPD APD MWD PRES PTDY ATMP WTMP DEWP VIS TIDE'.split():raise ValueError('unknown buoy units')
    for line in lines[2:]:
        parts=line.split()
        if len(parts)!=len(header):continue
        station,a,b=parts[:3]
        ts=int(datetime(*map(int,parts[3:8]),tzinfo=UTC).timestamp())
        if not -600<=NOW-ts<=10800:continue
        info={k:float(v) for k,v in zip(fields,parts[8:]) if v!='MM' and math.isfinite(float(v))}
        if not info:continue
        label=' · '.join([station]+[f'{info[k]} {u}' for k,u in [('wave_height_m','m waves'),('wind_ms','m/s wind'),('water_c','°C water'),('pressure_hpa','hPa')] if k in info])
        yield row(station,'buoy_observation',label,ts,station,'https://www.ndbc.noaa.gov/station_page.php?station='+station,info,a,b)

@feed('rfc','crests','NOAA River Forecast Centers','https://maps.water.noaa.gov/server/rest/services/rfc/rfc_max_forecast/MapServer/0/query?where=1%3D1&outFields=*&outSR=4326&f=geojson',3600)
def river(url):
    for f in features(url):
        p=f['properties']
        if not p.get('nws_lid'): continue
        lon,lat=(f.get('geometry') or {}).get('coordinates',[None,None])[:2]
        lid=p['nws_lid']
        if stamp(p['max_value_timestep'])<NOW-3600:continue
        data={k:p.get(k) for k in 'producer issuer usgs_site_code initial_value units max_value forecast_trend max_status action_threshold minor_threshold moderate_threshold major_threshold record_threshold is_record_forecast'.split()}
        for k in ('max_value_timestep','initial_value_timestep','initial_flood_value_timestep'):
            if p.get(k):data[k]=datetime.fromtimestamp(stamp(p[k]),UTC).isoformat()
        yield row(lid,'forecast_'+str(p['max_status']),f"{p['nws_name']} · forecast {p['max_value']} {p['units']} · {p['max_status']}",stamp(p['issued_time']),lid,'https://water.noaa.gov/gauges/'+lid,data,lat,lon)

@feed('gdacs','impacts','GDACS · European Commission / United Nations','https://www.gdacs.org/xml/rss.xml',7200)
def gdacs(url):
    ch=ET.fromstring(get(url)).find('channel')
    if ch is None: raise ValueError('not GDACS')
    for i in ch.findall('item'):
        vals={c.tag.split('}')[-1]:c.text for c in i}
        pos=(vals.get('point') or '').split()
        if len(pos)!=2:continue
        info={k:vals.get(k) for k in 'country alertlevel severity population fromdate todate eventid episodeid iscurrent'.split()}
        info['location_basis']='Event reference point. Impact may extend across a wider area.'
        yield row(vals['guid'],'gdacs_'+vals['eventtype'].lower(),vals['title'].strip(', '),stamp(vals['pubDate']),vals.get('country',''),vals['link'].replace('http://','https://'),info,*pos)

@feed('crossings','crossings','U.S. Customs and Border Protection','https://bwt.cbp.gov/xml/bwt.xml',3600)
def crossings(url):
    root=ET.fromstring(get(url))
    if len(root.findall('port'))!=int(root.findtext('number_of_ports')):raise ValueError('partial CBP file')
    for p in root.findall('port'):
        info={k:p.findtext(k) for k in ('port_number','hours','date','port_status','border','crossing_name')}
        title=' · '.join(filter(None,[p.findtext('port_name'),info['crossing_name'],info['port_status']]))
        for node,name in [('commercial_vehicle_lanes','truck'),('passenger_vehicle_lanes','auto'),('pedestrian_lanes','walk')]:
            for lane in p.findall(node+'/*'):
                status=lane.findtext('operational_status')
                if status in (None,'N/A'): continue
                mode=lane.tag.removesuffix('_lanes')
                minutes=lane.findtext('delay_minutes')
                key=name+'_'+mode
                info[key]=' · '.join(filter(None,[status,minutes+' min' if minutes else '',(lane.findtext('lanes_open') or '?')+' open',lane.findtext('update_time')]))
                if mode=='standard' and minutes:title+=f' · {name} {minutes} min'
        info['time_basis']='Per-lane local updates from CBP. No location inferred.'
        yield row(info['port_number'],'border_wait',title,0,info['border'],'https://bwt.cbp.gov/',info)

def sites(raw):
    data={}
    for r in csv.DictReader(io.StringIO(raw.decode('latin1')),delimiter='|'):
        if r['Status']=='Active' and r['CountryFIPS'] in ('US','CA','MX'):
            data[r['AQSID']]=[r[k] for k in ('SiteName','Latitude','Longitude','StateAbbreviation','CountyName','CountryFIPS')]
    return data

@feed('airnow','airquality','AirNow · preliminary observations','https://files.airnowtech.org/airnow/',10800)
def airquality(url):
    md=reference('monitor-sites',url+'today/Monitoring_Site_Locations_V2.dat',sites)
    data={}
    for age in (1,2,3):
        t=datetime.fromtimestamp(NOW,UTC)-timedelta(hours=age)
        try:raw=get(url+t.strftime('%Y/%Y%m%d/HourlyData_%Y%m%d%H.dat'))
        except OSError:continue
        for line in raw.decode('latin1').splitlines():
            v=line.split('|')
            if len(v)!=9:continue
            day,hour,station,name,_,pollutant,units,val,src=v
            if station not in md or pollutant not in ('OZONE','PM2.5','PM10','NO2','SO2','CO','PM2.5-24HR','PM10-24HR'):continue
            try:
                tm=int(datetime.strptime(day+' '+hour,'%m/%d/%y %H:%M').replace(tzinfo=UTC).timestamp())
                if not 0<=NOW-tm<=4*3600 or not math.isfinite(float(val)) or float(val)<=-900:continue
            except ValueError:continue
            key=(station,tm)
            d=data.setdefault(key,{'station':station,'agency':src,'reporting':'Preliminary concentrations. Not AQI or regulatory data.'})
            d[pollutant]=val+' '+units
        if len(data)>=1000:break
    if len(data)<100:raise ValueError('insufficient monitor matches')
    for (station,ts),p in data.items():
        name,lat,lon,st,county,cc=md[station]
        place=', '.join(filter(None,[county.title(),st,cc]))
        p['county']=county
        label=' · '.join([name or station]+[k+' '+p[k] for k in ('PM2.5','OZONE','PM10','NO2','CO','SO2') if k in p])
        yield row(station,'air_monitor',label,ts,place,'https://www.airnow.gov/',p,lat,lon)

@feed('england','ukwater','Environment Agency · Open Government Licence v3.0','https://environment.data.gov.uk/flood-monitoring/id/floods',1800)
def england(url):
    def lookup(raw):
        return {p['notation']:[p.get('lat'),p.get('long')] for p in json.loads(raw)['items']}
    locations=reference('areas','https://environment.data.gov.uk/flood-monitoring/id/floodAreas?_limit=10000',lookup)
    for p in json.loads(get(url))['items']:
        if p['severityLevel']>=4:continue
        k=p['floodAreaID']
        a,b=locations.get(k,(None,None))
        t=datetime.fromisoformat(p['timeMessageChanged'])
        if not t.tzinfo:t=t.replace(tzinfo=ZoneInfo('Europe/London'))
        yield row(k,'flood_'+str(p['severityLevel']),p['severity']+' · '+p['description'],int(t.timestamp()),p.get('eaAreaName'),'https://check-for-flooding.service.gov.uk/target-area/'+k,
            {'message':p.get('message'),'location_basis':'Flood area reference point','tidal':p.get('isTidal'),'credit':'Contains Environment Agency data © Crown copyright and database right 2026.'},a,b)

# Agency releases are a dated index, never a declaration that a case is still open.
def release(title,link,ts,agency,area,summary=''):
    title=plain(title)
    if not title or not link.startswith('https://') or (ts and not -3600<=NOW-ts<=31*86400):return
    cat='agency_release'
    if re.search(r'\b(found safe|located safe|recovered safely|arrested|in custody|capture[ds]?|cancell?ed|resolved)\b',title,re.I):cat='case_update'
    elif re.search(r'\b(BOLO|be on the lookout|missing|wanted|help locate|seeks?|seeking|public.s (?:help|assistance)|asking for|requesting|identify|silver alert|blue alert|amber alert|reward|attempt to locate|searching for)\b',title,re.I):
        cat='public_appeal'
    if re.search(r'\bINTERPOL\b',title+' '+summary,re.I):cat='interpol_related_release'
    return row(uid(link),cat,title,ts,area,link,{'agency':agency,'status':'Published release. Verify current status with the agency.'})

def rss(url,agency,area):
    root=ET.fromstring(get(url))
    if root.find('channel') is None:raise ValueError('not RSS')
    for i in root.findall('channel/item'):
        ts=stamp(i.findtext('pubDate'))
        link=i.findtext('link','').strip().replace('http://','https://',1)
        if ts and (urlsplit(link).hostname or '').removeprefix('www.')==urlsplit(url).hostname.removeprefix('www.'):
            yield release(i.findtext('title'),link,ts,agency,area)

for key,agency,area,url in [
    ('tbi','Tennessee Bureau of Investigation','Tennessee','https://tbinewsroom.com/feed/'),
    ('vtsp','Vermont State Police','Vermont','https://vtstatepolice.blogspot.com/feeds/posts/default?alt=rss'),
    ('desp','Delaware State Police','Delaware','https://dsp.delaware.gov/feed/'),
    ('ctsp','Connecticut State Police','Connecticut','https://www.cspnews.org/blog-feed.xml'),
    ('wsp','Washington State Patrol','Washington','https://www.wsp.wa.gov/feed/'),
]:
    feed(key,'bulletins',agency,url,10800)(lambda url,a=agency,b=area:rss(url,a,b))

@feed('nysp','bulletins','New York State Police','https://troopers.ny.gov/news',10800)
def nysp(url):
    doc=text(get(url))
    matches=re.findall(r'<a href="(/news/[^"]+)">\s*(.*?)</a>.*?class="news-listing-date">\s*(.*?)\s*</div>.*?class="news-listing-time">\s*(.*?)\s*</div>',doc,re.S)
    if not matches:raise ValueError('NYSP layout')
    for path,title,day,hour in matches:
        dt=datetime.strptime(day+' '+hour.removesuffix(' ET'),'%B %d, %Y %I:%M %p').replace(tzinfo=ZoneInfo('America/New_York'))
        yield release(title,urljoin(url,path),int(dt.timestamp()),'NYSP','New York')

@feed('mnpd','bulletins','Metro Nashville Police','https://www.nashville.gov/departments/police/news',10800)
def mnpd(url):
    doc=text(get(url))
    matches=re.findall(r'href="(/departments/police/news/[^"]+)"[^>]*>.*?class="news--title">(.*?)</div>.*?<time datetime="([^"]+)"',doc,re.S)
    if not matches:raise ValueError('MNPD layout')
    for path,title,ts in matches:yield release(title,urljoin(url,path),stamp(ts),'MNPD','Nashville, TN')

@feed('usms','bulletins','U.S. Marshals Service','https://www.usmarshals.gov/news',10800)
def marshals(url):
    found=0
    for part in text(get(url)).split('class="usa-collection__body"')[1:]:
        h=re.search(r'<h2[^>]*>(.*?)</h2>',part,re.S)
        link=re.search(r'href="(/news/press-release/[^"]+)"',part)
        if not h or not link:continue
        found+=1
        # This index sometimes omits publication dates. Do not invent them.
        yield release(h[1],urljoin(url,link[1]),0,'USMS','United States',plain(part.split('usa-collection__footer')[0]))
    if not found:raise ValueError('USMS layout')

MO='https://www.moalerts.mo.gov/'
def mo_board(url,kind):
    doc=text(get(url))
    if re.search('NO ACTIVE '+kind+' ALERTS',plain(doc),re.I):return []
    if not re.search('Active '+kind+' Alerts',plain(doc),re.I) or not re.search(r'alertdetail|alert-info|(?:view|print|download)[^<>]{0,50}(?:alert|poster)|missing since|date issued|\.pdf',doc,re.I):
        raise ValueError('Unrecognized Missouri response')
    return [row(kind,'state_board','Missouri · '+kind+' · review agency posting',0,'Missouri',MO,{'verification':'Open the current state board before relying on this listing.'})]
for kind in ['Amber','Blue']:
    feed('mo'+kind.lower(),'safety','Missouri State Highway Patrol · '+kind,MO+'MoAlerts/'+kind+'Alert/GetCurrent'+kind+'Alerts')(lambda url,k=kind:mo_board(url,k))

@feed('ohamber','safety','Ohio AMBER Alert','https://www.ohioamberplan.org/')
def ohio(url):
    doc=text(get(url))
    if 'No Active Alerts' in doc:return []
    if 'class="active-alert"' not in doc:raise ValueError('Ohio layout')
    return [row('oh','state_board','Ohio · review AMBER board posting',0,'Ohio',url)]

@feed('azdps','safety','Arizona Department of Public Safety','https://www.azdps.gov/azdps-alert-system')
def az(url):
    visited=set()
    deadline=time.monotonic()+330
    while url:
        if time.monotonic()>deadline:raise TimeoutError("DPS index incomplete")
        if url in visited: raise ValueError('AZ pagination stalled')
        visited.add(url)
        html_page=text(get(url))
        yield from az_page(html_page,url)
        # Follow every public page with a next link.
        link=re.search(r'<a[^>]*href="(\?page=\d+)"[^>]*rel="next"',html_page)
        url=urljoin(url,link[1]) if link else None
def az_page(html_page,url):
    matches=re.findall(r'views-field-title".*?<a href="(/[-A-Za-z0-9/]+)"[^>]*>([^<]+)</a>.*?Alert Status: *</strong>\s*<span[^>]*>([^<]+)</span>',html_page,re.S)
    if not matches and 'No results' not in html_page:raise ValueError('Arizona layout')
    for path,title,status in matches:
        if status.strip().lower()=='active':
            yield row(path,'state_board','Arizona · '+plain(title)+' · bulletin '+path.split('/')[-1],0,'Arizona',urljoin(url,path),
                      {'status_at_check':'Active on public index. Check current status at source.','scope':'Arizona DPS public index.'})

@feed('civil','safety','NWS public civil alerts','https://api.weather.gov/alerts/active?status=actual&code=CAE,LEW,BLU,CEM,SIP,EVI,LAE,CDW')
def civil(url):
    for f in features(url):
        p=f['properties']
        if p.get('status')!='Actual' or p.get('messageType') not in ('Alert','Update') or stamp(p.get('expires'))<=NOW:continue
        if set(p.get('code') or []) and not set(p['code']).intersection('CAE LEW BLU CEM SIP EVI LAE CDW'.split()):continue
        yield row(uid(p['id']),'civil_alert',p.get('event','Civil alert')+' · '+p['areaDesc'],stamp(p['sent']),p.get('senderName'),p['id'],
                  {'issuer':p.get('senderName'),'expires':p['expires'],'area':p['areaDesc'],'instructions':'Open the issuing bulletin for details and updates.'})

# Public source links stay separate from returned alerts. No copies of notice profiles.
DIRECTORY={
 'international':[
    ('INTERPOL · Red Notices','Public wanted-person search. A Red Notice is a request for cooperation, not a warrant.','https://www.interpol.int/en/How-we-work/Notices/Red-Notices/View-Red-Notices'),
    ('INTERPOL · Yellow Notices','Public missing-person search','https://www.interpol.int/en/How-we-work/Notices/Yellow-Notices/View-Yellow-Notices'),
    ('INTERPOL · News','Agency announcements','https://www.interpol.int/en/News-and-Events/News')],
 'stateboards':[
    ('TBI · Active child alerts','Tennessee AMBER and endangered child','https://www.tn.gov/tbi/tennessees-missing-children/active-missing-child-alerts.html'),
    ('TBI · Active adult alerts','Tennessee Silver and endangered adults','https://www.tn.gov/tbi/tennessees-missing-children/active-missing-adult-alerts.html'),
    ('TBI · Blue Alerts','Tennessee','https://www.tn.gov/tbi/tbis-top-10-most-wanted/blue-alerts.html'),
    ('TBI · Most wanted','Tennessee','https://www.tn.gov/tbi/tbis-top-10-most-wanted.html'),
    ('MO Alerts · AMBER and Blue','Missouri Highway Patrol',MO),
    ('Ohio AMBER plan','Ohio','https://www.ohioamberplan.org/'),
    ('Arizona · DPS alerts','Arizona','https://www.azdps.gov/azdps-alert-system'),
    ('Texas · DPS statewide alerts','Texas','https://txsubscribealerts.dps.texas.gov/alerts'),
    ('National AMBER resources','NCMEC','https://www.missingkids.org/gethelpnow/amber'),
    ('FBI · Seeking information','Public requests for assistance','https://www.fbi.gov/wanted/seeking-info'),
    ('TDOT SmartWay · traffic cameras','Tennessee · official road camera viewer','https://smartway.tn.gov/traffic')
 ]}
DIRECTORY["roadstates"]=[
    ('Alabama · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/alabama'),
    ('Alaska · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/alaska'),
    ('Arizona · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/arizona'),
    ('Arkansas · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/arkansas'),
    ('California · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/california'),
    ('Colorado · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/colorado'),
    ('Connecticut · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/connecticut'),
    ('Delaware · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/delaware'),
    ('District of Columbia · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/district-columbia'),
    ('Florida · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/florida'),
    ('Georgia · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/georgia'),
    ('Hawaii · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/hawaii'),
    ('Idaho · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/idaho'),
    ('Illinois · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/illinois'),
    ('Indiana · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/indiana'),
    ('Iowa · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/iowa'),
    ('Kansas · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/kansas'),
    ('Kentucky · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/kentucky'),
    ('Louisiana · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/louisiana'),
    ('Maine · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/maine'),
    ('Maryland · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/maryland'),
    ('Massachusetts · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/massachusetts'),
    ('Michigan · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/michigan'),
    ('Minnesota · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/minnesota'),
    ('Mississippi · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/mississippi'),
    ('Missouri · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/missouri'),
    ('Montana · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/montana'),
    ('Nebraska · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/nebraska'),
    ('Nevada · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/nevada'),
    ('New Hampshire · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/new-hampshire'),
    ('New Jersey · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/new-jersey'),
    ('New Mexico · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/new-mexico'),
    ('New York · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/new-york'),
    ('North Carolina · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/north-carolina'),
    ('North Dakota · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/north-dakota'),
    ('Ohio · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/ohio'),
    ('Oklahoma · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/oklahoma'),
    ('Oregon · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/oregon'),
    ('Pennsylvania · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/pennsylvania'),
    ('Puerto Rico · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/puerto-rico-and-us-virgin-islands'),
    ('Rhode Island · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/rhode-island'),
    ('South Carolina · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/south-carolina'),
    ('South Dakota · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/south-dakota'),
    ('Tennessee · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/tennessee'),
    ('Texas · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/texas'),
    ('Utah · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/utah'),
    ('Vermont · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/vermont'),
    ('Virginia · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/virginia'),
    ('Washington · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/washington'),
    ('West Virginia · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/west-virginia'),
    ('Wisconsin · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/wisconsin'),
    ('Wyoming · traveler information', 'Federal Highway Administration · state travel and road conditions directory', 'https://highways.fhwa.dot.gov/traffic-info/wyoming'),
]
@feed('ipaws','ipaws','FEMA · IPAWS archive','https://www.fema.gov/api/open/v1/IpawsArchivedAlerts',86400)
def ipaws(url):
    from urllib.parse import urlencode,quote
    # Seven complete UTC days ending at least 24h ago. No inference of active status.
    end=datetime.fromtimestamp(NOW,UTC).replace(hour=0,minute=0,second=0,microsecond=0)-timedelta(days=1)
    start=end-timedelta(days=7)
    path=CACHE/('ipaws-'+str(end.date())+'.json')
    if path.exists():items=json.loads(path.read_text())
    else:
        items=[];count=None
        while count is None or len(items)<count:
            opts={'$filter':f"sent ge '{start:%Y-%m-%dT00:00:00.000Z}' and sent lt '{end:%Y-%m-%dT00:00:00.000Z}' and status eq 'Actual' and scope eq 'Public'",
                '$orderby':'sent,id','$inlinecount':'allpages','$top':500,'$skip':len(items),'$select':'id,sent,msgType,identifier,info'}
            d=json.loads(get(url+'?'+urlencode(opts,quote_via=quote,safe='$,')))
            if count is None:count=d['metadata']['count']
            if count!=d['metadata']['count'] or (not d['IpawsArchivedAlerts'] and len(items)<count):raise ValueError('partial IPAWS page')
            items.extend(d['IpawsArchivedAlerts'])
        if len(items)!=count or len(set(r['id'] for r in items))!=count:raise ValueError('IPAWS count mismatch')
        write(path,items)
        for old in CACHE.glob('ipaws-????-??-??.json'):
            if old!=path:old.unlink()
    ref=next((ROOT/p/'assets/geocodes.json' for p in ('redesigned/site','site') if (ROOT/p/'assets/geocodes.json').is_file()),None)
    counties=json.loads(ref.read_text())['counties'] if ref else {}
    for item in items:
        infos=item.get('info') or []
        entry=next((r for r in infos if str(r.get('language')).lower().startswith('en')),infos[0] if infos else {})
        locs=list(dict.fromkeys(a.get('areaDesc') for a in entry.get('area',[]) if a.get('areaDesc')))
        codes={str(c.get('value'))[-5:] for a in entry.get('area',[]) for c in a.get('geocode',[]) if c.get('name')=='SAME'}
        lon,lat=None,None
        if len(codes)==1:
            pt=counties.get(next(iter(codes)))
            if pt:lon,lat=pt[:2]
        category='ipaws_'+str(item.get('msgType') or 'report').lower()
        issuer=entry.get('senderName') or 'IPAWS'
        title=' · '.join([entry.get('event') or 'Public bulletin',issuer,item['msgType']])
        props={'identifier':item['identifier'],'archive':'Delayed record. Does not indicate an active alert.',
            'location':'County reference point' if lat else 'Area only','event_code':entry.get('eventCode'),'severity':entry.get('severity'),
            'expires':entry.get('expires'),'area':'; '.join(locs),'categories':entry.get('category'),'SAME':sorted(codes)}
        yield row(item['id'],category,title,stamp(item['sent']),'; '.join(locs) or issuer,url+'?%24filter=id%20eq%20%27'+item['id']+'%27',props,lat,lon)

def gather(key):
    group,agency,url,ttl,fn=SOURCES[key]
    file=CACHE/(key+'.json')
    previous=None
    if file.exists() and ttl:
        try:previous=json.loads(file.read_text())
        except (ValueError,OSError):pass
    status={'key':key,'group':group,'source':agency,'endpoint':url,'attempt':NOW}
    try:
        rows=unique(fn(url))
        if not rows and key in ('metar','pireps','ndbc','gdacs','crossings'):raise ValueError('empty observation product')
        pack={'fetched':NOW,'rows':rows}
        if ttl:write(file,pack)
        status['state']='ok' if rows else 'empty'
    except Exception as ex:
        status['error']=type(ex).__name__+(': '+str(ex.code) if hasattr(ex,'code') else '')
        if previous and 0<=NOW-previous['fetched']<ttl:
            pack=previous
            status['state']='cached'
        else:
            pack={'fetched':0,'rows':[]}
            status['state']='unavailable'
    rows=pack['rows']
    for r in rows:
        r.update(source=agency,id=key+'-'+r['id'])
        if status['state']=='cached':r['props']['retrieval']='Cached after provider failure'
        if not r['ts'] or status['state']=='cached':
            r['props']['checked_at']=datetime.fromtimestamp(pack['fetched'],UTC).isoformat()
    status.update(count=len(rows),fetched=pack['fetched'],latest=max((r['ts'] for r in rows),default=0))
    return status,rows

def main(out):
    out.mkdir(exist_ok=True,parents=True)
    CACHE.mkdir(exist_ok=True,parents=True)
    groups=defaultdict(list)
    health=[]
    with ThreadPoolExecutor(max_workers=8) as ex:
        for info,rows in ex.map(gather,SOURCES):
            health.append(info)
            groups[info['group']].extend(rows)
            print(info['key'],info['state'],info['count'],info.get('error',''))
    for key,entries in DIRECTORY.items():
        groups[key]=[dict(row(uid(url),'official_link',title,0,note,url),source='Official directory') for title,note,url in entries]
    groups['international'].extend(r for r in groups['bulletins'] if r['category']=='interpol_related_release')
    groups['appeals']=[r for r in groups['bulletins'] if r['category'] in ('public_appeal','case_update')]
    groups['coverage']=[]
    for info in health:
        groups['coverage'].append(dict(row(info['key'],'feed_'+info['state'],f"{info['source']} · {info['state']} · {info['count']} records",info['attempt'],info['group'],info['endpoint'],info),source='AGE source check'))
    for name,data in groups.items():
        checks=[i for i in health if i['group']==name or (name in ('appeals','international') and i['group']=='bulletins')]
        write(out/('coverage-'+name+'.json'),{'generated':NOW,'sources':checks,'rows':data})
    write(out/'coverage.json',{'generated':NOW,'sources':health,'products':{k:len(v) for k,v in groups.items()}})

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--out',type=Path,default=ROOT/'pages/data')
    main(ap.parse_args().out)
