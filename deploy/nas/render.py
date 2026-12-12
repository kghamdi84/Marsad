"""Fill the base64 placeholders in each compose.tmpl.yaml and write compose.yaml beside it (phase 5)."""
import base64, pathlib
here = pathlib.Path(__file__).parent
mirror = base64.b64encode((here / "mirror.py").read_bytes()).decode()
for app in ("marsad",):
    d = here
    s = (d / "compose.tmpl.yaml").read_text()
    s = s.replace("__MIRROR_PY_B64__", mirror).replace("__NGINX_CONF_B64__", base64.b64encode((d / "nginx.conf").read_bytes()).decode())
    (d / "compose.yaml").write_text(s)
    print(app, len(s), "bytes")
