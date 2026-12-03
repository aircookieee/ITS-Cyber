"""Local preview server for /tools that tells the browser not to cache.

python .claude/serve.py [port]   (run from the repo root)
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
root = Path(__file__).resolve().parent.parent
handler = partial(NoCacheHandler, directory=str(root))
print(f"Serving {root} at http://127.0.0.1:{port}/tools/", flush=True)
ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()
