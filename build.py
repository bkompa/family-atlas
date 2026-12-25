"""Build the encrypted snapshot in a separate output directory."""
import csv, hashlib, hmac, json, os, re, secrets, sys, tempfile
from pathlib import Path
import subprocess
from urllib.parse import quote
from genealib import tree_data
from geography import event_place, timeline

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

from media_titles import media_titles

def attach(t, ged):
    from collections import defaultdict
    blocks = dict(re.findall(r'^0 @(\w+)@ (.*?)(?=^0 |\Z)',ged.read_text(),re.M|re.S))
    files = {name:i for i,(name,_,_) in enumerate(t['files'])}
    members = defaultdict(set)
    names = defaultdict(list)
    for id,p in t['people'].items():
        members[p['ref']].add(id)
        names[p['name'].casefold()].append(id)
        p.update(media={},stories=[])
    for f in t['families']:
        members[f['ref']].update(f['partners']+f['children'])
    def refs(block,tag):
        return re.findall(r'^\d+ '+tag+r' @(\w+)@',block,re.M)
    for ref,ids in members.items():
        base = 'Profile' if ref.startswith('I') else 'Family '+ref
        for source in [ref]+refs(blocks[ref],'SOUR'):
            context = base if source==ref else base+' · cited source '+source
            for obj in [source]+refs(blocks.get(source,''),'OBJE'):
                block=blocks.get(obj,'')
                for name,title in media_titles(block):
                    if name not in files: continue
                    for id in ids:
                        t['people'][id]['media'].setdefault(files[name],[title,context])
    unique={n:ids[0] for n,ids in names.items() if len(ids)==1 and len(n.split())>=2 and len(n)>=9}
    pattern=re.compile(r'(?<!\w)(?:'+'|'.join(map(re.escape,sorted(unique,key=len,reverse=True)))+r')(?!\w)')
    for i,(name,_,text) in enumerate(t['files']):
        if not text: continue
        for j,part in enumerate(re.split(r'\n(?=## )',text)):
            hits={unique[n]:'Name mention · identity unverified' for n in pattern.findall(part.casefold())}
            for ref in sorted(set(re.findall(r'\b[IF]\w*\d\b',part))):
                for id in members.get(ref,()):
                    hits[id]=('Family ' if ref.startswith('F') else 'Profile ')+ref
            for id,reason in hits.items():
                t['people'][id]['stories'].append([i,j,reason])
    for p in t['people'].values():
        p['stories'].sort(key=lambda x:(x[2].startswith('Name'), t['files'][x[0]][0] not in ('Stories.md','Album.md')))
    print(ged.name, sum(bool(p['media']) for p in t['people'].values()),'with media,',sum(bool(p['stories']) for p in t['people'].values()),'with reading')

attach(trees['Kompa'],root/'kompa/Kompa.ged')
attach(trees['Almon'],root/'almon/Almon-research.ged')
for t in trees.values():
    t['credits']={}
    for p in t['people'].values():
        for i,(title,reason) in p['media'].items():
            t['credits'].setdefault(t['files'][i][0],[title,'Tree attachment'])
for row in csv.DictReader((root/'kompa/artifacts.csv').open()):
    trees['Kompa']['credits'][row['file']]=[row['item'],'Catalog · '+row['code'],row['source']]
kompa=trees['Kompa']
for person in kompa['people'].values():
    for index,attachment in person['media'].items():
        path=kompa['files'][index][0]
        if attachment[0] == path:
            attachment[0]=kompa['credits'][path][0] or path
import gzip
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
password=(root.parent/'family-atlas-password.txt').read_bytes().rstrip(b"\r\n")
if not password or (output/'trees.json').exists():
    raise ValueError("Set a password and remove the legacy plaintext release before building")
# Keep the film and tree unlock compatible across data releases.
film = output/'film.bin'
salt = secrets.token_bytes(16)
if film.exists():
    with film.open('rb') as stream:
        salt = stream.read(16)
cipher=AESGCM(hashlib.pbkdf2_hmac('sha256',password,salt,600000))
def seal(name,text):
    nonce=secrets.token_bytes(12)
    (output/(name+'.bin')).write_bytes(salt+nonce+cipher.encrypt(nonce,gzip.compress(text.encode()),name.encode()))
if film.exists():
    # Family originals stay encrypted. No public raw-file URLs are created.
    encrypted = film.read_bytes()
    guide = json.loads(gzip.decompress(cipher.decrypt(encrypted[16:28], encrypted[28:], b'film')))
    attachments = {
        0: ('Mary Ellen Burke Sullivan', 'I222198229762'),
        1: ('Three Sullivan generations', 'I222198229724'),
        2: ('George Sullivan Sr.', 'I222198229724'),
        3: ('Frank Whalen aboard Reliance, 1925', 'I222198229677'),
        6: ('Ida Pearson Dunlap · marker', 'I222198229351'),
        7: ('Marshall Boyd Dunlap · marker', 'I222198229331'),
        9: ('Ogden wedding, 1901', 'I222198229331 I222198229351'),
        14: ('Nannie Eunice Thomas · birth application', 'I222198229585 I222198229822 I222198229839'),
        17: ('John Joseph Almon · school portrait', 'I222198207099'),
        18: ('Adrienne Marie Almon · wedding at Belmont Abbey', 'IADRA I222198207099 I222198207120'),
        20: ('Grace Riddle and Malcolm Dunlap · engagement', 'I222198207224 I222198207236'),
        21: ('Henry Craig Riddle · draft registration', 'I222198229469'),
    }
    tree = trees['Almon']
    people = {p['ref']:p for p in tree['people'].values()}
    tree['familyImages'] = {}
    for path, data in guide['files'].items():
        if not path.startswith('Family-album/'):
            continue
        number = int(Path(path).name.split('-')[0])
        title, refs = attachments.pop(number)
        idx = len(tree['files'])
        tree['files'].append([path, '', ''])
        tree['familyImages'][idx] = data
        tree['credits'][path] = [title, 'Family album']
        for ref in refs.split():
            people[ref]['media'][idx] = [title, 'Family album']
    assert not attachments, 'Missing family album images'
