// Orders: list with search + filters, order detail, status workflow, notes and append-only history.
// Payment data is READ-ONLY here; it is written only by the payment backend.
import{$,esc,N,R,ts,toDate,dayKey,FS,AUTH,cssOnce,ST,loadOrders,waLink,isCod}from'./common.js';
import{readPayment,money,flags,dupUtrs,refundNeeded,PAY_LABEL}from'./payments.js';
import{toast,confirmBox,av,skel}from'./ui.js';
const S={rows:[],last:null,done:false,q:'',st:'',pm:'',ps:'',from:'',to:''};
const PF={...PAY_LABEL,refund:'Refund needed (cancelled, money received)'};
const badge=(t,c='')=>`<i class="bg ${c}">${esc(t)}</i>`;
const stB=s=>badge(ST[s]||s||'—',s==='cancelled'?'x':s==='delivered'?'g':'');
const pyB=o=>{const s=readPayment(o).status;return badge(PAY_LABEL[s],s==='paid'?'g':s==='unknown'?'x':'')};
const msg=(t,bad)=>toast(t,bad?'error':'ok');
const more=async()=>{const r=await loadOrders(100,S.last);S.rows=S.rows.concat(r.rows);S.last=r.last||S.last;S.done=r.done};
const hit=o=>{const c=o.customer||{},q=S.q.trim().toLowerCase(),d=toDate(o.createdAt),dk=d?dayKey(d):'',pay=readPayment(o).status;
 if(q&&!(String(o.id).toLowerCase().includes(q)||String(c.name||'').toLowerCase().includes(q)||(q.replace(/\D/g,'').length>=3&&String(c.phone||'').replace(/\D/g,'').includes(q.replace(/\D/g,'')))))return false;
 return(!S.st||o.status===S.st)&&(!S.pm||(isCod(o)?'COD':'UPI')===S.pm)&&(!S.ps||(S.ps==='refund'?refundNeeded(o):pay===S.ps))&&(!S.from||dk>=S.from)&&(!S.to||dk<=S.to)};
const opts=(m,v)=>Object.entries(m).map(([k,l])=>`<option value="${k}"${v===k?' selected':''}>${esc(l)}</option>`).join('');
const rowsDraw=()=>{const L=S.rows.filter(hit),cod=L.filter(isCod).length;
 $('#zl').innerHTML=L.length?'<div class="lst">'+L.map(o=>{const c=o.customer||{},m=money(o);return`<a href="#" class="ir" data-z="open" data-id="${esc(o.id)}"><span class="rw">${av(c.name)}<span><b>${esc(c.name)}</b><br><span class="mu">${esc(o.id)} · ${esc(ts(o.createdAt))} · ${isCod(o)?'COD':'Prepaid'}</span></span></span><span class="r">${R(o.total)}${isCod(o)&&readPayment(o).status==='paid'?'<br><span class="mu">Collect '+R(m.balance)+'</span>':''}<br>${stB(o.status)} ${pyB(o)}${refundNeeded(o)?' '+badge('Refund needed','x'):''}</span></a>`}).join('')+'</div>':'<p class="empty">No matching orders in the loaded set.</p>';
 $('#zc').textContent=`Showing ${L.length} of ${S.rows.length} loaded orders (COD ${cod} · Prepaid ${L.length-cod}).${S.done?' All orders are loaded.':' Search and filters only cover loaded orders.'}`;
 $('#zm').hidden=S.done};
