'use strict';
const $ = id => document.getElementById(id);
function add(parent, tag, text='', cls='') {
  const el=document.createElement(tag);
  el.textContent=text; el.className=cls; parent.append(el); return el;
}
let archiveKey, trees, tree, label, selected, trail, favorites, onlySaved=false;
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
$('unlock').onsubmit=async e=>{
  e.preventDefault();
  const hex=$('key').value.trim();
  if (!/^[0-9a-f]{64}$/i.test(hex)) {
    $('status').textContent='Paste the full 64-character key.';return;
  }
  const submit=$('unlock').querySelector('button');
  submit.disabled=true; $('status').textContent='Opening archive…';
  try {
    const key=await crypto.subtle.importKey('raw',Uint8Array.from(hex.match(/../g),x=>parseInt(x,16)),'AES-GCM',false,['decrypt']);
    const response=await fetch('trees.bin',{cache:'no-store'});
    if(!response.ok) throw Error();
    const bytes=await response.arrayBuffer();
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12));
    trees=JSON.parse(new TextDecoder().decode(plain));
    archiveKey=key; restore(); switchTree(Object.keys(trees)[0]);
    $('gate').hidden=true; $('archive').hidden=$('lock').hidden=false;
  } catch { $('status').textContent='Unable to unlock. Check your key and connection.'; }
  finally { $('key').value=''; submit.disabled=false; }
};
$('lock').onclick=()=>location.reload();
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
function switchTree(name){
  label=name; tree=trees[name]; trail=[]; selected=null; onlySaved=false;
  resetLibrary();
  $('query').value=''; $('trees').replaceChildren();
  for(const n of Object.keys(trees)){
    const btn=add($('trees'),'button',n+' · '+Object.keys(trees[n].people).length);
    btn.setAttribute('aria-pressed',n===name); btn.onclick=()=>switchTree(n);
  }
  choose(Object.keys(tree.people)[0],false,false);
}
function choose(id,remember=true,scroll=true){
  if(remember && selected && id!==selected)trail.push(selected);
  selected=id; render(); directory();
  if(scroll){$('detail').focus({preventScroll:true});$('prev').scrollIntoView({block:'nearest'});}
}
function card(parent,id,evidence){
  const p=tree.people[id];
  const btn=add(parent,'button',(favorites.has(p.token)?'★ ':'')+(p.name||'Unnamed'),'person');
  btn.setAttribute('aria-current',selected===id);
  add(btn,'span',p.facts.find(x=>/^Birth/i.test(x))||p.ref);
  if(evidence)add(btn,'span',evidence);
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
  add(el,'small','Recorded parents');
  if(!parents.length)add(el,'p','No parent recorded.');
  for(const f of parents){
    const row=add(el,'div','','grid');
    f.partners.forEach(id=>card(row,id,grade(f,selected,id)));
    records(el,'Family notes · '+f.ref,[...f.facts,...f.notes]);
  }
  add(el,'div','','stem');
  const box=add(el,'div','','focus');
  add(box,'small',label+' / '+p.ref);add(box,'h1',p.name||'Unnamed');
  const saved=favorites.has(p.token);
  const btn=add(box,'button',saved?'★ Saved':'☆ Save favorite','star');
  btn.setAttribute('aria-pressed',saved);
  btn.onclick=()=>{
    saved?favorites.delete(p.token):favorites.add(p.token);
    try{localStorage.setItem(storeKey,JSON.stringify([...favorites]));$('storage').textContent='';}
    catch{$('storage').textContent='Changes will last only until reload. Browser storage is unavailable.';}
    render();directory();document.querySelector('.star').focus({preventScroll:true});
  };
  p.facts.slice(0,2).forEach(x=>add(box,'p',x));
  records(box,'More facts and notes',[...p.facts.slice(2),...p.notes]);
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
        link.onclick=e=>{e.preventDefault();preview(target)};
      }else if(['https:','http:'].includes(url.protocol)){
        const link=add(pre,'a',m[1]||url.host);link.href=url.href;link.target='_blank';link.rel='noreferrer';
      }else throw Error();
    }catch{pre.append(m[0])}
  }
  pre.append(text.slice(pos));
}
async function preview([name,token]){
  const id=clearPreview(),box=$('preview');
  add(box,'h3',name);
  const status=add(box,'p','Opening…');
  box.scrollIntoView();
  try{
    const r=await fetch('files/'+token);
    if(!r.ok)throw Error();
    const b=await r.arrayBuffer();
    const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:new TextEncoder().encode(token)},archiveKey,b.slice(12));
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
