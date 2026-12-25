"""Build the public snapshot in a separate output directory."""
import csv, hashlib, hmac, json, os, re, secrets, sys, tempfile
from pathlib import Path
import subprocess
from urllib.parse import quote
from genealib import tree_data

root = Path(__file__).resolve().parents[1]
keyfile = root.parent / "family-atlas-key.txt"
if not keyfile.exists():
    with os.fdopen(os.open(keyfile, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as f:
        print(secrets.token_hex(32), file=f)
key = bytes.fromhex(keyfile.read_text().strip())

def build(label, path):
    raw = path.read_text()
    marked = re.sub(r"(?m)^(0 @(\w+)@ (?:INDI|FAM))$", r"\1\n1 NOTE ATLASREF\2", raw)
    with tempfile.TemporaryDirectory() as folder:
        ged = Path(folder) / "tree.ged"
        ged.write_text(marked)
        data = tree_data(ged, hide_addresses=True)
    def unpack(item):
        notes = [x["text"] for x in item["notes"]]
        marker, = [n for n in notes if n.startswith("ATLASREF")]
        notes.remove(marker)
        return marker[8:], notes
    people = {}
    for item in data['people']:
        ref,notes = unpack(item)
        token = hmac.new(key,(label+ref).encode(),hashlib.sha256).hexdigest()[:32]
        people[item['id']] = dict(ref=ref,token=token,name=item['name'],facts=item['facts'],notes=notes)
    assert len(people)==len(re.findall(r'(?m)^0 @\w+@ INDI$',raw))
    families = []
    for fam in data['families']:
        ref,notes = unpack(fam)
        assert all(i in people for i in fam['partners']+fam['children'])
        families.append(dict(ref=ref,notes=notes,**{k:fam[k] for k in ('partners','children','facts')}))
    grades={}
    if label=='Kompa':
        for r in csv.DictReader((path.parent/'relationships.csv').open()):
            grades[r['child']+'/'+r['parent']]=r['confidence'].replace('_',' ')
    else:
        for r in list(csv.reader((path.parent/'Almon-audit.csv').open()))[1:]:
            if r[7]:grades[r[0]+'/'+r[8]]=r[7]
    return dict(people=people,families=families,grades=grades)

trees = {k:build(k,root/p) for k,p in [('Kompa','kompa/Kompa.ged'),('Almon','almon/Almon-research.ged')]}
output = Path(sys.argv[1])
output.mkdir(exist_ok=True,parents=True)
subprocess.run(['git','diff','--quiet','HEAD','--','kompa','almon'],cwd=root,check=True)
rev = subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip()
paths = subprocess.check_output(['git','ls-files','-z','kompa','almon'],cwd=root).decode().split(chr(0))
for path in filter(None, paths):
    source = root/path
    if source.resolve()!=source: raise ValueError(path)
    family,name = path.split('/',1)
    search = source.read_text(errors='replace') if name.endswith('.md') else ''
    url = 'https://raw.githubusercontent.com/bkompa/family_trees/'+rev+'/'+quote(path)
    if path in {'almon/documents/Chinon/'+x for x in ('57.jpg','180.jpg','Signature.png')}:
        url = None
    trees[family.title()].setdefault('files',[]).append([name,url,search])
(output/'trees.json').write_text(json.dumps(trees,ensure_ascii=False))
