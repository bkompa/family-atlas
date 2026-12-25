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
    const response=await fetch('trees.json',{cache:'no-cache'});
    if(!response.ok)throw Error();
    trees=await response.json();
    restore();
    const [family,ref]=location.hash.slice(1).split('/');
    switchTree(Object.hasOwn(trees,family)?family:Object.keys(trees)[0],ref);
    $('status').hidden=true;
    $('archive').hidden=false;
    if(ref)$('prev').scrollIntoView();
  }catch{$('status').textContent='Unable to load the trees. Reload to retry.'}
}
function switchTree(name,ref){
  label=name; tree=trees[name]; trail=[]; selected=null; onlySaved=false;
  resetLibrary();
  $('query').value=''; $('trees').replaceChildren();
  for(const n of Object.keys(trees)){
    const btn=add($('trees'),'button',n+' · '+Object.keys(trees[n].people).length);
    btn.setAttribute('aria-pressed',n===name); btn.onclick=()=>switchTree(n);
  }
  const overview=add($('trees'),'a','View whole tree ↗','chart');
  overview.href=name+'.html?v=3#all';
  choose(Object.keys(tree.people).find(id=>tree.people[id].ref===ref)||Object.keys(tree.people)[0],false,false);
}
function choose(id,remember=true,scroll=true){
  if(remember && selected && id!==selected)trail.push(selected);
  history.replaceState(null,"","#"+label+"/"+tree.people[id].ref); selected=id; render(); directory();
  if(scroll){$('detail').focus({preventScroll:true});$('prev').scrollIntoView({block:'nearest'});}
}
function card(parent,id,evidence){
  const p=tree.people[id];
  const btn=add(parent,'button',(favorites.has(p.token)?'★ ':'')+(p.name||'Unnamed'),'person');
  btn.setAttribute('aria-current',selected===id);
  add(btn,'span',life(p)||p.ref);
  if(evidence)add(btn,'span',evidence,/disputed|candidate|likely|provisional|unrated|conflict|structure checked/i.test(evidence)?'caution':'grade');
  if(Object.keys(p.media).length)add(btn,'span','▧ '+Object.keys(p.media).length+' items');
  btn.onclick=()=>choose(id);
}
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function directory(){
  const terms=norm($('query').value).trim().split(/\s+/);
  const entries=Object.entries(tree.people);
  const stars=entries.filter(([,p])=>favorites.has(p.token));
  $('saved').textContent='★ Favorites · '+stars.length;
  $('saved').setAttribute('aria-pressed',onlySaved);
  const matches=(onlySaved?stars:entries).filter(([,p])=>terms.every(t=>norm([p.name,p.ref,...p.facts].join(' ')).includes(t)));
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
  const el=$('detail'),p=tree.people[selected];
  el.replaceChildren();$('prev').disabled=!trail.length;
  const grade=(f,ch,par)=>tree.grades[tree.people[ch].ref+'/'+tree.people[par].ref]||tree.grades[f.ref+'/'+tree.people[ch].ref]||'Unrated';
  const parents=tree.families.filter(f=>f.children.includes(selected));
  const box=add(el,'div','','focus');
  add(box,'small',label+' / '+p.ref);add(box,'h1',p.name||'Unnamed');
  const chart=add(box,'a','Tree from this person ↗','chart');chart.href=label+'.html#'+p.ref;
  add(box,'a','View whole tree ↗','chart').href=label+'.html?v=3#all';
  const saved=favorites.has(p.token);
  const btn=add(box,'button',saved?'★ Saved':'☆ Save favorite','star');
  btn.setAttribute('aria-pressed',saved);
  btn.onclick=()=>{
    saved?favorites.delete(p.token):favorites.add(p.token);
    try{localStorage.setItem(storeKey,JSON.stringify([...favorites]));$('storage').textContent='';}
    catch{$('storage').textContent='Changes will last only until reload. Browser storage is unavailable.';}
    render();directory();document.querySelector('.star').focus({preventScroll:true});
  };
  const facts=[...p.facts].sort((a,b)=>rank(a)-rank(b));
  facts.slice(0,2).forEach(x=>add(box,'p',x));
  records(box,'More facts and notes',[...facts.slice(2),...p.notes]);
  album(el,p);
  add(el,'h2','Close family');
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
$('prev').onclick=()=>choose(trail.pop(),false);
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
  for(const file of tree.files){
    if(![file[0],file[2]].some(s=>s.toLowerCase().includes(q)))continue;
    add(list,'button',file[0]).onclick=()=>preview(file);
  }
  list.scrollTop=0;
  $('matches').textContent=list.childElementCount+' matching files';
}
$('filter').oninput=showFiles;
function readNotes(box,name,text){
  const pre=add(box,'pre');
  let pos=0;
  for(const m of text.matchAll(/!?\[([^\]\n]*)\]\(([^)\n]+)\)/g)){
    pre.append(text.slice(pos,m.index));pos=m.index+m[0].length;
    try{
      const url=new URL(m[2],'https://archive.invalid/'+name);
      if(url.origin==='https://archive.invalid'){
        const target=tree.files.find(f=>f[0]===decodeURIComponent(url.pathname.slice(1)));
        if(!target)throw Error();
        const link=add(pre,'a',m[1]||target[0]);link.href='#preview';
        link.onclick=e=>{e.preventDefault();if(box=== $("preview"))preview(target);else openItem(target)};
      }else if(['https:','http:'].includes(url.protocol)){
        const link=add(pre,'a',m[1]||url.host);link.href=url.href;link.target='_blank';link.rel='noreferrer';
      }else throw Error();
    }catch{pre.append(m[0])}
  }
  pre.append(text.slice(pos));
}
async function preview([name,url]){
  const id=clearPreview(),box=$('preview');
  add(box,'h3',name);
  const status=add(box,'p','Opening…');
  box.scrollIntoView();
  try{
    if(!url){
      status.textContent='Private research copy. See the folder notes for the AD37 register links and credits.';
      add(box,'button','Folder notes').onclick=()=>preview(tree.files.find(f=>f[0]==='documents/Chinon/README.md'));
      return;
    }
    const r=await fetch(url,{credentials:'omit'});
    if(!r.ok)throw Error();
    const data=await r.arrayBuffer();
    if(id!==request)return;
    status.remove();
    const type=/\.jpg$/i.test(name)?'image/jpeg':/\.png$/i.test(name)?'image/png':'application/octet-stream';
    objectURL=URL.createObjectURL(new Blob([data],{type}));
    const link=add(box,'a','Download original');link.href=objectURL;link.download=name.split('/').pop();
    const folder=name.slice(0,name.lastIndexOf('/')+1);
    const notes=tree.files.find(f=>f[0]===folder+'README.md');
    if(notes&&notes[0]!==name)add(box,'button','Folder notes').onclick=()=>preview(notes);
    if(type.startsWith('image')){
      const img=add(box,'img');img.alt=name;img.src=objectURL;
    }else if(name.endsWith('.md'))readNotes(box,name,new TextDecoder().decode(data));
    else if(!/\.(gz|pdf|jp2)$/i.test(name)){
      add(box,'pre',new TextDecoder().decode(data.slice(0,200000)));
      if(data.byteLength>200000)add(box,'p','Partial preview. Download the original for the complete file.');
    }
  }catch{if(id===request)add(box,'p','Unable to open this file. Select it again to retry.')}
}

