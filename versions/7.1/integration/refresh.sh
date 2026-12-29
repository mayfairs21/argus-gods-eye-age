#!/usr/bin/env bash
set -euo pipefail
root="$HOME/workspace/argus"
cd "$root"
exec 9> .age.lock
flock -n 9 || { echo "An Omniscope build is still running"; exit 0; }
health() { curl -fsS --max-time 5 -o /dev/null http://127.0.0.1:8087/api/health; }
if ! health; then
  ( cd "$root/project-argus"; exec 9>&-; exec nohup ./run.sh --no-browser ) >backend.log 2>&1 &
  for i in $(seq 1 36); do health && break; sleep 5; done
  health
fi
python3 verify_pack.py
stage=$(mktemp -d "$root/.age-build.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
python3 build_cameras.py
python3 build_pages.py
cp "$HOME/.local/share/osint_tester/cache/cameras/coverage.json" pages/data/camera-health.json
python3 build_coverage.py & a=$!
python3 build_tech.py & b=$!
python3 build_news.py & c=$!
python3 build_disease.py & e=$!
python3 build_layers.py power perimeters gpsjam lightning flock gauges frontline conflict firms milair gdelt & d=$!
ok=1
for pid in "$a" "$b" "$c" "$d" "$e"; do wait "$pid" || ok=0; done
[[ $ok == 1 ]] || { echo 'Incomplete build, deployment cancelled'; exit 1; }
python3 snapshot.py pages/data
cp -R pages/data "$stage/data"
cp -R national-data "$stage/data/us"
python3 -c 'from verify_pack import *;audit(Path(sys.argv[1]))' "$stage/data/us"
if [[ -e redesigned/site/data ]]; then mv redesigned/site/data "$stage/old"; fi
if ! mv "$stage/data" redesigned/site/data; then
  if [[ -e "$stage/old" ]]; then mv "$stage/old" redesigned/site/data; fi
  exit 1
fi
if [[ "${AGE_BUILD_ONLY:-0}" == 1 ]]; then echo "Local build verified. No deployment requested."; exit 0; fi
PYTHONPATH=/opt/muse/skills/custom-connector-setup/bin python3 "$root/deploy_wrap.py" --account-id caa259a1d3732d24eb51e8f16e8fdaf4 --project argus-globe --dir "$root/pages" --branch main
PYTHONPATH=/opt/muse/skills/custom-connector-setup/bin python3 "$root/deploy_wrap.py" --account-id caa259a1d3732d24eb51e8f16e8fdaf4 --project argus-redesigned --dir "$root/redesigned/site" --branch main
