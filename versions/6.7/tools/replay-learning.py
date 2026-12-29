"""Diagnostic only. Train on earlier products and evaluate later archived windows."""
import json,gzip
from pathlib import Path
from collections import defaultdict
import foresight as f,learning as L
from record import day
site=Path(__file__).resolve().parents[1]/'site'
view=json.loads((site/'foresight/index.json').read_bytes())
idx=json.loads((site/'history/index.json').read_bytes())
cut=view['t']//f.D*f.D
split=cut-3*f.D
events=f.load(site,idx,cut)
A=f.series([r for r in events if r['category']=='storm_report'],view['states'])
print('Single split at',day(split),'UTC. No later advisories or river context used.')
for k in ['road','flood']:
    log=json.loads(gzip.decompress((site/'foresight'/(k+'-replay.gz')).read_bytes()))['rows']
    training=defaultdict(list);holdout=defaultdict(list)
    for t,state,h,p,b,y in log:
        if t%(h*3600):continue
        level,signals=f.features(A[state],t,k)
        row=dict(t=t,y=y,p=[p],x=L.vector(signals,state,[],k))
        if t+h*3600+2*f.D<=split:training[h].append(row)
        if t>=split:holdout[h].append(row)
    for h in L.H:
        model=L.train(training[h])
        if not model['ready']:
            print(k,h,'insufficient training data',model['n']);continue
        rows=holdout[h]
        results=[L.candidates(model,r['p'][0],r['x']) for r in rows]
        scores=[sum((p[i]-r['y'])**2 for p,r in zip(results,rows))/len(rows) for i in range(3)]
        print(k,h,'training',model['n'],'testing',len(rows),'positive',sum(r['y'] for r in rows),'Brier',*[round(x,6) for x in scores])