openAtlas();
function rank(x){return x.startsWith('✳')?0:x.startsWith('†')?1:2}
function life(p){
  return [0,1].map(i=>p.facts.find(x=>rank(x)===i)?.split(',')[0]).filter(Boolean).join('  ·  ');
}
function openItem(file){
  if(!$('reader').open){
    $('reader').append($('preview'));
    $('reader').showModal();
  }
  preview(file);
}
const reader=add(document.body,'dialog');reader.id='reader';
reader.setAttribute('aria-label','Archive item');
add(reader,'button','← Return to profile').onclick=()=>reader.close();
reader.onclose=()=>{clearPreview();$('library').append($('preview'))};
function album(el,p){
  const entries=Object.entries(p.media).sort((a,b)=>Number(b[1][1]==='Profile')-Number(a[1][1]==='Profile'));
  if(entries.length){
    add(el,'h2','Pictures & records · '+entries.length);
    const rail=add(el,'div','','rail');
    for(const [i,[title,reason]] of entries){
      const file=tree.files[i], tile=add(rail,'button','','tile');
      if(file[1]&&/\.(png|jpg)$/i.test(file[0])){
        const img=add(tile,'img');img.loading='lazy';img.src=file[1];img.alt='';
      }
      add(tile,'small',reason);add(tile,'strong',title);
      tile.onclick=()=>openItem(file);
    }
  }
  if(p.stories.length){
    const shelf=add(el,'details');add(shelf,'summary','Stories & research · '+p.stories.length);
    shelf.ontoggle=()=>{
      if(!shelf.open||shelf.children.length>1)return;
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
