'use strict';
(async()=>{
  const data=JSON.parse(await unlockAtlas('film'));
  const get=id=>document.getElementById(id);
  const movie=get('movie'),load=get('load'),scenes=get('scenes'),book=get('book'),msg=get('progress');
  const raw=Uint8Array.from(JSON.parse(sessionStorage.getItem(sessionName)));
  const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
  get('lock').onclick=lockAtlas;
  const doc=new DOMParser().parseFromString(data.html,'text/html');
  book.append(...doc.body.childNodes);
  const chapters=[...book.querySelectorAll('article')].map((a,i)=>{
    const title=a.querySelector('h2').textContent;
    scenes.add(new Option(title,i));
    const [m,s]=title.slice(0,5).split(':').map(Number);
    return m*60+s;
  });
  let pending=0;
  function select(i){scenes.value=i;get('read').href='#c'+i}
  function seek(t){
    pending=t;select(Math.max(0,chapters.findLastIndex(x=>x<=t)));
    get('cinema').scrollIntoView();
    if(movie.readyState){movie.currentTime=t;movie.play().catch(()=>{})}
    else if(!load.disabled)load.click();
  }
  scenes.onchange=()=>seek(chapters[scenes.selectedIndex]);
  movie.ontimeupdate=()=>select(Math.max(0,chapters.findLastIndex(x=>x<=movie.currentTime)));
  for(const a of book.querySelectorAll('a')){
    const path=a.getAttribute('href');
    if(path.startsWith('Almon.mp4')||path.startsWith('Watch.html')){
      a.href='#cinema';a.onclick=e=>{e.preventDefault();seek(Number(path.split('#t=')[1]||0))};
    }else if(Object.hasOwn(data.files,path)){
      const bytes=Uint8Array.from(atob(data.files[path]),c=>c.charCodeAt(0));
      const photo=path.endsWith('.jpg');
      a.href=URL.createObjectURL(new Blob([bytes],{type:photo?'image/jpeg':'text/csv'}));
      if(photo)a.target='_blank';else a.download=path;
    }else if(path.startsWith('https://')){a.target='_blank';a.rel='noreferrer'}
  }
  load.textContent='Load film · '+Math.ceil(data.size/1e6)+' MB';
  load.onclick=async()=>{
    load.disabled=true;
    try{
      const parts=[];
      for(const name of data.chunks){
        msg.textContent='Loading '+Math.round(parts.length/data.chunks.length*100)+'%';
        const res=await fetch(name);if(!res.ok)throw Error();
        const bytes=new Uint8Array(await res.arrayBuffer());
        parts.push(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:new TextEncoder().encode(name)},key,bytes.subarray(12)));
      }
      movie.onloadedmetadata=()=>{movie.currentTime=pending;movie.play().catch(()=>{})};
      movie.src=URL.createObjectURL(new Blob(parts,{type:'video/mp4'}));
      movie.hidden=false;load.hidden=true;msg.textContent='';
    }catch{load.disabled=false;msg.textContent='Could not load film. Try again.'}
  };
  get('cinema').hidden=false;
  const chapter=location.hash.slice(1);
  if(/^c[0-9]+$/.test(chapter)&&get(chapter)){
    const i=Number(chapter.slice(1));pending=chapters[i];select(i);
    get(chapter).scrollIntoView();
  }
})();
