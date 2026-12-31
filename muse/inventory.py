"""Normalize public EIA workbooks. Usage: inventory.py monthly.xlsx annual.zip utility.zip generation.zip [...]"""
from pathlib import Path
from python_calamine import CalamineWorkbook as Workbook
from collections import defaultdict,Counter
import sys,zipfile,io,calendar,json,re,math,os,datetime,hashlib
OUT=Path(os.getenv('ATLAS_OUT',Path(__file__).resolve().parents[1]/'atlas'))
def save(name,value):
 p=OUT/name;p.parent.mkdir(exist_ok=True,parents=True)
 t=p.with_suffix('.part'); t.write_text(json.dumps(value,separators=(',',':'),ensure_ascii=False,allow_nan=False),encoding='utf8');t.replace(p)
def clean(x):
 if isinstance(x,float) and x.is_integer():return str(int(x))
 return str(x).strip() if x is not None else ''
def number(x):
 try:
  v=float(x);return v if math.isfinite(v) else None
 except (ValueError,TypeError):return None
def book(file,key):
 with zipfile.ZipFile(file) as z:
  return Workbook.from_filelike(io.BytesIO(z.read(next(n for n in z.namelist() if n.lower().startswith(key.lower()) and n.endswith('.xlsx')))))
def rows(w,i,skip):
 yield from iter_from(w.get_sheet_by_index(i,load_merged_cells=False).iter_rows(),skip)
def iter_from(it,skip):
 for i,r in enumerate(it):
  if i>=skip:yield r
def kind(f,t):
 if 'Pumped' in t or f=='WAT' and 'Storage' in t:return 'Pumped hydro'
 if 'Batter' in t:return 'Battery'
 for k,v in fuels.items():
  if f in v.split():return k
 return 'Other'
fuels={'Nuclear':'NUC','Hydro':'WAT','Gas':'NG BFG OG','Coal':'ANT BIT LIG SUB WC RC SC','Oil':'DFO JF KER PC RFO WO SGP LPG','Solar':'SUN','Wind':'WND','Geothermal':'GEO','Biomass':'AB BLQ LFG MSW OBG OBL OBS SLW WDL WDS WDL WDS WST'}
def states(file):
 d=defaultdict(dict);w=book(file,'Reliability_')
 for r in rows(w,2,3):
  if len(clean(r[1]))==2:d[r[1]].update(year=int(r[0]),saidi=number(r[3]),saifi=number(r[4]))
 for r in rows(book(file,'Net_Metering_'),2,3):
  if r[1] in d:d[r[1]]['netMW']=number(r[101])
 sums=defaultdict(lambda:[0,0])
 w=book(file,'Sales_Ult_Cust_')
 for i in [0,1]:
  for r in rows(w,i,3):
   if r[4]!='Bundled' or r[6] not in d or number(r[21])==None or number(r[22])==None:continue
   s=sums[r[6]];s[0]+=float(r[21]);s[1]+=float(r[22])
 for k,(rev,mwh) in sums.items():
  if mwh:d[k]['cents']=round(100*rev/mwh,3)
 return d
