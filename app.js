'use strict';
const $ = id => document.getElementById(id);
function add(parent, tag, text='', cls='') {
  const el=document.createElement(tag);
  el.textContent=text; el.className=cls; parent.append(el); return el;
}
let trees, tree, label, selected, trail, favorites, onlySaved=false;
const storeKey='family-atlas.stars.v1';
function restore(){
  try {
    const arr=JSON.parse(localStorage.getItem(storeKey)||'[]');
    if (!Array.isArray(arr)) throw Error();
    favorites=new Set(arr.filter(x=>typeof x==='string'));
  } catch {
    favorites=new Set();
    $('storage').textContent='Saved favorites could not be read on this device.';
  }
}
async function openAtlas(){
  try{
    trees=JSON.parse(await unlockAtlas('trees'));
    for(const family of Object.values(trees)){
      for(const [index,encoded] of Object.entries(family.familyImages||{})){
        const bytes=Uint8Array.fromBase64 ? Uint8Array.fromBase64(encoded) : Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
        family.files[index][1]=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));
      }
      delete family.familyImages;
    }
    add(document.querySelector('header'),'button','Lock').onclick=lockAtlas;
    restore();
    const [family,requested,view]=location.hash.slice(1).split('/');
    const ref=family==='Almon' && requested==='IAU32' ? 'IAG0' : requested;
    switchTree(Object.hasOwn(trees,family)?family:Object.keys(trees)[0],ref);
    $('status').hidden=true;
    $('archive').hidden=false;
    if(view==='biography'&&tree.people[selected].ref===ref){
      const details=document.querySelector('.focus details');
      if(details)details.open=true;
      document.querySelector('[aria-controls=reading]')?.click();
      history.replaceState(null,'','#'+label+'/'+ref+'/biography');
    }
    if(ref)$('prev').scrollIntoView();
    if(view==="bibliography"&&tree.people[selected].ref===ref)openBibliography();
    if(requested==="ancestors")directView();
    if(requested==="studies")showStudies(label,view);
    if(requested==="stories")showStories(label,view);
  }catch{$('status').textContent='Unable to load the trees. Reload to retry.'}
}
function switchTree(name,ref){
  document.querySelector('.pedigree')?.saveAndRemove();
  label=name; tree=trees[name]; trail=[]; selected=null; onlySaved=false;
  resetLibrary();
  $('query').value=''; $('trees').replaceChildren();
  for(const n of Object.keys(trees)){
    const btn=add($('trees'),'button',n+' · '+Object.keys(trees[n].people).length);
    btn.setAttribute('aria-pressed',n===name); btn.onclick=()=>switchTree(n);
  }
  const overview=add($('trees'),'a','View whole tree ↗','chart');
  overview.href=name+'.html?v=8#all';
  add($("trees"),"button","Direct ancestors","chart").onclick=directView;
  add($("trees"),"a","Map over time ↗","chart mapLink").href=name+".html?v=8#map";
  if(name==="Almon")add($("trees"),"a","Film and stories ↗","chart").href="film.html";
  const highlights={Almon:['I9000199','IGRL','IDC457'],Kompa:['IWADH','IWAJW','IK121']};
  $('featured').replaceChildren();
  for(const ref of highlights[name]||[]){
    const match=Object.entries(tree.people).find(([,p])=>p.ref===ref);
    if(!match)continue;
    const [id,p]=match;
    const button=add($('featured'),'button',p.name+' · '+Object.keys(p.media).length+' artifacts');
    button.onclick=()=>{
      $('highlights').open=false;
      choose(id);
      const notes=document.querySelector('.focus details');
      if(notes)notes.open=true;
    };
  }
  $('highlights').hidden=!$('featured').childElementCount;
  choose(Object.keys(tree.people).find(id=>tree.people[id].ref===ref)||Object.keys(tree.people)[0],false,false);
}
function choose(id,remember=true,scroll=true){
  if(remember && selected && id!==selected)trail.push([selected,document.querySelector(".sections [aria-pressed=true]").getAttribute("aria-controls")]);
  history.replaceState(null,"","#"+label+"/"+tree.people[id].ref); selected=id; render(); directory();
  if(scroll){$('detail').focus({preventScroll:true});$('prev').scrollIntoView({block:'nearest'});}
}
function card(parent,id,evidence){
  const p=tree.people[id];
  const btn=add(parent,'button',(favorites.has(p.token)?'★ ':'')+(p.name||'Unnamed'),'person');
  btn.setAttribute('aria-current',selected===id);
  for(const event of p.events||[life(p)||p.ref])add(btn,'span',event,'card-event');
  if(p.generation)add(btn,'span',p.generation[0],'gen-tag').title=p.generation[1];
  if(evidence)add(btn,'span',evidence,/plausible|disputed|candidate|likely|provisional|unrated|conflict|structure checked/i.test(evidence)?'caution':'grade');
  const extras=[Object.keys(p.media).length&&Object.keys(p.media).length+" artifacts",p.stories.length&&p.stories.length+" readings",(p.notes.length||p.facts.length>2)&&"More facts"].filter(Boolean);if(extras.length)add(btn,"span",extras.join(" · "),"extras");
  btn.onclick=()=>choose(id);
}
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function directory(){
  const terms=norm($('query').value).trim().split(/\s+/);
  const entries=Object.entries(tree.people);
  const stars=entries.filter(([,p])=>favorites.has(p.token));
  $('saved').textContent='★ Favorites · '+stars.length;
  $('saved').setAttribute('aria-pressed',onlySaved);
  const matches=(onlySaved?stars:entries).filter(([,p])=>terms.every(t=>norm([p.name,p.ref,...p.facts,...(p.events||[])].join(' ')).includes(t)));
  $('count').textContent=matches.length?matches.length+' people':onlySaved&&!stars.length?'Star a person to save them here.':'No matches. Try another search.';
  $('list').replaceChildren();
  matches.sort((a,b)=>a[1].name.localeCompare(b[1].name)).forEach(([id])=>card($('list'),id));
}
function records(el,title,items){
  if(!items.length)return;
  const d=add(el,'details');add(d,'summary',title);
  const ul=add(d,'ul');items.forEach(x=>add(ul,'li',x));
}
function render(){
  let el=$('detail');const p=tree.people[selected];
  el.replaceChildren();$('prev').disabled=!trail.length;
  const grade=(f,ch,par)=>tree.grades[tree.people[ch].ref+'/'+tree.people[par].ref]||tree.grades[f.ref+'/'+tree.people[ch].ref]||'Unrated';
  const parents=tree.families.filter(f=>f.children.includes(selected));
  const box=add(el,'div','','focus');
  add(box,'small',label+' / '+p.ref);add(box,'h1',p.name||'Unnamed');
  if(p.generation)add(box,'span',p.generation[1],'gen-tag').title='Direct lines first, otherwise the shortest recorded family route. Includes provisional links.';
  for(const gap of p.branchNotices || (p.branchNotice?[p.branchNotice]:[])){
    const notice=add(box,'aside','','branch-notice');
    add(notice,'strong','Possible family connection');
    add(notice,'p',gap.text);
    const review=add(notice,'button','See '+tree.people[gap.target].name+'’s records');
    review.onclick=()=>choose(gap.target);
  }
  const facts=[...p.facts].sort((a,b)=>rank(a)-rank(b));
  facts.slice(0,2).forEach(x=>add(box,'p',x.replace(/^✳/,'Born ·').replace(/^†/,'Died ·')));
  const actions=add(box,'div','','actions');
  const chart=add(actions,'a','Tree from this person ↗','chart');chart.href=label+'.html?v=8#'+p.ref;
  add(actions,'a','View whole tree ↗','chart').href=label+'.html?v=8#all';
  let saved=favorites.has(p.token);
  const btn=add(actions,'button',saved?'★ Saved':'☆ Save favorite','star');
  btn.setAttribute('aria-pressed',saved);
  btn.onclick=()=>{
    saved?favorites.delete(p.token):favorites.add(p.token);
    try{localStorage.setItem(storeKey,JSON.stringify([...favorites]));$('storage').textContent='';}
    catch{$('storage').textContent='Changes will last only until reload. Browser storage is unavailable.';}
    saved=!saved;btn.textContent=saved?'★ Saved':'☆ Save favorite';btn.setAttribute('aria-pressed',saved);directory();
  };
  records(box,'More facts and notes',[...facts.slice(2),...p.notes]);
  const tabs=add(el,'div','','sections'), panels=[];
  function panel(title,id){
    const button=add(tabs,'button',title), section=add(el,'section');
    section.id=id; button.setAttribute('aria-controls',id);
    panels.push([button,section]);
    button.onclick=()=>panels.forEach(([b,s])=>{
      s.hidden=s!==section;b.setAttribute('aria-pressed',b===button);
    });
    return section;
  }
  const count=Object.keys(p.media).length;
  const pictures=count?panel('Artifacts · '+count,'pictures'):null;
  const stories=p.stories.length?panel('Reading · '+p.stories.length,'reading'):null;
  album(pictures,p,stories);
  bibliography(panel("Bibliography","bibliography"),p);
  el=panel('Family','kin');
  panels[pictures||stories?0:1][0].click();
  if(!pictures&&!stories)add(el,'p','No archive items linked yet.','muted');
  add(el,'small','Recorded parents');
  if(!parents.length)add(el,'p','No parent recorded.');
  for(const f of parents){
    const row=add(el,'div','','grid');
    f.partners.forEach(id=>card(row,id,grade(f,selected,id)));
    records(el,'Family notes · '+f.ref,[...f.facts,...f.notes]);
  }
  const siblings=new Set(parents.flatMap(f=>f.children).filter(id=>id!==selected));
  if(siblings.size){
    const d=add(el,'details');add(d,'summary','Other children in these families · '+siblings.size);
    const row=add(d,'div','','grid');siblings.forEach(id=>card(row,id));
  }
  for(const f of tree.families.filter(f=>f.partners.includes(selected))){
    add(el,'div','','stem');const group=add(el,'div','','group');
    add(group,'h3','Family · '+f.ref);
    f.partners.filter(i=>i!==selected).forEach(i=>card(group,i));
    records(group,'Family facts and notes',[...f.facts,...f.notes]);
    if(f.children.length)add(group,'h3','Children');
    const row=add(group,'div','','grid');
    f.children.forEach(id=>card(row,id,grade(f,id,selected)));
  }
  add(el,'p','Recorded relationships can be provisional. Detached profiles remain searchable.');
}
$('prev').onclick=()=>{
  const [id,section]=trail.pop();choose(id,false);
  document.querySelector('[aria-controls="'+section+'"]')?.click();
};
document.querySelector('.bar a').onclick=e=>{e.preventDefault();$('query').focus()};
$('home').onclick=()=>choose(Object.keys(tree.people)[0]);
$('query').oninput=()=>{directory();$('list').scrollTop=0};
$('saved').onclick=()=>{onlySaved=!onlySaved;directory();$('list').scrollTop=0};
window.addEventListener('storage',e=>{if(tree&&e.key===storeKey){restore();render();directory()}});

