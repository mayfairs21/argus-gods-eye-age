"""Offline regression checks for public reporting and service monitoring."""
import datetime as dt,json,sqlite3,sys,tempfile
from pathlib import Path
from crime import build,forecast,month,import_csv,fbi_series,DATA
from services import phones,voice
from record import root,stamp
sys.path.insert(0,str(root/'integration'))
from build_disease import mk
def alert(title):return mk(title,'CDC Travel Notices',1,'https://example.org','United States and Canada')
for title,place in [('Nipah in India','India'),('Chikungunya in Cuba','Cuba'),('Yellow fever in South Sudan','South Sudan'),
                    ('Fever in Mexico','Mexico'),('MERS – Qatar','Qatar'),('Mpox in the Democratic Republic of Congo','Democratic Republic of the Congo')]:
    assert alert(title)['place']==place
for t in ['Global dengue','Africa','Travel to Kenya and Uganda','Georgia','Annual report','Multi-country outbreak','Global Polio']:
    assert alert(t)['lat'] is None,t
site=root/'site';ds=json.loads((site/'data/disease.json').read_bytes())['events']
assert len(ds)==43 and sum(r['lat'] is not None for r in ds)==26
for e in ds:
    r=alert(e['title'])
    assert (e['lat'],e['lon'],e['place'])==(r['lat'],r['lon'],r['place'])
geo=json.loads((site/'assets/geocodes.json').read_bytes())
t=stamp('2026-12-28T12:00Z')
e=dict(id='a',ts=t-100,url='https://example.org',title='Emergency',props=dict(event='911 Telephone Outage',messageType='Update',description='911 phone service is unavailable',areaDesc='Sumner County',expires='2026-12-28T14:00Z',geocode=dict(SAME=['047165'])))
assert list(phones([e],geo,t))[0]['lon']<0
assert not list(phones([e],geo,t+8000))
e['props']['geocode']['SAME'].append('047037')
assert list(phones([e],geo,t))[0]['lat'] is None
e['props']['description']='This is a test'
assert not list(phones([e],geo,t))
e['props'].update(event='Local Area Emergency',description='Power outage. Call 911 in emergencies.')
assert not list(phones([e],geo,t))
e['props'].update(description='Telephone outage across the county')
assert list(phones([e],geo,t))
tw=lambda n:dict(id='a',name=n,status='monitoring',updated_at='2026-12-28T14:00Z')
calls=list(voice(dict(incidents=[tw('Delayed SMS'),tw('Failed voice calls in Canada')])))
assert len(calls)==1 and calls[0]['status']=='Monitoring' and calls[0]['place'].startswith('Canada')
d=json.loads((site/'foresight/crime.json').read_bytes())
assert len(d['states'])==51 and sum(len(r['annual']) for r in d['states'].values())==815
for code,r in d['states'].items():
    s=[r['detail'][k] for k in ['Aggravated assault','Robbery','Murder and nonnegligent manslaughter','Rape (revised definition)','Larceny-theft','Burglary','Motor vehicle theft']]
    assert len(s)==7 and [sum(s[:4]),sum(s[4:])]==r['annual']['2025'][1:3]
    assert bool(r['models'][0])==(code not in ('ND','FL'))
for y,row in json.loads((DATA/'little-rock.json').read_bytes()).items():
    for i in range(12):assert sum(row[k][i] for k in ['Stolen Vehicle','Larceny','Burglary'])==row['Property Crime'][i]
now=month('2026-12')
assert fbi_series({'offenses':{'actuals':{'Gallatin Offenses':{'10-2026':0,'11-2026':25,'12-2026':20}}},'populations':{'participated_population':{'Gallatin':{'10-2026':1,'11-2026':0,'12-2026':1}}}},now)=={now-2:0}
with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'input.csv';db=sqlite3.connect(':memory:')
    path.write_text('ori,month,category,count,name\n')
    try:import_csv(path,now);raise AssertionError()
    except ValueError:pass
    def trial(n,change=0):
        rows=['ori,month,category,count']+[f'TN0830100,{2021+i//12}-{i%12+1:02},P,{i+(change if i==70 else 0)}' for i in range(n)]
        path.write_text('\n'.join(rows))
        return build(dt.date(2026 if n==71 else 2027,12 if n==71 else 2,1),t,db,path)['cards'][0]
    a=trial(71);b=trial(71,300);c=trial(73)
    assert a['model']['tests'][:-1]==b['model']['tests'][:-1]
    assert a['ledger']==b['ledger'] and a['target']=='2027-01' and c['ledger'][-1][4]==72
    assert forecast({1:7,**dict.fromkeys(range(3,70),1)},12,2) is None
print('Health, service notices, 815 state-year rows, crime inputs, backtest cutoffs and forward verification passed.')
