#!/usr/bin/env bash
# Run under the existing build lock before static deployment. Does not deploy.
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
site=${1:-"$here/site"}
inputs=${2:-"$site/data"}
exec python3 "$here/tools/cycle.py" --site "$site" --data "$inputs"
