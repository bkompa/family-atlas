"""Customize the pinned Genealib bundle for the two hosted archives."""
import json
import re

def customize(html,label,tree):
    other='Almon' if label=='Kompa' else 'Kompa'
    html=re.sub(r'(<script id="(?:sample|britain|spain|romanov|kennedy|mythology|portraits)" type="application/json">).*?(</script>)',r'\1{}\2',html)
    html=html.replace("if (location.hash === '#open') return;", "if(location.hash==='#open') history.replaceState(null,'','#all');")
    html=html.replace("if(location.hash==='#all') await whole.onclick();","if(!start) await whole.onclick();")
    html=html.replace("atlasBack.before(whole);", """
  document.getElementById('atlasHead').append(whole,atlasBack);
  const lock=document.createElement('button');lock.textContent='Lock';
  lock.onclick=()=>{sessionStorage.removeItem('atlas.unlock.v1');location.reload()};
  document.getElementById('atlasHead').append(lock);
  window.addEventListener('pageshow',e=>{if(e.persisted&&!sessionStorage.getItem('atlas.unlock.v1'))location.reload()});
  function sizeAtlas(){
    viewport.style.setProperty('--atlas-top',(viewport.getBoundingClientRect().top+window.scrollY+12)+'px');
    if(overview)fit();
  }
  if(start && !treeControls.classList.contains("collapsed")) controlsToggle.click();
  sizeAtlas();
  new ResizeObserver(sizeAtlas).observe(treeControls);
  window.addEventListener('resize',sizeAtlas);
  document.title='LABEL · Family Atlas';
  document.getElementById('close-tree').onclick=()=>location.href='index.html#LABEL/';
  """.replace('LABEL',label))
    counts={p['ref']:[len(p['media']),len(p['stories']),max(0,len(p['facts'])-2)+len(p['notes'])] for p in tree['people'].values()}
    html=html.replace('function viewerModel(tree) {', 'const atlasCounts='+json.dumps(counts)+''';
function atlasCaption(ref){
  const [a,r,n]=atlasCounts[ref]||[];
  return [a&&a+' artifacts',r&&r+' readings',n&&n+' extra facts or notes'].filter(Boolean).join(' · ');
}
function viewerModel(tree) {''')
    html=html.replace('result.set(person.id, card.node);',"""
      const [a,r,n]=atlasCounts[person.atlasRef]||[];
      const kind=a&&r?'both':a?'art':r?'read':n?'notes':'basic';
      card.node.dataset.archive=kind;
      const caption=atlasCaption(person.atlasRef);
      if(caption){
        const title=document.createElementNS('http://www.w3.org/2000/svg','title');
        title.textContent=person.name+' · '+caption;
        card.node.append(title);
        card.node.setAttribute('aria-label',title.textContent);
        const summary=card.node.querySelector('summary');
        if(summary)summary.textContent=[a&&a+' items',r&&r+' reads'].filter(Boolean).join(' · ')||'More facts';
      }
      result.set(person.id, card.node);""")
    html=html.replace("    traceConnections(trace);","""    const info=document.getElementById('atlasInfo');
    if(info){
      const p=model.people.find(x=>x.id===selected);
      info.textContent=p?[p.name,atlasCaption(p.atlasRef)].filter(Boolean).join(' · '):'Zoom in or select a card to see profile details.';
    }
    traceConnections(trace);""",1)
    html=html.replace("zoom = Math.max(fitScale()/2, Math.min(3, scale));","zoom = Math.max(fitScale()/2, Math.min(3, scale)); viewport.classList.toggle('distant',zoom<0.25);")
    html=html.replace('<div class="archive-actions">',f'''<div id="atlasHead"><strong>{label} · {len(counts)}</strong><a href="{other}.html?v=8#all">{other} tree ↗</a></div>
<div id="atlasKey" aria-label="Profile content">
<span data-archive="art">Artifacts</span><span data-archive="read">Reading</span><span data-archive="both">Both</span><span data-archive="notes">More facts</span><span data-archive="basic">Basic</span>
<div id="atlasInfo" aria-live="polite">Zoom in or select a card to see profile details.</div></div>
<div class="archive-actions">''',1)
    html=html.replace('</head>', """<style>
#welcome,#close-tree{display:none!important}
body:has(main[hidden])::before{content:"Opening family tree…";display:block;padding:2rem}
#atlasHead,#atlasKey{display:flex!important;grid-column:1/-1;flex-wrap:wrap;align-items:center;gap:6px 12px;color:#153e43}
#atlasHead strong{font-size:18px}#atlasHead a{color:#175d72;margin-right:auto}
#tree-controls #atlasBack{background:#174e51;color:white}
#atlasKey{font-size:12px;gap:4px 9px}
#atlasKey span::before{content:"";display:inline-block;width:10px;height:10px;border-radius:3px;background:var(--tone);margin-right:4px}
#atlasInfo{font-weight:600;overflow-wrap:anywhere}
[data-archive=art]{--tone:#097f88;--wash:#b8f0ed}
[data-archive=read]{--tone:#ab4a17;--wash:#ffdbb6}
[data-archive=both]{--tone:#7541bb;--wash:#e2ceff}
[data-archive=notes]{--tone:#2464bc;--wash:#c5e0ff}
[data-archive=basic]{--tone:#697989;--wash:#e6ecf2}
#tree-controls.collapsed ~ #tree{height:max(190px,calc(100dvh - var(--atlas-top,260px)))}
#tree,#tree>svg{background:white!important}
#tree svg:not(.monochrome) .person[data-archive]:not([data-word-match])>rect{fill:var(--wash)}
#tree svg:not(.monochrome) .person[data-archive]:not([data-kinship],.selected,.kinship-reference,[data-word-match],.compare-endpoint,.compare-common)>rect{stroke:var(--tone);stroke-width:2.5}
#tree.distant svg:not(.monochrome) .person[data-archive]:not([data-word-match])>rect{fill:var(--tone)}
#tree.distant .person[data-archive] .card-content{visibility:hidden}
#tree.distant .link{vector-effect:non-scaling-stroke;stroke-width:.55px;stroke-opacity:.72}
#tree svg:not(.monochrome) .person.selected>rect{stroke:#d62c52!important;stroke-width:4px!important;vector-effect:non-scaling-stroke}
#tree .person[data-archive] summary{font-weight:700;color:#19304a}
@media(max-width:600px){#atlasHead button{flex:auto}#atlasHead a{margin:0 0 0 auto}#atlasKey{font-size:11px}#atlasInfo{width:100%}}
</style></head>""",1)
    # Keep Genealib's internal search/filter target separate from the public link.
    html=html.replace("link => link.hash.slice(1)", "link => (link.dataset.localProfile || link.hash).slice(1)")
    html=html.replace("const gallery = card.querySelector('.gallery-link')?.getAttribute('href');",
                      "const gallery = card.querySelector('.gallery-link')?.dataset.localProfile || card.querySelector('.gallery-link')?.getAttribute('href');")
    html=html.replace("      details.append(gallery);", """
      if(record.atlasRef){
        const link=gallery.querySelector('.gallery-link');
        link.dataset.localProfile=link.hash;
        link.href='index.html?v=8#LABEL/'+record.atlasRef+'/biography';
        link.setAttribute('aria-label','Biography of '+record.name);
      }
      details.append(gallery);""".replace('LABEL',label))
    html=html.replace("    profiles.append(profile);", """
    const bio=document.createElement('a');
    bio.textContent='Open full biography ↗';
    bio.href='index.html?v=8#LABEL/'+person.atlasRef+'/biography';
    profile.querySelector('div').prepend(bio);
    profiles.append(profile);""".replace('LABEL',label))
    return html
