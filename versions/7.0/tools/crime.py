"""Agency-level forecasts of reported offenses, with chronological evaluation."""
import argparse,csv,datetime as dt,json,math,os,re,sqlite3,time,urllib.parse,urllib.request
from collections import defaultdict
from statistics import mean
from record import root,Path,write_atomic,encode
DATA=root/'tools/crime-data'
FBI='https://api.usa.gov/crime/fbi/cde/LATEST/summarized/agency/TN0830100/'
CATEGORIES={'V':'Violent Crime','P':'Property Crime','BUR':'Burglary','MVT':'Stolen Vehicle','ROB':'Robbery','LAR':'Larceny','ASS':'Aggravated Assault'}
def month(s):
    t=dt.datetime.strptime(s,'%Y-%m')
    return t.year*12+t.month-1
def label(i,f):
    return str(i) if f==1 else f'{i//12}-{i%12+1:02d}'
def forecast(series,f,lead):
    # No error may inform a forecast before its outcome was observable.
    y=list(series.values());dates=list(series)
    if not 1<=lead<=(2 if f==1 else 4) or len(y)<(10 if f==1 else 48):return None
    if any(b!=a+1 for a,b in zip(dates,dates[1:])):return None
    trials=[]
    for n in range(3 if f==1 else 24,len(y)+1):
        target=n+lead-1
        base=y[n-1] if f==1 else y[target-12]
        smooth=mean(y[n-3:n]) if f==1 else .5*mean(y[n-6:n])+.25*(base+y[target-24])
        seen=[r for r in trials if r[0]<n]
        # Shrink the two weights toward equal shares in small samples.
        a=sum(abs(r[1]-r[2]) for r in seen);b=sum(abs(r[1]-r[3]) for r in seen)
        w=.5+(a/(a+b)-.5)*len(seen)/(len(seen)+6) if a+b else .5
        pred=round(base*(1-w)+smooth*w)
        if target<len(y):trials.append((target,y[target],base,smooth,pred))
    errors=sorted(abs(r[1]-r[4]) for r in trials)
    width=errors[math.ceil(len(errors)*.8)-1]
    return dict(point=pred,lo=max(0,pred-width),hi=pred+width,baseline=base,weight=round(w*100),
        n=len(trials),mae=round(mean(errors),2),ref=round(mean(abs(r[1]-r[2]) for r in trials),2),
        tests=[[label(dates[t],f),p,b,v] for t,v,b,s,p in trials])
def import_csv(path,now,county_names=None):
    result=defaultdict(dict)
    with open(path,encoding='utf-8-sig',newline='') as f:
        rd=csv.DictReader(f)
        field='fips' if county_names is not None else 'ori'
        if rd.fieldnames!=[field,'month','category','count']:raise ValueError('Unexpected columns')
        for row in rd:
            ori,m,code,value=(row[x] for x in rd.fieldnames)
            valid_area=ori in county_names if county_names is not None else re.fullmatch(r'[A-Z]{2}[A-Z0-9]{7}',ori)
            if (None in row or not valid_area or code not in CATEGORIES or
                not re.fullmatch(r'\d{4}-\d\d',m) or not re.fullmatch(r'\d{1,8}',value)):raise ValueError('Invalid aggregate')
            i=month(m);target=result[(ori,code)]
            if i in target or i>=now:raise ValueError('Duplicate or unfinished month')
            target[i]=int(value)
    return result
def fbi_series(data,now):
    subjects=[(k[:-9],v) for k,v in data['offenses']['actuals'].items() if k.endswith(' Offenses')]
    if len(subjects)!=1:raise ValueError('Ambiguous agency')
    name,counts=subjects[0];pop=data['populations']['participated_population'][name]
    result={}
    for k,v in counts.items():
        if not re.fullmatch(r'\d\d-\d{4}',k):continue
        t=month(k[3:]+'-'+k[:2])
        if t<now and type(v) in (int,float) and 0<=v<10**8 and v==int(v) and float(pop.get(k) or 0)>0:result[t]=int(v)
    if not result:raise ValueError('No reported months')
    return result
def government(key,now,clock,db):
    for code in ['V','P','BUR','MVT','ROB']:
        prior=db.execute('select ts,body from cache where code=?',(code,)).fetchone()
        if prior and 0<=clock-prior[0]<86400:
            yield code,{int(k):v for k,v in json.loads(prior[1]).items()};continue
        try:
            end=label(now-1,12)
            url=FBI+code+'?'+urllib.parse.urlencode({'from':'01-2018','to':end[-2:]+'-'+end[:4],'API_KEY':key})
            with urllib.request.urlopen(url,timeout=12) as res:rows=fbi_series(json.load(res),now)
            db.execute('insert or replace into cache values(?,?,?)',(code,clock,encode(rows)))
            yield code,rows
        except Exception:yield code,None