let objectURL, request=0;
function clearPreview(){
  if(objectURL)URL.revokeObjectURL(objectURL);
  $('preview').replaceChildren();
  return ++request;
}
function resetLibrary(){
  clearPreview();
  $('heading').textContent=label+' archive · '+tree.files.length+' files';
  $('filter').value='';
  showFiles();
}
function showFiles(){
  const q=$('filter').value.trim().toLowerCase(), list=$('results');
  list.replaceChildren();
  const collection=[];
  for(const file of tree.files){
    if(![file[0],file[2],tree.credits?.[file[0]]?.[0]||""].some(s=>s.toLowerCase().includes(q)))continue;
    collection.push(file);add(list,'button',file[0]).onclick=()=>openItem(file,collection);
  }
  list.scrollTop=0;
  $('matches').textContent=list.childElementCount+' matching files';
}
$('filter').oninput=showFiles;
function readNotes(box,name,text){
  const body=add(box,'div','','prose');
  const fragment=DOMPurify.sanitize(marked.parse(text),{
    RETURN_DOM_FRAGMENT:true,ALLOWED_TAGS:'p h1 h2 h3 h4 h5 h6 ul ol li em strong del blockquote hr br code pre a img table thead tbody tr th td sup sub'.split(' '),
    ALLOWED_ATTR:['href','src','alt'],ALLOW_DATA_ATTR:false
  });
  for(const node of fragment.querySelectorAll('a,img')){
    const image=node.tagName==='IMG';
    const href=node.getAttribute(image?'src':'href');
    if(image)node.removeAttribute('src');
    else node.removeAttribute('href');
    if(!href)continue;
    try{
      const url=new URL(href,'https://archive.invalid/'+name);
      const repo='/bkompa/family_trees/blob/main/'+label.toLowerCase()+'/';
      if(url.origin==='https://github.com'&&url.pathname.startsWith(repo)){
        url.hostname='archive.invalid';url.pathname='/'+url.pathname.slice(repo.length);
      }
      if(url.origin==='https://archive.invalid'){
        const path=decodeURIComponent(url.pathname.slice(1));
        const target=tree.files.find(f=>f[0]===path||f[0]===path+'README.md');
        if(!target)continue;
        let link=node;
        if(image){
          link=document.createElement('button');node.replaceWith(link);
          if(target[1]){node.loading='lazy';node.src=target[1];link.append(node)}
          link.append(node.alt||target[0]);
          if(tree.credits?.[path]?.[0]?.startsWith("AD37"))add(link,"small",tree.credits[path][0]);
        }else node.href='#preview';
        link.onclick=e=>{e.preventDefault();e.stopPropagation();openItem(target,[],url.hash)};
      }else if(!image&&['https:','http:'].includes(url.protocol)){
        node.href=url.href;node.target='_blank';node.rel='noreferrer';
      }
    }catch{}
  }
  body.append(fragment);
}
async function preview(file,scroll=0,hash=''){
  const [name,url]=file;
  current=file;
  const index=group.indexOf(file);
  back.disabled=!visits.length;
  previous.disabled=index<=0;next.disabled=index<0||index===group.length-1;
  position.textContent=index<0?'Linked item':(index+1)+' / '+group.length;
  const id=clearPreview(),box=$('preview');
  const credit=tree.credits?.[name];
  const meta=credit?.[0]?.startsWith('AD37')?credit:tree.people[selected].media[tree.files.indexOf(file)]||credit;
  add(box,'small',label+' / '+name);
  add(box,'h2',meta?.[0]||name.split('/').pop());
  if(meta)add(box,'p',meta[1],'muted');
  if(credit?.[2]?.startsWith('https://')){
    const source=add(box,'a','Catalog source ↗');source.href=credit[2];source.target='_blank';source.rel='noreferrer';
  }
  const status=add(box,'p','Opening…');
  reader.scrollTop=0;
  try{
    if(!url){
      status.textContent='Private research copy. See the folder notes for the AD37 register links and credits.';
      add(box,'button','Folder notes').onclick=()=>openItem(tree.files.find(f=>f[0]==='documents/Chinon/README.md'));
      return;
    }
    const token=tree.originals?.[tree.files.indexOf(file)];
    const r=token?new Response(await originalImage(token)):name.endsWith('.md') && file[2] ? new Response(file[2]) : await fetch(url,{credentials:'omit'});
    if(!r.ok)throw Error();
    const data=await r.arrayBuffer();
    if(id!==request)return;
    status.remove();
    const type=/\.webp$/i.test(name)?'image/webp':/\.gif$/i.test(name)?'image/gif':/\.jpe?g$/i.test(name)?'image/jpeg':/\.png$/i.test(name)?'image/png':'application/octet-stream';
    objectURL=URL.createObjectURL(new Blob([data],{type}));
    const link=add(box,'a',tree.reduced?.includes(tree.files.indexOf(file))?'Download optimized scan':'Download original');link.href=objectURL;link.download=name.split('/').pop();
    const folder=name.slice(0,name.lastIndexOf('/')+1);
    const notes=tree.files.find(f=>f[0]===folder+'README.md');
    if(notes&&notes[0]!==name)add(box,'button','Folder notes').onclick=()=>openItem(notes);
    if(type.startsWith('image')){
      const zoom=add(box,'button','Actual size');
      const stage=add(box,'div','','scan');stage.tabIndex=0;
      const img=add(stage,'img');img.alt=meta?.[0]||name;img.src=objectURL;
      zoom.onclick=img.onclick=()=>{
        zoom.textContent=stage.classList.toggle('actual')?'Fit image':'Actual size';
        stage.scrollTo(0,0);
      };
      await img.decode();
      if(id!==request)return;
    }else if(name.endsWith('.md'))readNotes(box,name,new TextDecoder().decode(data));
    else if(!/\.(gz|pdf|jp2)$/i.test(name)){
      add(box,'pre',new TextDecoder().decode(data.slice(0,200000)));
      if(data.byteLength>200000)add(box,'p','Partial preview. Download the original for the complete file.');
    }
    else add(box,'p','Download the original to view this format.');
    reader.scrollTop=scroll;
    if(hash) Array.from(box.querySelectorAll('.prose :is(h1,h2,h3,h4)')).find(h=>
      h.textContent.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu,'').replaceAll(' ','-')===decodeURIComponent(hash.slice(1)))?.scrollIntoView();
  }catch{if(id===request){status.remove();add(box,'p','Could not load this preview.');add(box,'button','Retry').onclick=()=>preview(file)}}
}

