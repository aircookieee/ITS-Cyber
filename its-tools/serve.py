"""Local preview server for this project that tells the browser not to cache.

python its-tools/serve.py [port]

The site is at /site/ and the test pages at /tests/.
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 4180
root = Path(__file__).resolve().parent
handler = partial(NoCacheHandler, directory=str(root))
print(f"Serving {root} at http://127.0.0.1:{port}/site/ (tests in /tests/)", flush=True)
ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()