def build(today,clock,db,custom=None,key=None,preview=False,county_file=None):
    db.executescript('''create table if not exists cache(code text primary key,ts integer,body blob);
    create table if not exists issues(source text,ori text,category text,target integer,issued integer,
    point integer,base integer,lo integer,hi integer,actual integer,checked integer,primary key(source,ori,category,target));''')
    now=month(today.isoformat()[:7]);cards=[];warnings=[]
    def add(area,name,series,f,source,url,ori=''):
        series=dict(sorted(series.items()))
        if not series:return
        last=max(series);lead=2 if f==1 else now+1-last
        if f==12 and source=='Little Rock Police Department':lead=1
        model=forecast(series,f,lead)
        ledger=[]
        if f==12 and ori:
            for i,v in series.items():
                db.execute('update issues set actual=?,checked=? where source=? and ori=? and category=? and target=? and actual is null',(v,clock,source,ori,name,i))
            if model:
                db.execute('insert or ignore into issues values(?,?,?,?,?,?,?,?,?,null,null)',(source,ori,name,last+lead,clock,model['point'],model['baseline'],model['lo'],model['hi']))
            ledger=[[label(t,f),at,p,b,y,lo,hi] for t,at,p,b,y,lo,hi in db.execute('select target,issued,point,base,actual,lo,hi from issues where source=? and ori=? and category=? order by target desc',(source,ori,name))]
        cards.append(dict(area=area,category=name,frequency=f,through=label(last,f),target=label(last+lead,f),
            source=source,url=url,series=[[label(i,f),v] for i,v in series.items()],model=model,ledger=ledger,
            status='Historical replay' if source.startswith('Little Rock') else 'Annual pilot' if f==1 else 'Monthly pilot'))
    if county_file:
        try:
            from counties import lookup
            import gzip
            names,_=lookup(root/'site',{r[1] for r in json.load(gzip.open(root/'site/assets/states.bin'))})
            for (fips,code),values in import_csv(county_file,now,names).items():
                st,name=names[fips]
                add(name+', '+st,CATEGORIES[code],values,12,'County totals CSV','',fips)
                cards[-1]['fips']=fips
        except (OSError,ValueError,TypeError,csv.Error):warnings.append('County file unavailable or invalid. County import withheld.')
    if custom:
        try:
            for (ori,code),series in import_csv(custom,now).items():
                add(ori+' · monthly import',CATEGORIES[code],series,12,'Agency CSV','',ori)
        except (OSError,ValueError,TypeError,csv.Error):warnings.append('Agency file unavailable or invalid. Import withheld.')
    if key:
        for code,series in government(key,now,clock,db):
            if not series:warnings.append('FBI monthly data unavailable for '+CATEGORIES[code])
            else:add('Gallatin PD, TN · monthly',CATEGORIES[code],series,12,'FBI Crime Data Explorer','https://cde.ucr.cjis.gov/','TN0830100')
    for name,y in [('Violent Crime',[105,139,127,126,120,148,136,125,97,115,98]),('Property Crime',[432,453,482,560,466,445,320,336,503,397,241])]:
        add('Gallatin PD, TN · annual',name,dict(enumerate(y,2015)),1,'CrimeTally · FBI compilation','https://www.crimetally.com/agency/tn/gallatin-police-department')
    raw=json.loads((DATA/'little-rock.json').read_bytes())
    for name in raw['2024']:
        add('Little Rock, AR · monthly',name,{int(y)*12+i:v for y,d in raw.items() for i,v in enumerate(d[name])},12,
           'Little Rock Police Department','https://www.littlerock.gov/media/22998/part-i-offenses-by-month.pdf')
    states=json.loads((DATA/'states.json').read_bytes())
    import gzip
    labels={s[1]:s[0] for s in json.load(gzip.open(root/'site/assets/states.bin'))}
    for k,r in states.items():
        r['name']=labels[k]
        r['models']=[forecast({int(y):v[i] for y,v in sorted(r['annual'].items())},1,2)
                     if k not in ('ND','FL') else None for i in [1,2]]
    return dict(states=states,target=2027,asOf=today.isoformat(),cards=cards,warnings=warnings,preview=preview)
def main():
    p=argparse.ArgumentParser()
    p.add_argument('--site',type=Path,default=root/'site')
    p.add_argument('--snapshot',action='store_true');a=p.parse_args()
    state=Path(os.environ.get('AGE_CRIME_STATE',root/'state/crime.sqlite3'))
    if not a.snapshot:state.parent.mkdir(parents=True,exist_ok=True)
    db=sqlite3.connect(':memory:' if a.snapshot else state)
    today=dt.date(2026,12,28) if a.snapshot else dt.datetime.now(dt.timezone.utc).date()
    with db:
        d=build(today,int(time.time()),db,None if a.snapshot else os.getenv('AGE_CRIME_CSV'),None if a.snapshot else os.getenv('FBI_CDE_API_KEY'),a.snapshot,None if a.snapshot else os.getenv('OMNISCOPE_COUNTY_CRIME_CSV'))
    db.close()
    folder=a.site/'foresight';folder.mkdir(exist_ok=True)
    import io
    buf=io.StringIO();w=csv.writer(buf)
    w.writerow(['state','year','population','violent_estimate','property_estimate','agency_reporting_pct','source_note','source_url'])
    for k,r in sorted(d['states'].items()):
        for year in range(2010,2026):
            w.writerow([k,year,*r['annual'].get(str(year),['','','','','missing']),'https://www.crimetally.com/state-crime-rates/'+k.lower()])
    write_atomic(folder/'state-crime.csv',buf.getvalue().encode())
    write_atomic(folder/'crime.json',encode(d))
    print(len(d['cards']),'crime series',d['warnings'])
if __name__=='__main__':main()