export const preset=o=>Object.assign(S,o);
export const mount=async(root,ctx)=>{await cssOnce();
 root.innerHTML=`<div class="zadm"><p id="nt" class="mu"></p>${skel(6)}</div>`;
 try{if(!S.rows.length)await more()}catch(e){ctx.fail(e);return}
 root.innerHTML=`<div class="zadm"><p id="nt" class="mu"></p>
 <div class="zf"><input id="zq" type="search" placeholder="Search order ID, name or phone" value="${esc(S.q)}" aria-label="Search orders">
 <select id="zst" aria-label="Status"><option value="">All statuses</option>${opts(ST,S.st)}</select>
 <select id="zpm" aria-label="Payment method"><option value="">COD + Prepaid</option><option value="COD"${S.pm==='COD'?' selected':''}>COD only</option><option value="UPI"${S.pm==='UPI'?' selected':''}>Prepaid (UPI) only</option></select>
 <select id="zps" aria-label="Payment status"><option value="">Any payment status</option>${opts(PF,S.ps)}</select>
 <label>From<input id="zfr" type="date" value="${esc(S.from)}"></label><label>To<input id="zto" type="date" value="${esc(S.to)}"></label></div>
 <p id="zc" class="mu"></p><div id="zl"></div><p class="act"><button class="btn o" id="zm" data-z="more">Load 100 older orders</button></p></div>`;
 const bind=(id,k)=>$(id).oninput=e=>{S[k]=e.target.value;rowsDraw();if(k==='q')idLookup()};
 bind('#zq','q');bind('#zst','st');bind('#zpm','pm');bind('#zps','ps');bind('#zfr','from');bind('#zto','to');rowsDraw();
 root.onclick=async e=>{const t=e.target.closest('[data-z]');if(!t)return;e.preventDefault();
  if(t.dataset.z==='open'){const o=S.rows.find(x=>x.id===t.dataset.id);if(o)showOrder(root,ctx,o,()=>mount(root,ctx))}
  if(t.dataset.z==='more'){t.disabled=true;try{await more();rowsDraw()}catch(x){ctx.fail(x)}t.disabled=false}}};
// An order ID typed in full that is not in the loaded set is fetched directly.
let lk='';const idLookup=async()=>{const q=S.q.trim().toUpperCase();if(!/^ZJ-[A-Z0-9]{4,}$/.test(q)||q===lk||S.rows.some(o=>o.id===q))return;lk=q;
 try{const f=await FS(),d=await f.getDoc(f.doc(f.db,'orders',q));if(d.exists()){S.rows.push({...d.data(),id:d.id});S.rows.sort((a,b)=>(toDate(b.createdAt)||0)-(toDate(a.createdAt)||0));rowsDraw()}}catch{}};
const histOf=async id=>{const f=await FS();return(await f.getDocs(f.query(f.collection(f.doc(f.db,'orders',id),'history'),f.orderBy('at','desc'),f.limit(50)))).docs.map(d=>d.data())};
// Status/note changes: ONE atomic batch = order update (status/adminNote only) + append-only history entry.
const write=async(o,patch,ev)=>{const f=await FS(),a=await AUTH(),who=a.auth.currentUser&&a.auth.currentUser.email,ref=f.doc(f.db,'orders',o.id),b=f.writeBatch(f.db);
 b.update(ref,{...patch,updatedAt:f.serverTimestamp()});b.set(f.doc(f.collection(ref,'history')),{at:f.serverTimestamp(),by:who,...ev});
 const NM={confirmed:['Order confirmed','Your order is confirmed and will be packed soon.'],packed:['Order packed','Your order is packed and ready to ship.'],shipped:['Order shipped','Your order is on its way to you.'],delivered:['Order delivered','Your order was delivered. If something is wrong, request a replacement from My Orders within 48 hours.'],cancelled:['Order cancelled','Your order was cancelled. Message us on WhatsApp if you have questions.']};
 if(ev&&ev.type==='status'&&o.uid&&NM[ev.to])b.set(f.doc(f.collection(f.doc(f.db,'customers',String(o.uid)),'notifications')),{title:NM[ev.to][0],body:NM[ev.to][1]+' Order '+o.id+'.',type:'order',orderId:String(o.id),createdAt:f.serverTimestamp(),read:false});
 await b.commit()};
