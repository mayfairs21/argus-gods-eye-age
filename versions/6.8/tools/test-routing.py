"""Cross-check browser and VM on the full snapshot plus category boundaries."""
import json,subprocess
from pathlib import Path
from collections import Counter
from classify import classify
site=Path(__file__).resolve().parents[1]/'site'
def load(f):
    data=site/'data';obj=json.loads((data/f).read_bytes())
    if 'age_parts' in obj:obj=json.loads(b''.join((data/k).read_bytes() for k,n in obj['age_parts']))
    return obj['events']
cases={
 'international_military':['U.S. military strikes on Cuba','Russia and Ukraine discuss a ceasefire','North Korea fires missiles towards Japan','China begins military exercises near Taiwan','Cross-border shelling escalates','India Pakistan border tensions rise','NATO warns of Russian escalation'],
 'crime':['Police arrest man in double homicide','Police investigate a shooting in Chicago','Gang members indicted in fraud scheme','Two suspects charged in robbery','Police arrest a soldier after domestic violence','Drug cartel attacked a police station','Carjacking suspect arrested near airport','Bank fraud in Ukraine'],
 'needs_review':['Armed clash / military action: Unknown event','US and China strike a deal','Celebrity legal battle ends','Workers strike for higher pay','Explosions reported with no further information','GDELT conflict event 190 — Washington'],
 'protest':['Student protest in Berlin','Police clash with demonstrators']}
checks=[]
for cat,phrases in cases.items():
    for phrase in phrases:
        e={'title':phrase,'category':'conflict_event'}
        assert classify(e)[0]==cat,(e,classify(e));checks.append(e)
groups={'archive':[e for e in load('events-recent.json') if e['category'] in ('conflict_event','conflict','protest')],
        'UCDP':load('conflict.json'),'GDELT':load('gdelt.json'),'tests':checks}
js="""
const fs=require('fs'),R=require('./routing.js')
const rows=JSON.parse(fs.readFileSync(0,'utf8'))
console.log(JSON.stringify(rows.map(e=>{
 const old=e.category,name=e.title,id=e.id
 const a=R.apply(e)
 if(a.id!==id||a.props.source_category!==old||a.props.source_title!==name||R.apply(a)!==a)throw Error('provenance')
 return a.category
})))
"""
for group,rows in groups.items():
    py=[classify(e)[0] for e in rows]
    browser=json.loads(subprocess.check_output(['node','-e',js],cwd=site,input=json.dumps(rows).encode()))
    print(group,Counter(py))
    if browser!=py:
        wrong=[(a,b,e['title'][:90]) for a,b,e in zip(py,browser,rows) if a!=b]
        raise AssertionError((len(wrong),wrong[:5]))