openAtlas();
function rank(x){return x.startsWith('✳')?0:x.startsWith('†')?1:2}
function life(p){
  return [0,1].map(i=>p.facts.find(x=>rank(x)===i)?.split(',')[0]).filter(Boolean).join('  ·  ');
}
let group=[],current,visits=[];
function openItem(file,collection=[],hash=''){
  if(!reader.open){
    visits=[];group=collection.length?collection:[file];
    reader.append($('preview'));
    reader.showModal();
  }else visits.push([current,reader.scrollTop]);
  preview(file,0,hash);
}
const reader=add(document.body,'dialog');reader.id='reader';
reader.setAttribute('aria-label','Archive item');
const tools=add(reader,'div','','tools');
const back=add(tools,'button','Back'), previous=add(tools,'button','←'),position=add(tools,'span'),next=add(tools,'button','→');
previous.setAttribute('aria-label','Previous item');next.setAttribute('aria-label','Next item');
back.onclick=()=>preview(...visits.pop());
previous.onclick=()=>openItem(group[group.indexOf(current)-1]);
next.onclick=()=>openItem(group[group.indexOf(current)+1]);
add(tools,'button','Close').onclick=()=>reader.close();
reader.onkeydown=e=>{
  if(e.target.closest('.actual')||e.altKey||e.metaKey)return;
  if(e.key==='ArrowLeft')previous.click();
  if(e.key==='ArrowRight')next.click();
};
reader.onclose=()=>{clearPreview();$('library').append($('preview'))};
function album(el,p,stories){
  const entries=Object.entries(p.media).sort((a,b)=>Number(b[1][1]==='Profile')-Number(a[1][1]==='Profile'));
  if(entries.length){
    const collection=entries.map(([i])=>tree.files[i]);
    const rail=add(el,'div','','rail');
    for(const [i,[title,reason]] of entries){
      const file=tree.files[i], tile=add(rail,'button','','tile');
      if(file[1]&&/\.(png|jpe?g|webp|gif)$/i.test(file[0])){
        const img=add(tile,'img');img.loading='lazy';img.src=file[1];img.alt='';
      }
      add(tile,'small',reason);add(tile,'strong',title);
      tile.onclick=()=>openItem(file,collection);
    }
  }
  if(p.stories.length){
    const shelf=add(stories,'div');
    {
      for(const [i,j,reason] of p.stories){
        const file=tree.files[i],part=file[2].split(/\n(?=## )/)[j];
        const d=add(shelf,'details'),heading=add(d,'summary',part.match(/^#+ (.+)/m)?.[1]||file[0]);
        add(heading,'small',reason+' · '+file[0]);
        d.ontoggle=()=>{
          if(!d.open||d.children.length>1)return;
          add(d,'button','Open complete account').onclick=()=>openItem(file);
          readNotes(d,file[0],part);
        };
      }
    };
  }
}

const storiesDialog=add(document.body,'dialog');
storiesDialog.id='storyRoom';
storiesDialog.setAttribute('aria-label','Family stories');
storiesDialog.onclose=()=>{
  if(location.hash.includes('/stories')||location.hash.includes('/studies'))history.replaceState(null,'','#'+label+'/'+tree.people[selected].ref);
};
function showStories(family,address){
  storiesDialog.setAttribute('aria-label','Family stories');
  if(label!==family)switchTree(family);
  const room=storiesDialog, find=path=>tree.files.find(f=>f[0]===path);
  const key=e=>e.person+'~'+encodeURIComponent(e.title);
  const entries=tree.features||[], story=entries.find(e=>key(e)===address || e.person===address);
  const person=story?.person;
  const route='#'+family+'/stories';
  history.replaceState(null,'',route+(story?'/'+key(story):''));
  room.replaceChildren();room.scrollTop=0;
  const bar=add(room,'div','','storyBar');
  if(story)add(bar,'button','← All '+family+' stories').onclick=()=>showStories(family);
  else add(bar,'strong',family+' family archive');
  add(bar,'button','Close').onclick=()=>room.close();
  const page=add(room,'article','','storyPage');
  function picture(parent,path,alt){
    const img=add(parent,'img');img.alt=alt;img.loading='lazy';img.src=find(path)[1];
  }
  if(story){
    add(page,'small',story.setting);
    add(page,'h1',story.title);
    if(story.distance){
      add(page,'span',story.distance[0],'gen-tag');
      add(page,'p',story.distance[1],'muted');
    }
    const p=Object.values(tree.people).find(p=>p.ref===person);
    const profile=add(page,'a','Open '+p.name+'’s profile →');
    profile.href='#'+family+'/'+person;
    profile.onclick=e=>{e.preventDefault();room.close();switchTree(family,person);$('prev').scrollIntoView()};
    const gallery=add(page,'div','','storyGallery');
    const album=story.album.map(find);
    for(const idx of Object.keys(p.media||{})){
      const file=tree.files[idx];
      if(file?.[0].startsWith('Family-album/') && file[1]?.startsWith('blob:') && !album.includes(file))album.push(file);
    }
    for(const file of album){
      const b=add(gallery,'button');
      const caption=tree.credits?.[file[0]]?.[0]||file[0].split('/').pop();
      picture(b,file[0],caption);add(b,'span',caption);
      b.onclick=()=>openItem(file,album);
    }
    readNotes(page,story.path,story.body.replace(/^# [^\n]+\n/,''));
    add(page,'button','Open complete source notebook').onclick=()=>openItem(find(story.path));
  }else{
    add(page,'h1',family+' stories');
    const search=add(page,'input');search.type='search';search.placeholder='Search names, places and stories';search.setAttribute('aria-label',search.placeholder);
    const list=add(page,'div');
    function renderStories(){
      list.replaceChildren();
      const match=s=>s.toLowerCase().includes(search.value.trim().toLowerCase());
      const hits=entries.filter(e=>match(e.title+' '+e.setting+' '+e.body));
      add(list,'p','Distances describe linked family profiles, including tentative branches. Open a story to see whose generation is shown.','muted');
      if(hits.length)add(list,'h2','Featured stories');
      const grid=add(list,'div','','storyGrid');
      for(const e of hits){
        const a=add(grid,'a');a.href=route+'/'+key(e);
        picture(a,e.album[0],'');add(a,'small',e.setting);add(a,'strong',e.title);if(e.distance)add(a,'small',e.distance[0],'gen-tag').title=e.distance[1];
        a.onclick=ev=>{ev.preventDefault();showStories(family,key(e))};
      }
      const book=find('Stories.md');
      const chapters=book[2].split(/^## /m).slice(1).filter(match);
      if(chapters.length)add(list,'h2','Family story book · '+chapters.length+' chapters');
      for(const chapter of chapters){
        const b=add(list,'button',chapter.split('\n')[0],'chapterRow');
        const distance=tree.chapterDistances?.[chapter.split('\n')[0].trim()];
        if(distance)add(b,'small',distance,'gen-tag').style.display='block';
        b.onclick=()=>openItem(['Stories.md',book[1],'## '+chapter]);
      }
      if(!hits.length&&!chapters.length)add(list,'p','No matching stories. Try another name or place.');
    }
    search.oninput=renderStories;renderStories();
  }
  if(!room.open)room.showModal();
  bar.querySelector('button').focus();room.scrollTop=0;
}
for(const a of $('storyLinks').querySelectorAll('a'))a.onclick=e=>{
  e.preventDefault();showStories(a.hash.slice(1).split('/')[0]);
};

function showStudies(family,requested){
  if(label!==family)switchTree(family);
  const room=storiesDialog, route='#'+family+'/studies', dates=tree.studies||{};
  const files=tree.files.filter(f=>Object.hasOwn(dates,f[0])).sort((a,b)=>dates[b[0]]-dates[a[0]]||a[0].localeCompare(b[0]));
  history.replaceState(null,'',route);
  room.setAttribute('aria-label',family+' studies');
  room.replaceChildren();
  const bar=add(room,'div','','storyBar');
  add(bar,'button','Family stories').onclick=()=>showStories(family);
  add(bar,'button','Close').onclick=()=>room.close();
  const page=add(room,'section','','storyPage');
  add(page,'h1',family+' studies');
  add(page,'p','Research notebooks, source lists and family records. Most recently edited first.');
  const search=add(page,'input');
  search.type='search';search.placeholder='Search names, places or sources';
  search.setAttribute('aria-label','Search studies');
  const count=add(page,'p');count.setAttribute('aria-live','polite');
  const list=add(page,'div');
  function open(file){
    history.replaceState(null,'',route+'/'+encodeURIComponent(file[0]));
    openItem(file);
    reader.addEventListener('close',()=>{if(room.open)history.replaceState(null,'',route)},{once:true});
  }
  const fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  function render(){
    list.replaceChildren();
    const q=fold(search.value.trim());
    for(const file of files){
      const [path,,body]=file;
      if(q&&!fold(path+' '+body).includes(q))continue;
      const title=body.match(/^#\s+(.+)/m)?.[1]||path;
      const row=add(list,'button',title,'chapterRow');
      row.style.overflowWrap='anywhere';
      const date=dates[path]?new Date(dates[path]*1000).toLocaleDateString(): '';
      add(row,'small',path+' · '+date).style.display='block';
      row.onclick=()=>open(file);
    }
    count.textContent=list.childElementCount+' matching notebooks';
  }
  search.oninput=render;render();
  if(!room.open)room.showModal();
  room.scrollTop=0;
  const file=files.find(f=>encodeURIComponent(f[0])===requested);
  if(file)open(file);
}
for(const a of $('studyLinks').querySelectorAll('a'))a.onclick=e=>{
  e.preventDefault();showStudies(a.hash.slice(1).split('/')[0]);
};

const pedigreePosition=new Map();
function directView(){
  const active=document.querySelector('.pedigree');
  if(active){active.resume();return}
  const state=pedigreePosition.get(label)||{index:0,depth:2,back:[]};
  const root=Object.keys(tree.people).find(id=>tree.people[id].ref===(label==='Kompa'?'I42323195216':'I222198206931'));
  const parents=new Map(), levels=[new Map([[root,{id:root,g:0,links:[]}]])];
  for(const f of tree.families)for(const c of f.children){
    if(!parents.has(c))parents.set(c,new Map());
    for(const p of f.partners)parents.get(c).set(p,tree.grades[tree.people[c].ref+'/'+tree.people[p].ref]||tree.grades[f.ref+'/'+tree.people[c].ref]||'Unrated');
  }
  // Share a card within a generation, retaining both paths to a shared ancestor.
  for(const level of levels){
    const next=new Map();
    for(const node of level.values())for(const [id,grade] of parents.get(node.id)||[]){
      if(!next.has(id))next.set(id,{id,g:node.g+1,links:[]});
      next.get(id).links.push({child:node,grade});
    }
    if(next.size && levels.length<Object.keys(tree.people).length)levels.push(next);
  }
  const all=levels.flatMap(x=>[...x.values()]);
  const start=all[state.index]||all[0], original=levels.splice(0);
  levels.push(new Map([[start.id,{...start,links:[]}]]));
  for(let g=start.g+1;g<original.length&&g<=start.g+state.depth;g++){
    const prev=levels.at(-1),next=new Map();
    for(const n of original[g].values()){
      const links=n.links.filter(l=>prev.has(l.child.id)).map(l=>({...l,child:prev.get(l.child.id)}));
      if(links.length)next.set(n.id,{...n,links});
    }
    if(!next.size)break;
    levels.push(next);
  }
  const nodes=levels.flatMap(x=>[...x.values()]);
  const d=add($('archive'),'section','','pedigree');
  $('trees').after(d);d.setAttribute('aria-label','Direct ancestors');
  const bar=add(d,'div','','pedBar');
  const back=add(bar,'button','← Branch');back.disabled=!state.back.length;
  const home=add(bar,'button',label==='Kompa'?'Ben':'KG');home.title='Return to root';
  const depth=add(bar,'select');depth.setAttribute('aria-label','Generations to display');
  for(const v of [1,2,4,8,Infinity])add(depth,'option',isFinite(v)?v+' generations back':'All generations').value=v;
  depth.value=state.depth;
  const close=add(bar,'button','Hide tree');
  const tools=add(d,'div','','pedTools');
  const find=add(tools,'input');find.type='search';find.placeholder='Find by name, year or place';find.setAttribute('aria-label','Find ancestor');
  const pick=add(tools,'select');pick.setAttribute('aria-label','Jump to ancestor');
  const minus=add(tools,'button','−'),zoom=add(tools,'button','100%'),plus=add(tools,'button','+'),fit=add(tools,'button','Fit');
  minus.setAttribute('aria-label','Zoom out');plus.setAttribute('aria-label','Zoom in');zoom.title='Actual size';
  const path=add(d,'div','','pedPath');
  const route=[];for(let n=start;n;n=n.links[0]?.child)route.unshift(n);
  for(const n of route){const b=add(path,'button',tree.people[n.id].name+' · G'+n.g);b.onclick=()=>move(all.indexOf(n));}
  path.scrollLeft=path.scrollWidth;
  if(levels[1]){
    const family=add(d,'div','','pedFamily');
    for(const n of levels[1].values()){
      const btn=add(family,'button','→ '+tree.people[n.id].name);
      btn.title='Explore parent · '+n.links[0].grade;
      btn.onclick=()=>move(all.indexOf(original[n.g].get(n.id)));
    }
  }
  const help=add(d,'details','','pedHelp');
  add(help,'summary','Card opens bibliography · Parents → explores a branch · Color key');
  add(help,'small','Drag or swipe to pan. Includes tentative links. The trail shows one route from the root. Fit shows the displayed branch. Use All generations from the root to see the entire tree.');
  const key=add(help,'div','','pedKey');
  for(const [kind,text] of Object.entries({art:'Artifacts',read:'Readings',both:'Both',notes:'More facts',basic:'Basic'}))
    add(key,'span',text).dataset.archive=kind;
  const port=add(d,'div','','pedPort'),size=add(port,'div','','pedSize'),board=add(size,'div','','pedBoard');
  port.tabIndex=0;port.setAttribute('aria-label','Ancestor chart. Arrow keys pan.');
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');board.append(svg);
  const resume=add(d,'button','↑ Back to ancestor tree','pedResume');resume.hidden=true;
  d.resume=resume.onclick=()=>{
    resume.hidden=true;history.replaceState(null,'','#'+label+'/ancestors');
    d.scrollIntoView({block:'start'});port.focus({preventScroll:true});
  };
  let scale=1;
  const snapshot=()=>({index:state.index,depth:state.depth,position:[scale,port.scrollLeft,port.scrollTop]});
  function rebuild(next){
    pedigreePosition.set(label,{...next,back:state.back});d.remove();directView();
  }
  function move(index,depth=state.depth){
    state.back.push(snapshot());rebuild({index,depth});
  }
  back.onclick=()=>rebuild(state.back.pop());
  depth.onchange=()=>move(state.index,+depth.value);
  d.saveAndRemove=()=>{pedigreePosition.set(label,{...snapshot(),back:state.back});d.remove()};
  close.onclick=()=>{d.saveAndRemove();history.replaceState(null,'','#'+label+'/'+tree.people[selected].ref);$('trees').scrollIntoView()};
  function exit(id){
    for(const n of nodes)n.el.setAttribute('aria-current',n.id===id);
    resume.hidden=false;choose(id);openBibliography();
  }
  function trace(node){
    board.querySelectorAll('.lit').forEach(el=>el.classList.remove('lit'));
    const route=new Set([node]);
    for(const n of route){
      n.el.classList.add('lit');
      for(const l of n.links){route.add(l.child);l.line.classList.add('lit');svg.append(l.line)}
    }
  }
  for(const n of nodes){
    const p=tree.people[n.id];
    card(board,n.id,[...new Set(n.links.map(l=>l.grade))].join(' / '));
    const el=n.el=board.lastChild;
    el.querySelector('.gen-tag')?.remove();
    const tag=add(el,'span',n.g?'G+'+n.g:'Root','gen-tag');el.prepend(tag);for(const badge of el.querySelectorAll(".grade,.caution,.extras"))el.insertBefore(badge,el.querySelector(".card-event"));
    const art=Object.keys(p.media).length,read=p.stories.length;
    el.dataset.archive=art&&read?'both':art?'art':read?'read':p.notes.length||p.facts.length>2?'notes':'basic';
    el.onclick=()=>exit(n.id);
    el.onmouseenter=el.onfocus=()=>trace(n);
  }
  const w=250,h=Math.max(...nodes.map(n=>n.el.offsetHeight)),dx=w+90,dy=h+60;
  // Pack sibling subtrees where their contours touch. Shared ancestors
  // occupy one slot on the first path, with all other links still drawn.
  for(const n of nodes)n.above=[];
  for(const n of nodes.slice(1))n.links[0].child.above.push(n);
  function pack(n){
    const lo=[],hi=[];
    for(const p of n.above){
      const branch=pack(p);
      p.offset=0;
      for(let i=0;i<Math.min(hi.length,branch.lo.length);i++)
        p.offset=Math.max(p.offset,hi[i]+dy-branch.lo[i]);
      branch.lo.forEach((v,i)=>{
        lo[i]??=v+p.offset;
        hi[i]=branch.hi[i]+p.offset;
      });
    }
    const center=hi.length?hi[0]/2:0;
    for(const p of n.above)p.offset-=center;
    return {lo:[0,...lo.map(v=>v-center)],hi:[0,...hi.map(v=>v-center)]};
  }
  const bounds=pack(nodes[0]),top=Math.min(...bounds.lo);
  const W=levels.length*dx,H=Math.max(...bounds.hi)-top+dy;
  board.style.width=W+'px';board.style.height=H+'px';
  port.style.cursor='grab';port.style.userSelect='none';
  port.ondragstart=e=>e.preventDefault();
  let drag=null,moved=false;
  port.onpointerdown=e=>{
    moved=false;
    if(e.pointerType==='touch'||e.button!==0)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:port.scrollLeft,top:port.scrollTop};
    e.target.setPointerCapture(e.pointerId);
  };
  port.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const x=e.clientX-drag.x,y=e.clientY-drag.y;
    if(!moved && Math.hypot(x,y)<5)return;
    moved=true;port.style.cursor='grabbing';
    port.scrollTo(drag.left-x,drag.top-y);
  };
  port.onlostpointercapture=()=>{drag=null;port.style.cursor='grab'};
  port.addEventListener('click',e=>{
    if(moved && e.detail){e.preventDefault();e.stopPropagation();moved=false}
  },true);
  // Bring wide forks closer to the child without reversing branch order.
  for(const n of nodes)n.y=n.links.length?n.links[0].child.y+n.offset:12-top;
  for(const level of levels){
    const row=[...level.values()].sort((a,b)=>a.y-b.y);
    // Project desired positions onto the minimum spacing constraint.
    const groups=[];
    row.forEach((n,i)=>{
      const child=n.links[0]?.child;
      const target=child?child.y+Math.max(-dy,Math.min(dy,n.offset)):n.y;
      groups.push({sum:target-i*dy,count:1});
      while(groups.length>1){
        const b=groups.at(-1),a=groups.at(-2);
        if(a.sum/a.count<=b.sum/b.count)break;
        a.sum+=b.sum;a.count+=b.count;groups.pop();
      }
    });
    let i=0;
    for(const group of groups){
      const start=Math.max(12,Math.min(H-row.length*dy+12,group.sum/group.count));
      for(let j=0;j<group.count;j++,i++)row[i].y=start+i*dy;
    }
    for(const n of row){
      n.x=(n.g-start.g)*dx+45;
      if(parents.has(n.id)&&n!==nodes[0]){
        const explore=add(board,'button','Parents →','pedExplore');
        explore.setAttribute('aria-label','Explore parents of '+tree.people[n.id].name);
        Object.assign(explore.style,{left:n.x+'px',top:n.y+h+'px'});
        explore.onclick=()=>move(all.indexOf(original[n.g].get(n.id)));
      }
      Object.assign(n.el.style,{left:n.x+'px',top:n.y+'px',height:h+'px'});
      for(const l of n.links){
        const line=l.line=document.createElementNS(svg.namespaceURI,'path');
        line.dataset.archive=n.el.dataset.archive;
        const x=l.child.x+w,y1=l.child.y+h/2,y2=n.y+h/2;
        line.setAttribute('d','M'+x+' '+y1+' C'+(x+45)+' '+y1+' '+(x+45)+' '+y2+' '+n.x+' '+y2);
        const title=document.createElementNS(svg.namespaceURI,'title');title.textContent=l.grade;line.append(title);svg.append(line);
      }
    }
  }
  function resize(s){
    scale=s;zoom.textContent=Math.round(s*100)+'%';
    board.classList.toggle('distant',s<.28);
    size.style.width=W*s+'px';size.style.height=H*s+'px';
    board.style.transform='scale('+s+')';
  }
  const choices=all.map((n,i)=>{
    const p=tree.people[n.id],title=p.name+' · G'+n.g+' · '+life(p);
    return {i,title,text:norm([title,p.ref,...(p.events||[])].join(' ')).replaceAll('ł','l')};
  }).sort((a,b)=>a.title.localeCompare(b.title));
  find.oninput=()=>{
    const words=norm(find.value).replaceAll('ł','l').split(/\s+/);
    const matches=choices.filter(x=>words.every(w=>x.text.includes(w)));
    pick.replaceChildren();add(pick,'option',matches.length?'Explore · '+matches.length+' matches':'No matches').value='';
    for(const m of matches)add(pick,'option',m.title).value=m.i;
    if(find.value&&matches.length===1)pick.options[0].text='Enter → '+matches[0].title;
  };
  find.oninput();find.onkeydown=e=>{if(e.key==='Enter'&&pick.options.length>1)move(+pick.options[1].value)};
  pick.onchange=()=>{if(pick.value!=='')move(+pick.value)};
  home.onclick=()=>move(0);
  fit.onclick=()=>{resize(Math.min(1,port.clientWidth/W,port.clientHeight/H));port.scrollTo(0,0)};
  function magnify(s){
    const x=port.clientWidth/2,y=port.clientHeight/2;
    const cx=Math.min(W/2,(x+port.scrollLeft)/scale);
    const px=W*scale<2*x?cx:(x+port.scrollLeft)/scale,py=Math.min(H,(y+port.scrollTop)/scale);
    resize(Math.min(1.6,Math.max(.01,s)));port.scrollTo(px*scale-x,py*scale-y);
  }
  minus.onclick=()=>magnify(scale/1.25);plus.onclick=()=>magnify(scale*1.25);zoom.onclick=()=>magnify(1);
  const saved=state.position;
  if(saved){resize(saved[0]);port.scrollTo(saved[1],saved[2])}
  else{resize(Math.min(port.clientWidth<600?.84:.88,port.clientWidth/dx));port.scrollTo(0,(nodes[0].y+h/2)*scale-port.clientHeight/2)}
  trace(nodes[0]);d.resume();
}

function openBibliography(){
  const details=document.querySelector('.focus details');
  if(details)details.open=true;
  document.querySelector('[aria-controls=bibliography]').click();
  history.replaceState(null,'','#'+label+'/'+tree.people[selected].ref+'/bibliography');
  document.querySelector('.sections').scrollIntoView({block:'start'});
}
function bibliography(section,p){
  section.style.overflowWrap='anywhere';
  add(section,'h2',p.name+' · Bibliography');
  const bio=add(section,'button','Biography and notes');
  bio.onclick=()=>{
    const details=document.querySelector('.focus details');
    if(details)details.open=true;
    document.querySelector('[aria-controls=reading]')?.click();
    document.querySelector('.focus').scrollIntoView();
  };
  function list(title,entries){
    if(!entries?.length)return;
    add(section,'h3',title);
    const ol=add(section,'ol');
    for(const parts of entries){
      const li=add(ol,'li');li.style.marginBottom='1em';
      for(const text of parts){
        if(/^https?:[/][/]/.test(text)){
          const link=add(li,'a','Open source ↗ ');link.href=text;link.target='_blank';link.rel='noreferrer';
        }else add(li,'div',text);
      }
    }
  }
  list('Personal citations',p.citations);
  if(!p.citations?.length)add(section,'p','No personal citations recorded.');
  for(const f of tree.families)if(f.children.includes(selected)||f.partners.includes(selected))
    list('Family citations · '+f.partners.map(i=>tree.people[i].name).join(' & '),f.citations);
  const items=new Set([...Object.keys(p.media),...p.stories.map(([i])=>String(i))]);
  if(items.size)add(section,'h3','Linked records and reading');
  for(const i of items){
    const file=tree.files[i];
    add(add(section,'p'),'button',p.media[i]?.[0]||file[0]).onclick=()=>openItem(file);
  }
}
