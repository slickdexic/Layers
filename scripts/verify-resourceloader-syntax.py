"""Verify the actual default-minified JavaScript served by a development wiki."""

import argparse
import gzip
import json
from pathlib import Path
import subprocess
from urllib.parse import urlencode
from urllib.request import build_opener, HTTPRedirectHandler, ProxyHandler, Request


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        raise RuntimeError(f"Unexpected HTTP redirect ({code})")


def verify(url, module, opener):
    query = urlencode({"modules": module, "only": "scripts", "lang": "en", "skin": "vector"})
    request = Request(url.rstrip("/") + "/load.php?" + query, headers={"Accept-Encoding": "gzip"})
    with opener.open(request, timeout=90) as response:
        body = response.read()
        encoding = response.headers.get("Content-Encoding")
        if response.status != 200 or not body or "javascript" not in response.headers.get("Content-Type", ""):
            raise RuntimeError("Missing JavaScript response")
    if encoding == "gzip":
        body = gzip.decompress(body)
    result = subprocess.run(["node", "--check", "-"], input=body, capture_output=True)
    if result.returncode != 0:
        details = result.stderr.decode("utf-8", errors="replace").splitlines()
        error = next((line for line in details if "SyntaxError:" in line), "JavaScript syntax check failed")
        raise RuntimeError(error)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://localhost:8080/", help="Root URL of the development wiki")
    parser.add_argument("--module", action="append", help="Check this module (repeatable, default all JavaScript modules)")
    args = parser.parse_args()
    manifest = json.loads((Path(__file__).resolve().parents[1] / "extension.json").read_text(encoding="utf-8"))
    available = {name for name, value in manifest["ResourceModules"].items() if value.get("scripts") or value.get("packageFiles")}
    modules = args.module or sorted(available)
    if any(module not in available for module in modules):
        parser.error("Select a JavaScript module from extension.json")
    opener = build_opener(ProxyHandler({}), NoRedirect())
    failures = 0
    for module in modules:
        try:
            verify(args.url, module, opener)
            print(f"PASS {module}", flush=True)
        except (OSError, RuntimeError, ValueError) as error:
            print(f"FAIL {module}: {error}", flush=True)
            failures += 1
    print(f"{len(modules) - failures}/{len(modules)} modules passed")
    return int(failures > 0)


if __name__ == "__main__":
    raise SystemExit(main())
