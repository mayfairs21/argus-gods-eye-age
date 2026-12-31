"""Loopback launcher, Python 3.9+. No package installation or API keys."""
import http.server as http, webbrowser, os, argparse, urllib.parse
from pathlib import Path
ROOT=Path(__file__).resolve().parent
import re,urllib.request,datetime,threading,time,json
# Only the pre-existing feed names from the release are accepted.
URLS=dict(re.findall(r"^\s*(\w+):\s*'(https://[^']+)'", (ROOT/'feeds.js').read_text(encoding='utf8').split('const definitions')[0],re.M))
URLS["nims"]="https://api.waterdata.usgs.gov/nims/v0/cameras"
URLS['nhcactive']='https://www.nhc.noaa.gov/CurrentStorms.json'
for layer in (1,2,3,33,5,6,7,8,11,16):
 URLS['nhc'+str(layer)]=f'https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather_summary/MapServer/{layer}/query?where=1%3D1&outFields=*&outSR=4326&geometryPrecision=5&f=geojson'
cache={}
locks={k:threading.Lock() for k in URLS}
def local_feed(key):
 with locks[key]:
  prev=cache.get(key)
  if prev and time.monotonic()-prev[0]<60:return prev[1]
  url=URLS[key]
  if key=='cpsc':url+=(datetime.date.today()-datetime.timedelta(days=90)).isoformat()
  req=urllib.request.Request(url,headers={'User-Agent':'Omniscope/8.6.3 (local desktop viewer)','Accept':'application/json,application/geo+json'})
  with urllib.request.urlopen(req,timeout=14) as r:
   data=r.read()
  json.loads(data)
  cache[key]=time.monotonic(),data
  return data
ATLAS=json.loads((ROOT/'atlas/services.json').read_text(encoding='utf8'))
class Local(http.SimpleHTTPRequestHandler):
 def do_GET(self):
  path=urllib.parse.urlsplit(self.path).path
  if path.startswith('/atlas-query/'):
   layer=ATLAS.get(path.split('/')[-1])
   query=urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
   allowed={'where','outFields','outSR','orderByFields','resultRecordCount','geometryPrecision','f','geometry','geometryType','inSR','spatialRel','resultOffset'}
   if not layer or query.get('f')!=['geojson'] or set(query)-allowed:return self.send_error(400)
   try:
    url=layer+'/query?'+urllib.parse.urlencode(query,doseq=True)
    with urllib.request.urlopen(url,timeout=23) as r:data=r.read()
    json.loads(data)
   except Exception:return self.send_error(502)
   self.send_response(200);self.send_header('Content-Type','application/geo+json')
   self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  if not path.startswith('/local-feed/'):return super().do_GET()
  key=path[12:]
  if key not in URLS:return self.send_error(404)
  try:data=local_feed(key)
  except Exception:return self.send_error(502,'Feed unavailable')
  self.send_response(200);self.send_header('Content-Type','application/json')
  self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
 def list_directory(self,path):self.send_error(403)
 def translate_path(self,path):
  p=Path(super().translate_path(path)).resolve()
  if not p.is_relative_to(ROOT) or any(s.startswith('.') or s=='muse' for s in p.relative_to(ROOT).parts):return str(ROOT/'_not_served_')
  return str(p)
 def end_headers(self):
  self.send_header('Cache-Control','no-cache')
  super().end_headers()
if __name__=='__main__':
 a=argparse.ArgumentParser()
 a.add_argument('--port',type=int,default=0);a.add_argument('--no-browser',action='store_true')
 args=a.parse_args();os.chdir(ROOT)
 with http.ThreadingHTTPServer(('127.0.0.1',args.port),Local) as s:
  url='http://127.0.0.1:%d/'%s.server_port
  print('Omniscope 8.6.3   '+url+'   Keep this window open. Press Ctrl+C to stop.',flush=True)
  if not args.no_browser:webbrowser.open(url)
  try:s.serve_forever()
  except KeyboardInterrupt:pass
