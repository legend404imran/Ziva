// "Offer alerts" card used inside Settings: Alerts key (VAPID) + enable/disable alerts on this phone.
import{$,esc,FS}from'./common.js';
import{toast,busy}from'./ui.js';
import*as P from'./push.js';
const CFG=['offerRules','config'];
export const render=async box=>{if(!box)return;
 const f=await FS(),ref=f.doc(f.db,...CFG);let vapid='',cfgErr=false,here=false;
 try{const s=await f.getDoc(ref);vapid=s.exists()?String(s.data().vapidKey||''):''}catch{cfgErr=true}
 const h=P.hashHere();if(h){try{here=(await f.getDoc(f.doc(f.db,'adminTokens',h))).exists()}catch{here=false}}
 const sup=await P.support(),perm='Notification'in window?Notification.permission:'unsupported';
 box.innerHTML=`<div class="card"><h3>Offer alerts</h3><p class="mu">Get a notification on this phone when a customer sends an offer that needs your answer.</p>${cfgErr?'<p class="er">The alerts settings could not be read. The Firestore rules for offers may not be published yet.</p>':''}
 <label class="fl">Alerts key (VAPID)<input id="vk" value="${esc(vapid)}" autocomplete="off" placeholder="Paste the public key from Firebase › Cloud Messaging" ${cfgErr?'disabled':''}></label><p class="act"><button class="btn o" data-z="vk" ${cfgErr?'disabled':''}>Save key</button></p>
 <p class="mu" id="as">${here?'✓ Alerts are ON for this phone.':'Alerts are OFF for this phone.'}${perm==='denied'?' Notifications are blocked in the browser settings for this site.':''}</p>${sup.ok?'':`<p class="er">${esc(sup.why)}</p>`}
 <p class="act"><button class="btn" data-z="on" ${sup.ok&&!cfgErr?'':'disabled'}>Enable offer alerts on this phone</button><button class="btn od" data-z="off" ${here?'':'disabled'}>Disable</button></p></div>`;
 box.onclick=async e=>{const t=e.target.closest('[data-z]');if(!t)return;const z=t.dataset.z;
  if(z==='vk'){const v=$('#vk').value.trim();if(!/^[A-Za-z0-9_-]{50,150}$/.test(v)){toast('That does not look like a VAPID key (about 87 letters and numbers, no spaces).','error');return}
   try{await busy(t,()=>f.setDoc(ref,{vapidKey:v}),'Saving…');toast('Alerts key saved.','ok')}catch(x){toast(x.message||String(x),'error')}}
  if(z==='on'){try{const v=$('#vk').value.trim();if(!v){toast('Paste and save the Alerts key first.','error');return}await busy(t,()=>P.enable(v),'Enabling…');toast('Offer alerts are ON for this phone.','ok');render(box)}catch(x){toast(x.message||String(x),'error')}}
  if(z==='off'){try{const ok=await busy(t,()=>P.disable(),'Disabling…');toast(ok?'Offer alerts are OFF for this phone.':'Alerts are OFF here, but the token could not be fully revoked.','ok');render(box)}catch(x){toast(x.message||String(x),'error')}}}};
