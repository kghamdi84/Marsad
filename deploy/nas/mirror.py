"""Copy a static web app from its live address into a folder, file by file (hosting phase 5).

Usage: python3 mirror.py <base url> <output folder> [extra path ...]

Starts from "/" and the extra paths, then follows every quoted path in HTML, JavaScript, CSS and JSON that
looks like a file of the site (scripts, styles, fonts, images, manifests). Fails if the home page cannot be
fetched, so a half copy never replaces a good one. Standard library only.
"""

import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

EXT = r"(?:js|mjs|css|woff2?|ttf|otf|png|jpe?g|svg|ico|webp|gif|webmanifest|json|txt|wasm|map)"
# Quoted or url()-wrapped references: "/assets/a.js", "assets/a.js", "static/chunks/x.js", url(/fonts/a.woff2)
REF = re.compile(r"""["'`(]\s*((?:\.{0,2}/)?(?:[A-Za-z0-9_@~\-.]+/)*[A-Za-z0-9_@~\-.%]+\.""" + EXT + r""")(?:[?#][^"'`)\s]*)?\s*["'`)]""")
TEXT = (".html", ".js", ".mjs", ".css", ".json", ".webmanifest", ".txt")


def main() -> int:
    base, out = sys.argv[1].rstrip("/"), sys.argv[2]
    seeds = ["/"] + [p if p.startswith("/") else "/" + p for p in sys.argv[3:]]
    seen, queue, saved, missing = set(), list(seeds), 0, []
    while queue:
        path = queue.pop()
        if path in seen:
            continue
        seen.add(path)
        try:
            req = urllib.request.Request(base + path, headers={"User-Agent": "nas-mirror/1"})
            with urllib.request.urlopen(req, timeout=30) as r:
                body = r.read()
                ctype = r.headers.get("Content-Type", "")
        except urllib.error.HTTPError as e:
            if path == "/":
                print(f"home page failed: HTTP {e.code}")
                return 1
            missing.append(f"{path} ({e.code})")
            continue
        except Exception as e:  # noqa: BLE001
            if path == "/":
                print(f"home page failed: {e}")
                return 1
            missing.append(f"{path} ({e})")
            continue
        if path != "/" and "text/html" in ctype and not path.endswith(".html"):
            # An SPA fallback answered for a file that does not exist.
            missing.append(f"{path} (fallback page)")
            continue
        name = "index.html" if path == "/" else urllib.parse.unquote(path.lstrip("/"))
        dest = os.path.join(out, name)
        os.makedirs(os.path.dirname(dest) or out, exist_ok=True)
        with open(dest, "wb") as f:
            f.write(body)
        saved += 1
        if name.endswith(TEXT) or "text" in ctype or "javascript" in ctype or "json" in ctype:
            text = body.decode("utf-8", "ignore")
            for ref in REF.findall(text):
                if "://" in ref:
                    continue
                if ref.startswith("/"):
                    target = ref
                elif ref.startswith("static/") and "/_next/" in path:
                    target = "/_next/" + ref
                else:
                    target = urllib.parse.urljoin(path if path != "/" else "/index.html", ref)
                # Bundlers write some paths relative to the site root ("assets/a.js"), so try that too.
                for t in {os.path.normpath(target), os.path.normpath("/" + ref.lstrip("./"))}:
                    if t.startswith("/") and ".." not in t and t not in seen:
                        queue.append(t)
            # Workbox service workers import their runtime without an extension: define(["./workbox-1a2b"], ...)
            for ref in re.findall(r"[\"']\./(workbox-[0-9a-f]+)[\"']", text):
                if "/" + ref + ".js" not in seen:
                    queue.append("/" + ref + ".js")
    print(f"saved {saved} files")
    for m in missing:
        print(f"skipped {m}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
