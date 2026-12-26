'use strict';
const sessionName='atlas.unlock.v1';
function lockAtlas(){
  sessionStorage.removeItem(sessionName);
  location.reload();
}
window.addEventListener('pageshow',e=>{if(e.persisted&&!sessionStorage.getItem(sessionName))location.reload()});
async function unlockAtlas(name){
  const gate=document.createElement('section');
  gate.id='gate';
  gate.innerHTML='<small>Family Atlas</small><h1>Open the family archive</h1><form><label for="password">Family password</label><input id="password" type="password" autocomplete="current-password" required><button class="primary">Unlock</button></form><p role="status">Unlock both trees in this tab.</p>';
  document.body.prepend(gate);
  const form=gate.querySelector('form'),input=form.querySelector('input'),msg=gate.querySelector('p');
  const enc=new TextEncoder();
  let payload;
  return new Promise(resolve=>{
    async function attempt(cached){
      form.hidden=true;msg.textContent='Opening…';
      try{
        if(!payload){
          async function get(url){
            const controller=new AbortController();
            const timer=setTimeout(()=>controller.abort(),120000);
            try{
              const r=await fetch(url,{cache:'no-store',signal:controller.signal});
              if(!r.ok)throw Error();
              return new Uint8Array(await r.arrayBuffer());
            }finally{clearTimeout(timer)}
          }
          if(name==='trees'){
            const manifest=JSON.parse(new TextDecoder().decode(await get('release.bin?t='+Date.now())));
            const {length,size,hashes}=manifest;
            if(!Number.isSafeInteger(length)||length<=28||length>512*1024*1024||
               size!==40*1024*1024||hashes.length!==Math.ceil(length/size))throw Error();
            const all=new Uint8Array(length);
            for(let i=0;i<hashes.length;i++){
              msg.textContent='Downloading family archive · part '+(i+1)+' of '+hashes.length+' ('+Math.ceil(length/1048576)+' MB total)…';
              const url='trees-'+i+'.bin?v='+hashes[i];
              for(let retry=0;retry<2;retry++){
                const part=await get(url+(retry?'&retry='+Date.now():''));
                const digest=await crypto.subtle.digest('SHA-256',part);
                const actual=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
                if(actual===hashes[i] && part.length===Math.min(size,length-i*size)){
                  all.set(part,i*size);break;
                }
                if(retry)throw new Error('release');
              }
            }
            payload=all;
          }else payload=await get(name+'.bin?t='+Date.now());
        }
        msg.textContent='Unlocking archive…';
        let raw;
        if(cached)raw=new Uint8Array(JSON.parse(cached));
        else{
          const material=await crypto.subtle.importKey('raw',enc.encode(input.value.trim()),'PBKDF2',false,['deriveBits']);
          raw=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:payload.slice(0,16),iterations:600000,hash:'SHA-256'},material,256));
        }
        input.value='';
        const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
        const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:payload.slice(16,28),additionalData:enc.encode(name)},key,payload.subarray(28));
        payload=null;msg.textContent="Preparing profiles and pictures…";
        const text=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
        try{sessionStorage.setItem(sessionName,JSON.stringify(Array.from(raw)))}catch{}
        gate.remove();resolve(text);
      }catch(error){
        if(cached)try{sessionStorage.removeItem(sessionName)}catch{}
        msg.textContent=error.message==='release'?'The archive changed while downloading. Please retry.':error.name==='OperationError'?(cached?'Please unlock this release again.':'Incorrect password. Try again.'):'Unable to open the archive. Check your connection and use a current browser.';
        form.hidden=false;input.focus();
      }
    }
    form.onsubmit=e=>{e.preventDefault();attempt(null)};
    let cached;try{cached=sessionStorage.getItem(sessionName)}catch{}
    if(cached)attempt(cached);else input.focus();
  });
}
if(document.body.dataset.tree){
  unlockAtlas(document.body.dataset.tree).then(html=>{
    document.open();document.write(html);document.close();
  });
}
