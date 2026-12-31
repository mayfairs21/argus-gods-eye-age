"""Optional same-origin NOAA fallback for sites published from Muse."""
import time
from concurrent.futures import ThreadPoolExecutor
import requests

def refresh(save):
    def read(key):
        endpoint='https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather_summary/MapServer/'
        url='https://www.nhc.noaa.gov/CurrentStorms.json' if key=='active' else endpoint+str(key)+'/query?where=1%3D1&outFields=*&outSR=4326&geometryPrecision=5&f=geojson'
        try:
            r=requests.get(url,timeout=(4,12))
            r.raise_for_status()
            data=r.json()
            if not isinstance(data.get('activeStorms' if key=='active' else 'features'),list):return None
            if data.get('error') or data.get('exceededTransferLimit') or (data.get('properties') or {}).get('exceededTransferLimit'):return None
            return data
        except (requests.RequestException,ValueError,AttributeError):
            return None
    keys=['active',1,2,3,33,5,6,7,8,11,16]
    with ThreadPoolExecutor(max_workers=4) as pool:
        data={str(k):v for k,v in zip(keys,pool.map(read,keys)) if v is not None}
    if not data:raise ValueError('NOAA unavailable')
    save('hurricane.json',{'checked':int(time.time()),'products':data})
    return len(data)