def build(monthly,annual,utility,*production):
 owners=defaultdict(set);operators={};ba={};stable=defaultdict(float);exclude=set();supp={}
 for r in rows(book(annual,'4___Owner'),0,2):
  if clean(r[7]):owners[clean(r[2])].add(clean(r[7]))
 for r in rows(book(annual,'2___Plant'),0,2):
  operators[clean(r[2])]=clean(r[1]);ba[clean(r[2])]=clean(r[12])
 a=book(annual,'3_1_Generator')
 yr=int(re.search('20[0-9]{2}',next(rows(a,0,0))[0]).group())
 for r in rows(a,0,2):
  k=clean(r[2]);supp[k,clean(r[6])]=[clean(x) for x in r[33:39] if clean(x)]
  if not number(r[26]) or number(r[26])>=yr or clean(r[20])!='N' or not number(r[15]):exclude.add(k)
  else:stable[k]+=float(r[15])
 for r in rows(a,2,2):
  if number(r[28])==yr:exclude.add(clean(r[2]))
 print('Annual',yr,len(stable),flush=True)
 w=Workbook.from_path(str(monthly));entities={};units=defaultdict(list);counts=Counter();seen=set()
 period=next(rows(w,0,0))[0].split('as of ')[-1].strip()
 for i,n in enumerate(w.sheet_names):
  mode=n.split('_')[0]
  h=[clean(t).replace('\n',' ') for t in next(rows(w,i,2))]
  assert h[2]=='Plant ID' and h[12]=='Nameplate Capacity (MW)' and 'Latitude' in h,(n,h)
  for r in rows(w,i,3):
   k=clean(r[2]);gid=clean(r[10])
   if not k.isdigit():continue
   key=(k,gid,mode)
   if key in seen: raise ValueError(('Duplicate unit',key))
   seen.add(key);counts[n]+=1
   stat=clean(r[h.index('Status')]) if 'Status' in h else mode
   group={'Operating':'Existing','Retired':'Retired','Planned':'Under construction' if 'under construction' in stat.lower() else 'Proposed','Canceled or Postponed':'Canceled / postponed'}[mode]
   y=number(r[h.index('Latitude')]);x=number(r[h.index('Longitude')])
   v=entities.setdefault(k,dict(id=k,name=clean(r[3]),state=clean(r[6]),county=clean(r[7]),ba=clean(r[8]) or ba.get(k,''),x=x,y=y,groups={},fuels=[],mw=None))
   if v['x']==None and x!=None:v.update(x=x,y=y)
   t=clean(r[15]);f=clean(r[16]);cat=kind(f,t);mw=number(r[12])
   if group=='Existing' and mw!=None:v['mw']=round((v['mw'] or 0)+mw,4)
   cats=v['groups'].setdefault(group,[])
   if cat not in cats:cats.append(cat)
   if cat not in v['fuels']:v['fuels'].append(cat)
   op=clean(r[19]) if 'Operation Year' in ' '.join(h) or 'Operating Year' in h else ''
   ret=clean(r[21]) if mode in ('Operating','Retired') else ''
   units[k].append([gid,group,cat,mw,t,f,op,ret,stat,clean(r[1]),supp.get((k,gid),[]) if mode=='Operating' else []])
 print(period,len(entities),counts,flush=True)
 hist=defaultdict(dict);periods=[]
 for path in production:
  w=book(path,'EIA923_Schedules_2_3_4_5')
  month=int(re.search(r'_M_(\d+)_',zipfile.ZipFile(path).namelist()[0],re.I)[1])
  for i,skip in [(0,5),(1,6)]:
   seq=rows(w,i,0);head=next(r for r in seq if clean(r[0]).lower()=='plant id')
   assert 'Netgen' in head[79] and 'YEAR' in head[96].upper(),head
   for r in seq:
    k=clean(r[0])
    if k not in entities or not number(r[96]):continue
    year=int(r[96]);d=hist[k].setdefault(year,dict(values=[None]*month,mix={},annual=None))
    for j,m in enumerate(r[79:79+month]):
     if number(m)!=None:d['values'][j]=round((d['values'][j] or 0)+float(m),5)
    if number(r[95])!=None:
     f=clean(r[14]);d['mix'][f]=round(d['mix'].get(f,0)+float(r[95]),5)
     d['annual']=round((d['annual'] or 0)+float(r[95]),5)
  periods.append([year,month]);print(year,month,len(hist),flush=True)
 shards=defaultdict(dict)
 for k,v in entities.items():
  d=hist[k].get(yr)
  if d and len(d['values'])==12 and k not in exclude and stable[k] and d['annual']!=None and all(x!=None for x in d['values']):
   d['basis']=round(stable[k],4);d['cf']=round(100*d['annual']/(stable[k]*24*(366 if calendar.isleap(yr) else 365)),4)
  shards[int(k)%128][k]=dict(units=units[k],history=hist[k],owners=sorted(owners[k]),operator=operators.get(k,''))
 stats=states(utility)
 for sh,d in shards.items():save(f'units/{sh}.json',d)
 save('plants.json',dict(period=period,annual=yr,periods=periods,counts=counts,states=stats,rows=list(entities.values()),built=datetime.datetime.now(datetime.timezone.utc).isoformat(),inputs={Path(p).name:hashlib.sha256(Path(p).read_bytes()).hexdigest() for p in [monthly,annual,utility,*production]}))
if __name__=='__main__':build(*sys.argv[1:])
