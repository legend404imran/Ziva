// Offers (bargaining). Live list of pending offers (onSnapshot), Accept / Reject / Counter through POST {payApi}/v1/admin_offer,
// history of the last 30 answered offers, nav badge, beep + toast for a NEW pending offer.
// The browser never writes to `offers`; only the payment server does. The customer uid is never shown.
import{$,esc,N,R,ts,FS,AUTH,cssOnce,config}from'./common.js';
import{toast,confirmBox,modal,busy,skel,av}from'./ui.js';
const S={pend:[],unsub:null,subs:new Set(),first:true,err:null,tick:null,bc:null,ac:null,hist:null};
const nowS=()=>Math.floor(Date.now()/1000);
// An offer still marked 'pending' after its 5-minute deadline is really expired (the server only notices when someone reads it).
const live=o=>o.status==='pending'&&N(o.pendingUntilTs)>nowS();
export const derive=o=>o.status==='pending'&&!live(o)?'expired':o.status;
export const pendingCount=()=>S.pend.filter(live).length;
const badge=()=>{const n=pendingCount();document.querySelectorAll('#nav [data-tab=more] .nbd').forEach(b=>{b.textContent=n>9?'9+':String(n);b.hidden=!n})};
const beep=()=>{try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;const c=S.ac||(S.ac=new A());if(c.state==='suspended')c.resume();const o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=880;g.gain.setValueAtTime(.0001,c.currentTime);g.gain.exponentialRampToValueAtTime(.25,c.currentTime+.02);g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+.4);o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+.45)}catch{}};
export const startWatch=async ctx=>{if(S.unsub)return;S.first=true;const f=await FS();
 S.unsub=f.onSnapshot(f.query(f.collection(f.db,'offers'),f.where('status','==','pending')),sn=>{
  sn.docChanges().forEach(ch=>{if(ch.type==='added'&&!S.first){const o={...ch.doc.data(),id:ch.doc.id};if(live(o)){beep();toast(`New offer: ${o.productName} — ${R(o.offerPrice)} offered (list ${R(o.listPrice)})`,'ok',8000)}}});
  S.first=false;S.pend=sn.docs.map(d=>({...d.data(),id:d.id}));S.err=null;badge();S.subs.forEach(fn=>fn())},
  e=>{S.err=e;S.subs.forEach(fn=>fn())});
 S.tick=setInterval(()=>{badge();S.subs.forEach(fn=>fn('tick'))},1000);
 try{S.bc=new BroadcastChannel('zadm-offers');S.bc.onmessage=()=>{if(ctx&&ctx.open)ctx.open('offers')}}catch{}};
export const stopWatch=()=>{if(S.unsub){try{S.unsub()}catch{}S.unsub=null}clearInterval(S.tick);S.tick=null;if(S.bc){try{S.bc.close()}catch{}S.bc=null}S.pend=[];S.subs.clear();badge()};
// ---- admin_offer API
export const callAdminOffer=async(cfg,body)=>{const base=String(cfg.payApi||'').trim().replace(/\/+$/,'');if(!/^https:\/\//.test(base))throw Object.assign(new Error('payApi is not set in Data/config.json, so offers cannot be answered from here.'),{code:'no_api'});
 const a=await AUTH(),u=a.auth.currentUser;if(!u)throw new Error('You are not logged in.');
 const r=await fetch(base+'/v1/admin_offer',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await u.getIdToken()},body:JSON.stringify(body)});
 let j=null;try{j=await r.json()}catch{}
 if(!r.ok||!j||j.ok!==true)throw Object.assign(new Error((j&&j.message)||`Offer API error (HTTP ${r.status}).`),{code:j&&j.error});return j};
const mmss=s=>{s=Math.max(0,s);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};
const pct=o=>N(o.listPrice)?Math.round((N(o.listPrice)-N(o.offerPrice))/N(o.listPrice)*100):0;
const counterBox=o=>new Promise(res=>{const s=modal(`<p class="ui-p">${esc(o.customerName)} offered ${R(o.offerPrice)}. List price is ${R(o.listPrice)}. Your price must be above the offer and below the list price.</p><label class="ui-l">Your counter price (₹)<input data-autofocus inputmode="numeric" id="cp" maxlength="7" autocomplete="off"></label><label class="ui-l">Note for the customer (optional)<input id="cn" maxlength="100"></label><p class="er" id="ce" role="alert"></p><div class="ui-act"><button class="btn o" data-close>Cancel</button><button class="btn" id="cok">Send counter</button></div>`,{title:'Counter price',onClose:v=>res(v||null)});
 const go=()=>{const v=$('#cp').value.trim();if(!/^\d+$/.test(v)){$('#ce').textContent='Type the price as a whole number.';return}const p=+v;if(p<=N(o.offerPrice)){$('#ce').textContent=`Counter must be MORE than the customer's offer (${R(o.offerPrice)}).`;return}if(p>=N(o.listPrice)){$('#ce').textContent=`Counter must be LESS than the list price (${R(o.listPrice)}).`;return}s.close({price:p,note:$('#cn').value.trim()})};
 $('#cok').onclick=go;s.el.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go()}})});
const card=o=>{const lv=live(o);return`<div class="inv" data-oid="${esc(o.id)}"><div class="ih"><div class="rw">${av(o.customerName)}<span><b>${esc(o.productName)}${o.variant?' ('+esc(o.variant)+')':''}</b><br><span class="mu">${esc(o.customerName)} · ${esc(o.customerPhone)}</span></span></div><div class="r"><span class="cd ${lv?'':'ex'}" data-cd="${esc(o.id)}">${lv?mmss(N(o.pendingUntilTs)-nowS()):'Expired'}</span></div></div>
 <p class="tot"><span>List price</span><b>${R(o.listPrice)}</b></p><p class="tot big"><span>Customer offers</span><b>${R(o.offerPrice)} <span class="mu">(${pct(o)}% off)</span></b></p><p class="tot"><span>In stock</span><b>${N(o.stock)}</b></p>
 <p class="act"><button class="btn" data-z="acc" ${lv?'':'disabled'}>Accept</button><button class="btn od" data-z="rej" ${lv?'':'disabled'}>Reject</button><button class="btn o" data-z="ctr" ${lv?'':'disabled'}>Counter price</button></p></div>`};
