'use strict';
let archiveImageKey;
async function originalImage(token){
  if(!/^[a-f0-9]{64}$/.test(token))throw Error();
  const r=await fetch('image-'+token+'.bin');
  if(!r.ok)throw Error();
  const packet=new Uint8Array(await r.arrayBuffer());
  return crypto.subtle.decrypt({name:'AES-GCM',iv:packet.subarray(0,12),
    additionalData:new TextEncoder().encode(token)},archiveImageKey,packet.subarray(12));
}
const sessionName='atlas.unlock.v1';
function lockAtlas(){
  sessionStorage.removeItem(sessionName);
  location.reload();
}
window.addEventListener('pageshow',e=>{if(e.persisted&&!sessionStorage.getItem(sessionName))location.reload()});
async function unlockAtlas(name){
  if(name==='trees'){
    name='compact';
    const url=new URL(location.href);
    url.searchParams.delete('full');
    history.replaceState(history.state,'',url);
  }
  const gate=document.createElement('section');
  gate.id='gate';
  gate.innerHTML='<small>Family Atlas</small><h1>Open the family archive</h1><form><label for="password">Family password</label><input id="password" type="password" autocomplete="current-password" required><button class="primary">Unlock</button></form><p role="status">Unlock both trees in this tab.</p>';
  document.body.prepend(gate);
  const form=gate.querySelector('form'),input=form.querySelector('input'),msg=gate.querySelector('p');
  if(name==='compact')msg.textContent='Both trees, stories and studies. Open a picture to load it at full size.';
  const enc=new TextEncoder();
  let payload;
  return new Promise(resolve=>{
    async function attempt(cached){
      form.hidden=true;msg.textContent='Downloading encrypted archive…';
      try{
        if(!payload){
          async function get(url){
            const controller=new AbortController();
            const timer=setTimeout(()=>controller.abort(),120000);
            try{
              const r=await fetch(url,{cache:'no-store',signal:controller.signal});
              if(!r.ok)throw new Error('HTTP '+r.status);
              return new Uint8Array(await r.arrayBuffer());
            }finally{clearTimeout(timer)}
          }
          payload=await get(name+'.bin?t='+Date.now());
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
        const text=name==='compact'?new TextDecoder().decode(bytes):new TextDecoder().decode((await import('./vendor/fflate.js')).gunzipSync(new Uint8Array(bytes)));
        try{sessionStorage.setItem(sessionName,JSON.stringify(Array.from(raw)))}catch{}
        if(name==='compact')archiveImageKey=key;
        gate.remove();resolve(text);
      }catch(error){
        if(cached)try{sessionStorage.removeItem(sessionName)}catch{}
        msg.textContent=error.message==='release'?'The archive changed while downloading. Please retry.':error.name==='OperationError'?(cached?'Please unlock this release again.':'Incorrect password. Try again.'):msg.textContent.replace('…','')+' failed ('+(error.message.startsWith('HTTP ')?error.message:error.name)+'). Please retry.';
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
