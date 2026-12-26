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
          const response=await fetch(name+'.bin',{cache:'no-cache'});
          if(!response.ok)throw Error();
          let bytes=new Uint8Array(await response.arrayBuffer());
          if(name==='trees'&&bytes.length===6&&new TextDecoder().decode(bytes.slice(0,5))==='ATLAS'){
            const parts=await Promise.all(Array.from({length:bytes[5]},async (_,i)=>{
              const r=await fetch('trees-'+i+'.bin',{cache:'no-cache'});
              if(!r.ok)throw Error();
              return r.arrayBuffer();
            }));
            bytes=new Uint8Array(await new Blob(parts).arrayBuffer());
          }
          payload=bytes;
        }
        let raw;
        if(cached)raw=new Uint8Array(JSON.parse(cached));
        else{
          const material=await crypto.subtle.importKey('raw',enc.encode(input.value),'PBKDF2',false,['deriveBits']);
          raw=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:payload.slice(0,16),iterations:600000,hash:'SHA-256'},material,256));
        }
        input.value='';
        const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
        const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:payload.slice(16,28),additionalData:enc.encode(name)},key,payload.slice(28));
        const text=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
        try{sessionStorage.setItem(sessionName,JSON.stringify(Array.from(raw)))}catch{}
        gate.remove();resolve(text);
      }catch(error){
        msg.textContent=error.name==='OperationError'?(cached?'Please unlock this release again.':'Incorrect password. Try again.'):'Unable to open the archive. Check your connection and use a current browser.';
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
