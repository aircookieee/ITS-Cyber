# its.cookiebox.moe

The network calculator and Packet Tracer lab builder: plain HTML, CSS and
JavaScript modules, with no build step.

- `site/` is the whole website. `site/index.html` is the home page and
  `site/subnet/` the calculator.
- `tests/` has the test pages, with the sample Packet Tracer labs they read in
  `tests/fixtures/`.

## Working on it

```sh
python its-tools/serve.py
```

Then open http://127.0.0.1:4180/site/ for the site and
http://127.0.0.1:4180/tests/ios.test.html (or any other test page) for the
tests. Each test page prints how many checks passed.

When a script or stylesheet changes, bump the `?v=` date in the pages
(`site/index.html`, `site/404.html`, `site/subnet/index.html`), everywhere in
each file, so browsers and Cloudflare fetch the new copy: files with `?v=` are
cached for a year.

## Deploying

The site runs on aurora in Docker: nginx serves `site/` in the `its-tools`
container, on port 4180 of the host. The Cloudflare Tunnel that already runs
there (the `cloudflared` container) brings it to the internet.

Once, in Cloudflare (Zero Trust > Networks > Tunnels > aurora's tunnel >
Public hostnames), add `its.cookiebox.moe` with service `HTTP` and URL
`192.168.0.101:4180`. Cloudflare creates the DNS record itself.

Then, from this folder in Git Bash, for the first deploy and each update:

```sh
./deploy.sh
```

It copies the site and the Docker files to `~/its-tools` on aurora and runs
`docker compose up -d --build` there. It logs in as the `aurora-claude` host
from `~/.ssh/config`; pass another host as the first argument.

`nginx.conf` sets the caching and `headers.conf` the security headers,
including a Content-Security-Policy: scripts must be files on this site, or
inline with `nonce="CSP_NONCE"`, which nginx swaps for a fresh value on each
request. A new inline script without it is blocked on the server (the local
`serve.py` sends no policy, so check on aurora).
