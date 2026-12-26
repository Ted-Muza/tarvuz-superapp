"""Serves the web export of Tarvuz Pro to the browser of check.py: any path gives index.html, as a single-page app needs."""
import http.server, os, sys, threading
ROOT = '/tmp/web-pro'
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def do_GET(self):
        path = self.path.split('?')[0]
        if not os.path.isfile(os.path.join(ROOT, path.lstrip('/'))): self.path = '/index.html'
        return super().do_GET()
    def log_message(self, *a): pass
def serve(root, port=3210):
    global ROOT
    ROOT = root
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv
