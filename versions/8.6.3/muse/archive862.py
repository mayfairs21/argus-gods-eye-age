"""Collect the exact weather subset for the packaged 8.6.2 hindcast, outside the web root."""
import sys
from chaos862 import *
if __name__=='__main__':
    work=Path(sys.argv[1]).resolve()
    if work.is_relative_to(ROOT):raise ValueError('Use a private cache outside the app')
    d=read(OUT/'pilot-score.json')
    cycles=NEW+['2026123106']+d['cycles']
    store=work/'hrrr'
    hrrr.collect(store,cycles,6)
    for c in NEW:hrrr.context(store,c)
    with hrrr.cf.ThreadPoolExecutor(5) as pool:
        results=list(pool.map(hrrr.one,[(store,c,1,FIPS) for c in cycles]))
        if not all(results):raise ValueError('Missing forecast tendencies')
    if not gefs.collect(work/'gefs',NEW+['2026123106']+list(d['cases'])):raise ValueError('Missing ensemble members')
    if not gefs.collect(work/'gefs',cycles,5,(1,),('soil','rain')):raise ValueError('Incomplete wetness series')
