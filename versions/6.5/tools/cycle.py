"""Refresh public history, then issue forecasts. For manual use or a persistent VM."""
import argparse,os,subprocess,sys,time
from pathlib import Path
here=Path(__file__).resolve().parent
root=here.parent
p=argparse.ArgumentParser()
p.add_argument('--site',type=Path,default=root/'site')
p.add_argument('--data',type=Path)
p.add_argument('--loop',action='store_true')
a=p.parse_args()
history=os.environ.get('AGE_HISTORY_STATE',str(root/'state/history.sqlite3'))
forecast=os.environ.get('AGE_FORESIGHT_STATE',str(root/'state/foresight.sqlite3'))
signals=os.environ.get('AGE_SIGNALS')
while True:
    started=time.time()
    base=['--site',str(a.site)]+(['--data',str(a.data)] if a.data else [])
    r=subprocess.run([sys.executable,str(here/'record.py'),*base,'--state',history])
    f=subprocess.run([sys.executable,str(here/'foresight.py'),*base,'--state',forecast]+(['--signals',signals] if signals else []))
    if not a.loop:sys.exit(f.returncode or r.returncode)
    print('History status',r.returncode,'Forecast status',f.returncode,'Next attempt in 15 minutes or less.',flush=True)
    time.sleep(max(5,900-(time.time()-started)))
