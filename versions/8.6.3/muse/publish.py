"""Copy the public application into a fresh Cloudflare staging directory."""
import shutil,sys,json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
out=Path(sys.argv[1]).resolve()
assert not out.exists() and root not in out.parents, 'Use a fresh directory outside the application.'
out.mkdir(parents=True)
allowed=set('assets atlas data diplomat foresight history planning recovery vendor'.split())
for p in root.iterdir():
 if p.is_dir() and p.name in allowed:shutil.copytree(p,out/p.name)
 elif p.is_file() and p.suffix in {'.js','.css','.html','.json','.txt'}:shutil.copy(p,out/p.name)
atlas=out/'atlas'
(atlas/'files.json').write_text(json.dumps(sorted(p.relative_to(atlas).as_posix() for p in atlas.rglob('*') if p.is_file() and p!=atlas/'files.json')),encoding='utf8')
files=[p for p in out.rglob('*') if p.is_file()]
assert all(p.stat().st_size<25*1024*1024 for p in files)
print(len(files),'files; maximum bytes',max(p.stat().st_size for p in files))
