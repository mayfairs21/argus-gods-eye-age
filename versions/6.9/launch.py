"""Serve only the public site folder on this computer."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from pathlib import Path
import webbrowser,sys,re,json,urllib.request,datetime
root=Path(__file__).resolve().parent/'site'
# Only named public feeds already declared in the distribution are supported.
js=(root/'feeds.js').read_text(encoding='utf-8').split('// Polling periods')[0]
feeds=dict(re.findall(r"^  (\w+):\s*'(https://[^']+)'",js,re.M))
class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if not self.path.startswith('/local-feed/'):return super().do_GET()
        key=self.path[len('/local-feed/'):]
        if key not in feeds or self.headers.get('Host')!='127.0.0.1:'+str(self.server.server_port) or self.headers.get('Sec-Fetch-Site','same-origin') not in ('same-origin','none'):
            return self.send_error(404)
        url=feeds[key]
        if key=='cpsc':url+=(datetime.datetime.now(datetime.timezone.utc).date()-datetime.timedelta(days=90)).isoformat()
        try:
            req=urllib.request.Request(url,headers={'User-Agent':'Omniscope/6.9 (public data viewer)','Accept':'application/json, application/geo+json, */*'})
            with urllib.request.urlopen(req,timeout=13) as response:
                result=response.read(25000001)
            if len(result)>25000000:raise ValueError('Payload too large')
            json.loads(result)
        except Exception:return self.send_error(502,'Source unavailable')
        self.send_response(200)
        self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(result)))
        self.end_headers()
        try:self.wfile.write(result)
        except (ConnectionResetError,BrokenPipeError):pass
    def end_headers(self):
        self.send_header("Cache-Control","no-cache")
        self.send_header("X-Content-Type-Options","nosniff")
        super().end_headers()
    def log_message(self,fmt,*args):
        if len(args)>1 and str(args[1]) not in ['200','304']:super().log_message(fmt,*args)
    def list_directory(self,path):self.send_error(404)
def run():
    if not (root/'index.html').exists():raise SystemExit('Extract the entire ZIP first.')
    handler=partial(Handler,directory=str(root))
    try:server=ThreadingHTTPServer(('127.0.0.1',8840),handler)
    except OSError:server=ThreadingHTTPServer(('127.0.0.1',0),handler)
    url='http://127.0.0.1:%s/'%server.server_port
    print('Omniscope 6.9   '+url+'   |   Press Ctrl+C to stop.',flush=True)
    if '--no-browser' not in sys.argv:webbrowser.open(url)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
if __name__=='__main__':run()