export const showOrder=async(root,ctx,o,back)=>{await cssOnce();
 const c=o.customer||{},its=o.items||[],m=money(o),p=readPayment(o),F=flags(o,dupUtrs(S.rows)),done=o.status==='cancelled',paid=p.status==='paid';
 const rw=(k,v,x='')=>`<p class="tot ${x}"><span>${k}</span><b>${v}</b></p>`;
 root.innerHTML=`<div class="zadm"><p><a href="#" data-z="back">← Orders</a></p><div class="inv"><div class="ih"><div class="rw">${av(c.name)}<span><b>${esc(o.id)}</b><br><br><span class="mu">${esc(ts(o.createdAt))}</span></span></div><div class="r">${stB(o.status)}<br>${pyB(o)}</div></div>
 <p><b>${esc(c.name)}</b><br>${esc(c.phone)}<br>${esc(c.addr)}<br>Pincode ${esc(c.pin)}${c.land?'<br>Landmark: '+esc(c.land):''}</p>
 <div class="zt"><table><tr><th>Product</th><th>ID</th><th class="r">Qty</th><th class="r">Unit</th></tr>${its.map(x=>`<tr><td>${esc(x.name)}${x.variant?' ('+esc(x.variant)+')':''}</td><td>${esc(x.id)}</td><td class="r">${N(x.qty)}</td><td class="r">${R(x.price)}</td></tr>`).join('')}</table></div>
 ${rw('Goods (after discount)',R(m.goods))}${m.discount?rw('Discount'+(o.coupon?' ('+esc(o.coupon)+')':''),'−'+R(m.discount)):''}${rw('Delivery',m.deliveryFree?'Free':R(m.delivery))}${m.codCharge?rw('COD booking charge',R(m.codCharge)):''}${rw('Total',R(m.total),'big')}</div>
 ${refundNeeded(o)?`<div class="inv zw"><h3>Refund needed</h3><p><b>Money was received (${R(m.paid)} paid online).</b> Refund needed. Cancelling the order does not refund it and the payment status was not changed. Refund the customer by UPI first, then open Payments and tap “Mark refunded”.</p><p class="act"><button class="btn o" data-z="pay">Open in Payments</button></p></div>`:''}
 <div class="inv zp"><h3>Payment</h3>${rw('Method',m.cod?'Cash on Delivery (₹'+m.codCharge+' booking paid online)':'UPI Prepaid')}${rw('Payment status',esc(PAY_LABEL[p.status])+(p.status==='unknown'?' ('+esc(p.raw)+')':''))}${rw('Transaction / UTR',esc(p.utr||'—'))}${rw('Payment ID',esc(p.paymentId||'—'))}${rw('Paid at',esc(p.paidAt?ts(p.paidAt):'—'))}
 ${rw('Total',R(m.total))}${rw('Paid online',R(m.paid))}${rw(m.cod?'Balance to collect on delivery':'Balance on delivery',R(m.balance),m.cod&&m.balance&&paid&&!done?'big':'')}
 <p class="mu">Verification: ${p.verifiedBy||p.verifiedSource?esc([p.verifiedBy,p.verifiedSource].filter(Boolean).join(' · ')):'—'}${p.mailTs?' · mail time '+esc(ts(p.mailTs)):''}</p>
 <p class="act"><button class="btn o" data-z="pay">Open in Payments</button></p></div>
 ${F.length?`<div class="inv zw"><h3>Checks (warnings only)</h3><ul>${F.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}
 <p id="nt" class="mu"></p>
 <div class="inv fm"><h3>Update</h3><label>Status<select id="zs"${done?' disabled':''}>${opts(ST,o.status)}</select></label><label>Note (saved in history, max 500 characters)<input id="zn" maxlength="500"></label>
 <p class="act"><button class="btn" data-z="st"${done?' disabled':''}>Update status</button><button class="btn o" data-z="note">Save note only</button></p>${o.adminNote?`<p class="mu">Latest admin note: ${esc(o.adminNote)}</p>`:''}</div>
${o.uid?'<div class="inv fm"><h3>Message this customer</h3><p class="mu">Shows in their 🔔 bell on the site.</p><label>Title (max 60)<input id="zmt" maxlength="60" value="Message from Zayumi Jewels"></label><label>Message (max 300)<textarea id="zm" maxlength="300" rows="3" placeholder="e.g. Your order is delayed by 1 day. Sorry for the wait!"></textarea></label><p class="act"><button class="btn" data-z="tell">Send message</button></p></div>':''}
 <p class="act"><button class="btn o" data-z="slip">Packing slip</button></p>
 <p class="act">${o.invoiceNo?`<a href="#" class="btn o" data-go="view" data-n="${esc(o.invoiceNo)}">Invoice ${esc(o.invoiceNo)} / PDF</a>`:!done&&p.status!=='refunded'?'<button class="btn o" data-z="inv">Create invoice</button>':''}<a class="btn o" href="${waLink(c.phone,`Hi ${c.name||''}, this is Zayumi Jewels about your order ${o.id}.`)}" target="_blank" rel="noopener">WhatsApp customer</a></p>
 <h3>History</h3><div id="zh"><p class="mu">Loading…</p></div></div>`;
 histOf(o.id).then(H=>{$('#zh').innerHTML=H.length?H.map(h=>`<div class="ir"><span>${esc(h.type==='status'?(ST[h.from]||h.from)+' → '+(ST[h.to]||h.to):'Note')}${h.note?'<br><span class="mu">'+esc(h.note)+'</span>':''}</span><span class="mu r">${esc(ts(h.at))}<br>${esc(h.by)}</span></div>`).join(''):'<p class="mu">No history recorded yet.</p>'}).catch(()=>{$('#zh').innerHTML='<p class="er">History could not be loaded.</p>'});
 root.onclick=async e=>{const t=e.target.closest('[data-z]');if(!t)return;e.preventDefault();const z=t.dataset.z,note=$('#zn').value.trim();
  if(z==='back')return back();if(z==='slip')return ctx.open('packslip',{order:o,back:()=>showOrder(root,ctx,o,back)});if(z==='inv')return ctx.createInvoice(o);if(z==='pay')return ctx.open('payqueue',{find:o.id});
  if(z==='tell'){const m1=($('#zm')||{}).value?$('#zm').value.trim():'';if(!m1){msg('Type a message first.',1);return}t.disabled=true;try{const f=await FS();await f.addDoc(f.collection(f.doc(f.db,'customers',String(o.uid)),'notifications'),{title:(($('#zmt')||{}).value||'').trim().slice(0,60)||'Message from Zayumi Jewels',body:m1.slice(0,300),type:'info',orderId:String(o.id),createdAt:f.serverTimestamp(),read:false});$('#zm').value='';msg('Message sent to the customer.')}catch{msg('Could not send. Please try again.',1)}t.disabled=false;return}
  const to=$('#zs').value;
  try{if(z==='st'){if(to===o.status){msg('Choose a different status.',1);return}
    if(to==='cancelled'&&!await confirmBox({title:'Cancel this order?',text:paid?`Money was received (${R(m.paid)} paid online). Cancelling does NOT refund it and does not change the payment status. You must refund the customer yourself afterwards.`:'Cancelled orders cannot be reopened.',okText:'Cancel order',cancelText:'Keep order',danger:true}))return;
    t.disabled=true;await write(o,{status:to},{type:'status',from:o.status,to,...(note?{note}:{})});o.status=to;const r=S.rows.find(x=>x.id===o.id);if(r)r.status=to}
   if(z==='note'){if(!note){msg('Type a note first.',1);return}t.disabled=true;await write(o,{adminNote:note},{type:'note',note});o.adminNote=note}
   await showOrder(root,ctx,o,back);msg('Saved.')}
  catch(x){t.disabled=false;ctx.fail(x)}}};
