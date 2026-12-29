"""Common category contract. The browser and VM read the same versioned rules."""
import json,re
from pathlib import Path
from urllib.parse import urlsplit,unquote
FILE=Path(__file__).resolve().parents[1]/'site/routing.js'
RULES=json.loads(FILE.read_text(encoding='utf-8').split('const routingRules = ',1)[1].split('\n',1)[0])
patterns={k:re.compile(r'\b(?:'+v+r')\b',re.ASCII) for k,v in RULES['tests'].items()}
actors=[re.compile(r'\b(?:'+'|'.join(g)+r')\b',re.ASCII) for g in RULES['actors']]
def norm(s):
    return re.sub(r'[^a-z0-9]+',' ',re.sub(r'\bu\.s\.(?:a\.)?', 'us ',str(s or '').lower())).strip()
def classify(e):
    p=e.get('props') or {}
    title=e.get('title') or ''
    ucdp=str(e.get('source','')).lower().startswith('ucdp') or str(e.get('id','')).startswith('ucdp-')
    if ucdp:
        title=title.split(' — ')[0]
    elif p.get('headline'):
        title=p['headline']
    elif p.get('bridge') or e.get('source')=='acled_events':
        title=title.split(': ',1)[-1]
    elif p.get('event_code') or p.get('cameo_code') or title.startswith('GDELT conflict event'):
        try:title=unquote(urlsplit(p.get('url') or p.get('article') or e.get('url') or '').path)
        except ValueError:title=''
    s=re.sub(r'\bu s\b','us',norm(title))
    flags={k for k,r in patterns.items() if r.search(s)}
    if ('action' in flags or 'tension' in flags) and sum(bool(a.search(s)) for a in actors)>=2:flags.add('countries')
    if ucdp:flags.add('ucdp')
    if p.get('actor_country') and p.get('second_country') and p['actor_country']!=p['second_country'] and 'MIL' in (p.get('actor_types') or []):
        flags.add('foreignMilitary')
    if str(p.get('root') or str(p.get('event_code') or p.get('cameo_code') or '')[:2])=='14' or e.get('category')=='protest':flags.add('protestCode')
    for need,exclude,category,reason in RULES['routes']:
        if all(k in flags for k in need) and not any(k in flags for k in exclude):return category,reason
    return 'needs_review','Insufficient or ambiguous evidence'
