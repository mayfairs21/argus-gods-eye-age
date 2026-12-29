#!/usr/bin/env python3
"""Fetch PowerOutage.us county outages -> snapshot for AGE.
Key from env POWEROUTAGE_API_KEY (never commit). No key = no-op."""
import json, os, urllib.request, pathlib
key = os.environ.get("POWEROUTAGE_API_KEY")
if not key:
    print("no POWEROUTAGE_API_KEY; skipping"); raise SystemExit(0)
req = urllib.request.Request(
    "https://poweroutage.us/api/v2/outages/counties?include=fips&minCustomersOut=25",
    headers={"Authorization": f"Bearer {key}"})
data = json.load(urllib.request.urlopen(req, timeout=60))
out = pathlib.Path.home()/"workspace/argus/pages/data/power-outages.json"
out.write_text(json.dumps(data))
print("wrote", out, len(json.dumps(data)))
