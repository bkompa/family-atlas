"""Approximate locality pins for the viewer only. Never write coordinates to the archive."""
import re
from collections import defaultdict
import geonamescache

gc=geonamescache.GeonamesCache(min_city_population=500)
states={k.lower():k for k in gc.get_us_states()}
states.update({v['name'].lower():k for k,v in gc.get_us_states().items()})
countries={'england':('GB','ENG'),'scotland':('GB','SCT'),'wales':('GB','WLS'),
           'nova scotia':('CA','07'),'ontario':('CA','08'),'new brunswick':('CA','04'),
           'france':('FR',''),'ireland':('IE',''),'germany':('DE',''),'poland':('PL','')}
places=defaultdict(set)
for c in gc.get_cities().values():
    country=c['countrycode']
    if country not in ('US','GB','CA','FR','IE','DE','PL'): continue
    admin=c['admin1code'] if country in ('US','GB','CA') else ''
    places[c['name'].lower(),country,admin].add((c['latitude'],c['longitude']))

# Match the full locality to avoid homonyms. Sources in README.md.
historic_places = {
    ('rivière-aux-canards', 'acadia'): (45.13, -64.44),
    ('weybread', 'suffolk', 'england'): (52.37, 1.30),
    ('thornbury', 'gloucestershire', 'england'): (51.61, -2.52),
    ('attleborough', 'norfolk', 'england'): (52.52, 1.02),
    ('at guilsborough', 'northamptonshire', 'england'): (52.36, -1.01),
}

def locate(place):
    parts=[p.strip().lower().rstrip('.') for p in place.split(',') if p.strip()]
    if parts and parts[-1] in ('united states','usa','u.s.a','us','united states of america','canada','united kingdom'):
        parts.pop()
    if len(parts)<2:return
    if tuple(parts) in historic_places:return historic_places[tuple(parts)]
    town,region=parts[0],parts[-1]
    if parts==['saint-étienne','chinon','france']:town='chinon'
    if parts==["charlesbourg","québec","new france"]:return (46.86,-71.27)
    if region in ('acadia','acadie'):
        # Settlement centers near Annapolis Royal and Grand-Pré. Les Mines was a district.
        if 'grand-pré' in parts:return (45.11,-64.31)
        if town=='port-royal':return (44.74,-65.52)
        return
    if region in states:
        if 'canada' in place.lower():return
        key=('US',states[region])
        if len(parts)==2 and town in ('york','erie','mound','rock','norfolk','chester','suffolk','washington'):return
        if town=='mound' and 'rock' in parts:return
    elif region in countries:key=countries[region]
    else:return
    points=places.get((town,*key),())
    if len(points)==1:return next(iter(points))

def event_place(line):
    # Strip numbered street prefixes before adding residence events.
    name=re.sub(r'^\s*\d[^,]*,\s*','',line[7:])
    if re.search(r'\d',name):return []
    result=['2 PLAC '+name]
    pos=locate(name)
    if pos:result.extend(['3 MAP',f'4 LATI {pos[0]:.3f}',f'4 LONG {pos[1]:.3f}'])
    return result

def timeline(html,label):
    html=html.replace('  return refreshViewer;',"""
  const geo=document.createElement('button');
  geo.textContent='Map over time';
  geo.onclick=()=>document.getElementById('open-map').click();
  whole.after(geo);
  if(location.hash==='#map')geo.click();
  return refreshViewer;""")
    html=html.replace('<h2 id="archive-heading">Event map</h2>',f'<h2 id="archive-heading">{label} · Map over time</h2>')
    start=html.index('<div class="panel-filters">',html.index('<dialog id="archive-panel"'))
    end=html.index('<div class="archive-layout">',start)
    html=html[:start]+'''<details id="geoFilters"><summary>Search, filters &amp; map options</summary>'''+html[start:end]+'''</details>
    <div id="coverage" role="status"></div>'''+html[end:]
    start=html.index('<div class="map-time">')
    end=html.index('<p class="map-credit">',start)
    controls=html[start:end].replace('<label for="map-decade">Period</label>','<button id="playTime">▶ Play</button>')
    html=html[:start]+html[end:]
    html=html.replace('<section class="geo" aria-label="Places">','<section class="geo" aria-label="Places">'+controls)
    html=html.replace('<p class="map-credit">','''<p class="map-credit">Approximate settlement centers from GeoNames and historical place matches. Regional and unresolved places stay in the list. Bars count dated records. Playback skips decades without pins. Includes unverified branches and dates. Pins show recorded events. ''')
    html=html.replace('    map.update(mapEventPlaces(filtered,point).pins,keepView);',"""
    get('coverage').textContent=filtered.filter(point).length+' of '+filtered.length+' events mapped · approximate towns';
    map.update(mapEventPlaces(filtered,point).pins,keepView);""")
    html=html.replace("  slider.oninput = slider.onclick = () => {", """
  const play=get('playTime');
  let timer;
  function stopTime(){clearInterval(timer);timer=null;play.textContent='▶ Play'}
  panel.addEventListener('close',stopTime);
  panel.addEventListener('input',stopTime,true);
  panel.addEventListener('click',e=>{if(e.target!==play)stopTime()},true);
  play.onclick=()=>{
    if(timer){stopTime();return}
    const mapped=filterMapEvents(scoped,{ids:scopeIds(),name,generations,event:event.value,
      generation:generation.value,century:century.value,decade:null,search:query.value}).filter(point);
    const years=mapDecades(mapped).filter(b=>b.count).map(b=>b.year);
    if(!years.length){get('coverage').textContent='No dated pins for these filters.';return}
    let i=years.findIndex(y=>y>(decade??-1));
    if(i<0)i=0;
    century.value='';decade=null;update(false);
    const step=()=>{
      slider.value=years[i++];slider.oninput();
      if(i===years.length)stopTime();
    };
    play.textContent='Ⅱ Pause';
    timer=setInterval(step,1500);step();
  };
  slider.oninput = slider.onclick = () => {""")
    return html.replace('</head>',"""<style>
    #coverage,#geoFilters{font-size:14px;padding:5px;color:#235456}
    #playTime{background:#175c62;color:white;min-width:78px}
    #map-period{font-weight:700}#geoFilters summary{cursor:pointer}
    #archive-panel .map-time{padding-top:2px}
    </style></head>""",1)