const HST={accepted:['Accepted','g'],used:['Used','g'],rejected:['Rejected','x'],countered:['Countered','w'],expired:['Expired',''],cancelled:['Cancelled','']};
const loadHist=async()=>{const f=await FS();const sn=await f.getDocs(f.query(f.collection(f.db,'offers'),f.orderBy('createdTs','desc'),f.limit(40)));
 return sn.docs.map(d=>({...d.data(),id:d.id})).filter(o=>!live(o)).slice(0,30)};
const histRow=o=>{const st=derive(o),[l,k]=HST[st]||[st,''],fin=st==='countered'?N(o.counterPrice):N(o.finalPrice);return`<div class="ir"><span class="rw">${av(o.customerName)}<span><b>${esc(o.productName)}</b><br><span class="mu">${esc(o.customerName)} · ${esc(ts(N(o.createdTs)*1000))}</span></span></span><span class="r">${R(o.offerPrice)}${fin?` → ${R(fin)}`:''}<br><i class="bg ${k}">${esc(l)}</i></span></div>`};
export const mount=async(root,ctx)=>{document.body.classList.remove('full');await cssOnce();const cfg=await config();await startWatch(ctx);
 root.innerHTML=`<div class="zadm"><p><a href="#" data-go="more">← More</a></p><h3>Waiting for your answer</h3><p id="nt" class="mu"></p><div id="ol">${skel(2)}</div><p class="mu">Customers wait 5 minutes. An accepted price stays valid for the customer for 30 minutes.</p><h3>History <span class="mu">(last 30 answered)</span></h3><div id="oh">${skel(3)}</div><p class="act"><button class="btn o" data-z="rh">Refresh history</button></p></div>`;
 const draw=mode=>{const L=$('#ol');if(!L)return;
  if(mode==='tick'){root.querySelectorAll('[data-cd]').forEach(el=>{const o=S.pend.find(x=>x.id===el.dataset.cd);if(!o)return;if(live(o))el.textContent=mmss(N(o.pendingUntilTs)-nowS());else if(!el.classList.contains('ex')){el.textContent='Expired';el.classList.add('ex');el.closest('[data-oid]').querySelectorAll('[data-z]').forEach(b=>b.disabled=true)}});
   const gone=S.pend.some(o=>!live(o)&&nowS()-N(o.pendingUntilTs)>=60&&root.querySelector(`[data-oid="${CSS.escape(o.id)}"]`));if(!gone)return}
  if(S.err){L.innerHTML='<p class="er">Offers could not be read. If this is the first time, the Firestore rules for offers may not be published yet.</p>';return}
  const shown=S.pend.filter(o=>live(o)||nowS()-N(o.pendingUntilTs)<60).sort((a,b)=>N(a.pendingUntilTs)-N(b.pendingUntilTs));
  L.innerHTML=shown.length?shown.map(card).join(''):'<p class="empty">No offers waiting. You will get a beep and a message when one arrives.</p>'};
 const hist=async()=>{try{S.hist=await loadHist();$('#oh').innerHTML=S.hist.length?'<div class="lst">'+S.hist.map(histRow).join('')+'</div>':'<p class="empty">No answered offers yet.</p>'}catch{$('#oh').innerHTML='<p class="er">History could not be loaded.</p>'}};
 S.subs.clear();const sub=m=>{if(!root.querySelector('#ol')){S.subs.delete(sub);return}draw(m)};S.subs.add(sub);sub();hist();
 const call=async(o,btn,action,price,note)=>{const row=btn.closest('[data-oid]');const all=row.querySelectorAll('[data-z]');
  try{await busy(btn,async()=>{all.forEach(b=>{if(b!==btn)b.disabled=true});await callAdminOffer(cfg,{offerId:o.id,action,...(price?{price}:{}),...(note?{note}:{})})},'Sending…');
   toast(action==='accept'?'Offer accepted. The customer has 30 minutes to buy.':action==='reject'?'Offer rejected.':`Counter price ${R(price)} sent.`,'ok');hist()}
  catch(x){if(x.code==='offer_not_pending')toast('This offer was already answered or has expired.','info',6000);else toast(x.message||String(x),'error');sub();hist()}};
 root.onclick=async e=>{const t=e.target.closest('[data-z]');if(!t)return;const z=t.dataset.z;if(z==='rh'){$('#oh').innerHTML=skel(3);return hist()}
  const row=t.closest('[data-oid]');if(!row)return;const o=S.pend.find(x=>x.id===row.dataset.oid);if(!o)return;
  if(!live(o)){toast('This offer has expired.','info');return}
  if(z==='acc'){if(await confirmBox({title:'Accept this offer?',text:`${o.customerName} offered ${R(o.offerPrice)} for ${o.productName} (list ${R(o.listPrice)}).\nThe customer gets 30 minutes to buy at ${R(o.offerPrice)}.`,okText:'Accept'}))call(o,t,'accept')}
  else if(z==='rej'){if(await confirmBox({title:'Reject this offer?',text:`${o.customerName}'s offer of ${R(o.offerPrice)} will be rejected.`,okText:'Reject',danger:true}))call(o,t,'reject')}
  else if(z==='ctr'){const v=await counterBox(o);if(v)call(o,t,'counter',v.price,v.note)}}};
