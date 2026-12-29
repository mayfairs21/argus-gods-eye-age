"""County-level storm product estimates. Only use named counties in the source state."""
import json, gzip, re, unicodedata
from collections import defaultdict,Counter
from record import encode,write_atomic,stamp
D=86400
H=(1,6,24,72)
KINDS=('road','flood')
def key(name):
    return re.sub('[^a-z0-9]','',unicodedata.normalize('NFKD',name.lower()).replace('saint ','st '))
def lookup(site,states):
    names={};aliases=defaultdict(set)
    for code,(_,_,label) in json.loads((site/'assets/geocodes.json').read_bytes())['counties'].items():
        if 'Ã' in label:label=label.encode('latin1').decode('utf8')
        name,state=label.rsplit(', ',1)
        if state not in states:continue
        names[code]=[state,name]
        short=re.sub(r' (?:county|city and borough|borough|census area|municipio|parish|municipality|planning region|city)$','',name,flags=re.I)
        for v in [name,short]:aliases[state,key(v)].add(code)
    return names,{k:next(iter(v)) for k,v in aliases.items() if len(v)==1}
def assign(rows,aliases):
    matched=[];skipped=0
    for e in rows:
        if e['category']!='storm_report':continue
        p=e['props']
        code=aliases.get((p.get('state'),key(p.get('county') or '')))
        if not code:
            skipped+=1;continue
        matched.append({**e,'props':{**p,'state':code}})
    return matched,skipped
def fit(f,A,names,k,at,covered):
    # Match the six-hour UTC block. Count only complete past 72-hour outcomes.
    cut=at//D*D
    origins=[t for t in range(cut-31*D+f.bins(at)*21600,cut-3*D, D)
             if f.covered_window(t-21600,t+3*D,covered)]
    if len(origins)<14:return None
    local={};region=defaultdict(Counter);pool=defaultdict(Counter);total=Counter()
    for code,x in A.items():
        state=names[code][0]
        hits=local[code]=Counter()
        for t in origins:
            lvl=f.features(x,t,k)[0]
            labels=['n']+[h for h in H if f.count(x[k],t,t+h*3600)]
            for target in (hits,region[state],pool[lvl],total):target.update(labels)
    return local,region,pool,total

def estimate(f,x,state,code,k,at,model):
    if not model:return None
    local,region,pool,total=model
    hist=f.count(x['all'],at-30*D,at)
    if not hist:return None
    lvl,a=f.features(x,at,k)
    group=pool[lvl];area=region[state];county=local[code]
    result=[]
    for h in H:
        common=(total[h]+1)/(total['n']+2)
        # The region prior is the mean county rate, never the statewide chance.
        prior=(area[h]+120*common)/(area['n']+120)
        base=(county[h]+28*prior)/(county['n']+28)
        analog=(group[h]+100*common)/(group['n']+100)
        weight=(.6 if lvl else .15)*group['n']/(group['n']+60)
        p=base*(1-weight)+analog*weight
        result.append([round(p,7),round(base,7),county[h],group[h]])
    return dict(values=result,n=county['n'],matches=group['n'],level=lvl,**a)

def target(f,x,k,t,h):
    return int(f.count(x[k],t,t+h*3600)>0)
def update(rows,p,b,y):
    rows[0]+=1;rows[1]+=y;rows[2]+=(p-y)**2;rows[3]+=(b-y)**2
def scorebox():return [[0,0,0.,0.] for _ in H]
def pack(obj):return gzip.compress(encode(obj),compresslevel=3,mtime=0)
def unpack(blob):return json.loads(gzip.decompress(blob))

def forward(f,db,A,at,covered,current):
    """One immutable compressed batch per issue. Outcomes kept separately."""
    db.execute('CREATE TABLE IF NOT EXISTS county_issues (t INTEGER PRIMARY KEY, predictions BLOB)')
    db.execute('CREATE TABLE IF NOT EXISTS county_results (t INTEGER,h INTEGER,verified INTEGER,positives BLOB,PRIMARY KEY(t,h))')
    db.execute('CREATE TABLE IF NOT EXISTS county_totals (id INTEGER PRIMARY KEY, totals BLOB)')
    old=db.execute('SELECT totals FROM county_totals WHERE id=1').fetchone()
    totals=unpack(old[0]) if old else {k:{} for k in KINDS}
    for hidx,h in enumerate(H):
        due=db.execute('''SELECT i.t,i.predictions FROM county_issues i LEFT JOIN county_results r
            ON i.t=r.t AND r.h=? WHERE r.t IS NULL AND i.t>=? AND i.t<=?''',(h,at-45*D,at-2*D-h*3600))
        for t,blob in due.fetchall():
            if not f.covered_window(t,t+3600*h,covered):continue
            batch=unpack(blob)
            if any(code not in A for code in batch):continue
            positive={k:[] for k in KINDS}
            for code,values in batch.items():
                for k in KINDS:
                    p,b=values[k][hidx];y=target(f,A[code],k,t,h)
                    if y:positive[k].append(code)
                    update(totals[k].setdefault(code,scorebox())[hidx],p,b,y)
            db.execute('INSERT INTO county_results VALUES (?,?,?,?)',(t,h,at,pack(positive)))
    db.execute('INSERT OR REPLACE INTO county_totals VALUES (1,?)',(pack(totals),))
    batch={code:{k:[v[:2] for v in e[k]['values']] for k in KINDS} for code,e in current.items() if e.get('road') and e.get('flood')}
    db.execute('INSERT INTO county_issues VALUES (?,?)',(at,pack(batch)))
    return totals,[[t,unpack(blob)] for t,blob in db.execute('SELECT t,predictions FROM county_issues WHERE t<? ORDER BY t DESC LIMIT 4',(at,))][::-1]

def build(f,site,rows,at,states,covered,db,archived):
    names,aliases=lookup(site,states)
    matched,skipped=assign(rows,aliases)
    A=f.series(matched,names);sources=f.evidence(matched,at,names)
    areas={};cut=at//D*D
    for code,(st,name) in names.items():
        x=A[code]
        areas[code]=dict(state=st,name=name,history=f.count(x['all'],at-30*D,at),products=sources[code])
    for k in KINDS:
        model=fit(f,A,names,k,at,covered)
        for code,e in areas.items():e[k]=estimate(f,A[code],e['state'],code,k,at,model)
    scores={k:{} for k in KINDS};prior=[]
    if archived:
        # Freeze the fit before the held-out week. No outcome after the archive cutoff.
        start=cut-7*D+f.bins(at)*21600
        for k in KINDS:
            model=fit(f,A,names,k,start,covered)
            for t in range(start,cut,D):
                for code,x in A.items():
                    r=estimate(f,x,names[code][0],code,k,t,model)
                    if not r:continue
                    for i,h in enumerate(H):
                        if t+h*3600>cut or not f.covered_window(t-21600,t+h*3600,covered):continue
                        p,b=r['values'][i][:2]
                        update(scores[k].setdefault(code,scorebox())[i],p,b,target(f,x,k,t,h))
    else:
        scores,prior=forward(f,db,A,at,covered,areas)
    data=dict(version='county-1',t=at,archived=archived,areas=areas,scores=scores,prior=prior,
              matched=len(matched),unmatched=skipped,eligible=sum(bool(a['road']) for a in areas.values()))
    write_atomic(site/'foresight'/'counties.gz',pack(data))
    print('County estimates:',data['eligible'],'of',len(areas),'areas;',len(matched),'matched rows,',skipped,'excluded')
    return 'counties.gz'