seal('trees',json.dumps(trees,ensure_ascii=False))

template = (Path(os.environ.get('GENEALIB_ROOT','/tmp/gl'))/'index.html').read_text()
for label,path in [('Kompa','kompa/Kompa.ged'),('Almon','almon/Almon-research.ged')]:
    t=trees[label]
    annotations={p['ref']:[f"Family Atlas · {len(p['media'])} pictures and records · {len(p['stories'])} reading links"] for p in t['people'].values()}
    for f in t['families']:
        for child in f['children']:
            ref=t['people'][child]['ref']
            finding=t['grades'].get(f['ref']+'/'+ref)
            if finding:
                annotations[ref].append(f['ref']+' · '+finding)
            else:
                for parent in f['partners']:
                    par=t['people'][parent]
                    annotations[ref].append('Recorded parent · '+par['name']+' · '+t['grades'].get(ref+'/'+par['ref'],'unrated'))
    lines=['0 HEAD' ,'1 CHAR UTF-8']
    for block in re.findall(r'^0 @\w+@ (?:INDI|FAM)\n.*?(?=^0 |\Z)',(root/path).read_text(),re.M|re.S):
        keep=False
        for line in block.splitlines():
            if line.startswith('1 '):
                keep=line.split()[1] in 'NAME SEX FAMC FAMS HUSB WIFE CHIL BIRT DEAT BURI MARR DIV BAPM CHR RESI'.split()
            if line.startswith('0 ') or (keep and (line.startswith('1 ') or line.startswith(('2 DATE ','2 PLAC ','2 PEDI ')))):
                lines.extend(event_place(line) if line.startswith("2 PLAC ") else ["1 RESI" if line.startswith("1 RESI") else line])
        for note in annotations.get(block.split('@')[1],[]):
            lines.append('1 NOTE '+' '.join(note.split()))
    model='\n'.join(lines+['0 TRLR'])
    bridge="""
  const atlasRefs = Object.fromEntries(model.people.map(p=>[p.id,p.atlasRef]));
  const start = Object.keys(atlasRefs).find(id=>atlasRefs[id]===location.hash.slice(1));
  const atlasBack = document.createElement('button');
  atlasBack.textContent='↗ Profile & archive';
  atlasBack.id='atlasBack';
  atlasBack.title='Open the selected person in Family Atlas';
  atlasBack.onclick=()=>location.href='index.html#LABEL/'+(atlasRefs[selected]||atlasRefs[start]||'');
  if(location.hash!=='#open') document.getElementById('tree-forward').after(atlasBack);
  const whole=document.createElement('button');
  whole.id='atlasWhole';whole.textContent='View whole tree';
  whole.onclick=async()=>{
    await showFullTree();
    if(!treeControls.classList.contains('collapsed')) controlsToggle.click();
    fit();
    requestAnimationFrame(fit);
  };
  atlasBack.before(whole);
  if(location.hash==='#all') await whole.onclick();
  else if(start) await focusPerson(svg.querySelector('#'+CSS.escape(start)));
  return refreshViewer;""".replace('LABEL',label)
    html=template.replace("const preload = JSON.parse(get('preload').textContent);","const preload = readGedcom([JSON.parse(get('preload').textContent)],{filtered:false});")
    html=html.replace("const person = {id, name:name.name", "const person = {atlasRef:record.key.split(':').pop().replaceAll('@',''),id, name:name.name")
    html=html.replace('  return refreshViewer;',bridge)
    html=html.replace('id="preload" type="application/json">null','id="preload" type="application/json">'+json.dumps(model).replace('<',r'\u003c'))
    html=html.replace('    familyBody.replaceChildren();\n    if (displayGraph',"""    familyBody.replaceChildren();
    const archiveLink=htmlElement('button','Pictures, stories & evidence ↗');
    archiveLink.onclick=()=>location.href='index.html#LABEL/'+atlasRefs[id];
    if(location.hash!=='#open') familyBody.append(archiveLink);
    if (displayGraph""".replace('LABEL',label))
    html=html.replace('</head>', '<style>#atlasWhole,#atlasBack{border:1px solid #adc2b8;border-radius:9px;color:#21594d;background:#fffefa;font-weight:600}#atlasBack{background:#21594d;color:white}</style></head>',1)
    from chart import customize
    seal(label,timeline(customize(html,label,t),label))
    (output/(label+'.html')).write_text(f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>Family Atlas</title><link rel="stylesheet" href="style.css?v=8"><body data-tree="{label}"><script defer src="auth.js?v=8"></script></body></html>''')
