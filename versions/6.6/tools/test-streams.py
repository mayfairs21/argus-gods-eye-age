import json,tempfile
from pathlib import Path
from unittest.mock import patch
import streams as s
from record import root
def parse(fmt,data):return s.parse(fmt,data)[1][0]
assert parse('gtfs',{'header':{'timestamp':50},'entity':[{'alert':{'header_text':{'translation':[{'language':'en','text':'Train delay'}]},'active_period':[{'start':52}]}}]})[:2]==['Train delay','Scheduled · Network notice']
assert parse('tfl',[{'name':'Tube','lineStatuses':[{'statusSeverity':5}]}])[1]=='Partial closure'
assert parse('qc',{'rows':[dict(name='Clinic',occPct=0)]})[1].endswith('0%')
assert parse('inc',{'data':[dict(cable_name='Example',status='closed',alert_type='latency')]})[0]=='Example'
assert parse('outbreak',{'generated_at':'2026-01-01T00:00Z','clusters':[dict(who_region='AMR',hit_count=2)]})[4] is None
assert parse('hsl',[dict(desi='1',lat=60,long=25,tst=1)])[4]==[60,25]
assert parse('hn',dict(hits=[dict(title='Article',objectID=7,created_at='2026-01-01T00:00Z')]))[3].endswith('id=7')
assert parse('quake',dict(features=[dict(properties=dict(mag=3,flynn_region='Area',time='2026-01-01T00:00Z'),geometry=dict(coordinates=[37,-33,0]))]))[4]==[-33,37]
with tempfile.TemporaryDirectory() as tmp:
    site=Path(tmp);p=site/'foresight/streams.json'
    s.run(site,True);data=json.loads(p.read_bytes())
    assert len(data)==25 and len(data['tube']['rows'])==11
    def fetch(url):
        if 'openweathermap.org' in url:return {'dt':900,'main':{'temp':38},'weather':[{'description':'Rain'}]}
        raise OSError(url)
    with patch.object(s,'hsl',side_effect=OSError()),patch.object(s,'fetch',side_effect=fetch),patch.dict('os.environ',{'OPENWEATHER_API_KEY':'secret-should-never-appear'},clear=True):
        s.run(site)
    q=json.loads(p.read_bytes())
    assert q['tube']['state']=='Unavailable' and len(q['tube']['rows'])==11 and q['owm']['state']=='Snapshot'
    assert b'secret-should-never-appear' not in p.read_bytes()
print('Streams validation, cache handling and private key checks passed.')
