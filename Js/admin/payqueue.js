// Payments tab: review queue and manual actions. The browser NEVER writes payment or order fields;
// Approve / Reject / Refund are requests to the payment API (POST {payApi}/v1/admin_payment).
import{$,esc,N,R,ts,toDate,FS,AUTH,cssOnce,config}from'./common.js';
import{PS_LABEL,reasonText}from'./payments.js';
import{toast,confirmBox,av,skel}from'./ui.js';
const S={tab:'queue',rows:[],busy:false,find:''};
const TABS={queue:'Needs action',refund:'Refund queue',success:'Successful',find:'Find'};
const ACT={approve:{label:'Approve',ask:'Approve this payment? Only do this after you have seen the money in your FamApp / bank. The order will be created.'},
 reject:{label:'Reject',ask:'Reject this payment? The customer will not get an order.'},
 refund:{label:'Mark refunded',ask:'Mark as refunded? Do this ONLY after you have already sent the money back to the customer by UPI.'}};
const q=async(f,...c)=>(await f.getDocs(f.query(f.collection(f.db,'payments'),...c))).docs.map(d=>({...d.data(),id:d.id}));
const when=p=>toDate(p.utrSubmittedTs)||toDate(p.createdTs)||0;
const load=async()=>{const f=await FS(),W=f.where;let r=[];
 if(S.tab==='queue'){const[a,b]=await Promise.all([q(f,W('status','==','verification_required'),f.limit(100)),q(f,W('status','==','pending'),f.limit(100))]);
  const s=x=>x.sort((m,n)=>when(n)-when(m));r=[...s(a),...s(b)]}
 else if(S.tab==='refund')r=(await q(f,W('reason','==','duplicate_payment_needs_refund'),f.limit(100))).filter(p=>p.status!=='refunded');
 else if(S.tab==='success')r=(await q(f,W('status','==','successful'),f.limit(100))).sort((m,n)=>when(n)-when(m));
 else if(S.tab==='find'&&S.find){const k=S.find.trim().toUpperCase();if(/-P\d+$/.test(k)){const d=await f.getDoc(f.doc(f.db,'payments',k));r=d.exists()?[{...d.data(),id:d.id}]:[]}else r=await q(f,W('orderId','==',k),f.limit(50))}
 S.rows=r};
const card=(p,ok)=>{const c=p.customer||{},st=p.status,can=ok&&!S.busy,act=(a,cls='o')=>`<button class="btn ${cls}" data-z="act" data-a="${a}" data-id="${esc(p.id)}"${can?'':' disabled'}>${ACT[a].label}</button>`;
 return`<div class="inv" data-card="${esc(p.id)}"><div class="ih"><div class="rw">${av(c.name)}<span><b>${esc(p.orderId)}</b><br><span class="mu">${esc(p.id)}</span></span></div><div class="r"><b>${R(p.amountOnline)}</b><br><i class="bg ${st==='successful'?'g':st==='failed'||st==='verification_required'?'x':''}">${esc(PS_LABEL[st]||st)}</i></div></div>
 <p><b>${esc(c.name)}</b> · ${esc(c.phone)}<br>UTR / Transaction ID: <b>${esc(p.utr||'—')}</b><br>Method: ${esc(p.pay==='COD'?'COD booking charge':p.pay==='UPI'?'Prepaid':p.pay||'—')}</p>
 ${p.reason?`<p class="er">${esc(reasonText(p.reason))}</p>`:''}<p class="mu">Started ${esc(ts(p.createdTs))} · UTR submitted ${esc(ts(p.utrSubmittedTs))}</p>
 ${st==='verification_required'||st==='pending'?`<div class="fm"><label>Note (optional)<input class="zn" maxlength="300"></label></div><p class="act">${act('approve','')}${act('reject')}</p>`:st==='successful'?`<div class="fm"><label>Note (optional)<input class="zn" maxlength="300"></label></div><p class="act">${act('refund')}</p><p class="mu">Send the money back by UPI first, then tap this.</p>`:''}</div>`};
// Calls the payment backend. Throws Error(message) on any failure.
export const callAdminPayment=async(cfg,paymentId,action,note)=>{const base=String(cfg.payApi||'').trim().replace(/\/+$/,'');
 if(!/^https:\/\//.test(base))throw new Error('payApi is not set in Data/config.json, so payment actions are switched off.');
 const a=await AUTH(),u=a.auth.currentUser;if(!u)throw new Error('You are not logged in.');
 const r=await fetch(base+'/v1/admin_payment',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await u.getIdToken()},body:JSON.stringify({paymentId,action,...(note?{note}:{})})});
 let j=null;try{j=await r.json()}catch{}
 if(!r.ok||!j||j.ok!==true)throw new Error((j&&j.message)||`Payment API error (HTTP ${r.status}).`);return j};
export const mount=async(root,ctx,arg)=>{await cssOnce();const cfg=await config(),ok=/^https:\/\//.test(String(cfg.payApi||'').trim());
 if(arg&&arg.find){S.tab='find';S.find=arg.find}
 const msg=(t,bad)=>toast(t,bad?'error':'ok');
 const draw=async(note)=>{root.innerHTML=`<div class="zadm">
  ${ok?'':'<p class="er">payApi is not set in Data/config.json. You can look at payments, but Approve / Reject / Refund are switched off.</p>'}
  <p class="act">${Object.entries(TABS).map(([k,l])=>`<button class="btn ${S.tab===k?'':'o'}" data-z="tab" data-t="${k}">${l}</button>`).join('')}</p>
  ${S.tab==='find'?`<div class="zf"><input id="zq" type="search" placeholder="Order ID (ZJ-…) or payment ID (…-P1)" value="${esc(S.find)}"><button class="btn o" data-z="go">Find</button></div>`:''}
  <p id="nt" class="mu"></p><div id="zl">${skel(4)}</div></div>`;if(note)msg(note.t,note.bad);
  try{await load()}catch(e){$('#zl').innerHTML='';ctx.fail(e);return}
  $('#zl').innerHTML=S.rows.length?S.rows.map(p=>card(p,ok)).join('')+(S.tab==='success'?'<p class="mu">Showing up to 100 successful payments, not necessarily the newest. Use Find for a specific order.</p>':''):`<p class="empty">${S.tab==='queue'?'Nothing needs action right now.':S.tab==='find'&&!S.find?'Type an order ID or payment ID.':'No payments found.'}</p>`;
  if(S.tab==='queue')$('#zl').insertAdjacentHTML('afterbegin',`<p class="mu">${S.rows.filter(p=>p.status==='verification_required').length} need review, ${S.rows.filter(p=>p.status==='pending').length} pending. Review items come first.</p>`)};
 root.onclick=async e=>{const t=e.target.closest('[data-z]');if(!t)return;e.preventDefault();const z=t.dataset.z;
  if(z==='tab'){S.tab=t.dataset.t;return draw()}
  if(z==='go'){S.find=$('#zq').value;return draw()}
  if(z==='act'){const a=t.dataset.a,id=t.dataset.id,card=t.closest('[data-card]'),note=card.querySelector('.zn').value.trim();
   if(!await confirmBox({title:ACT[a].label+'?',text:`${ACT[a].ask}\n\nPayment: ${id}`,okText:ACT[a].label,danger:a!=='approve'}))return;
   S.busy=true;root.querySelectorAll('[data-z=act]').forEach(b=>b.disabled=true);
   try{await callAdminPayment(cfg,id,a,note);S.busy=false;await draw({t:`Done: ${ACT[a].label} (${id}).`})}
   catch(x){S.busy=false;await draw({t:x.message||String(x),bad:1})}}};
 draw()};
