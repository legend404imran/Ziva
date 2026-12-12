// Orders: list with search + filters, order detail, status workflow, notes and append-only history.
import{$,esc,N,R,ts,toDate,dayKey,FS,AUTH,cssOnce,config,products,ST,loadOrders,waLink}from'./common.js';
import{readPayment,money,flags,dupUtrs,PAY_LABEL}from'./payments.js';
const S={rows:[],last:null,done:false,q:'',st:'',pm:'',ps:'',from:'',to:''};
let CFG={},CAT=[];
const badge=(t,c='')=>`<i class="bg ${c}">${esc(t)}</i>`;
const stB=s=>badge(ST[s]||s||'—',s==='cancelled'?'x':s==='delivered'?'g':'');
const pyB=o=>{const s=readPayment(o).status;return badge(PAY_LABEL[s],s==='paid'?'g':s==='failed'||s==='expired'?'x':'')};
const msg=(t,bad)=>{const e=$('#zmsg');if(e){e.className=bad?'er':'ok';e.textContent=t}};
const more=async()=>{const r=await loadOrders(100,S.last);S.rows=S.rows.concat(r.rows);S.last=r.last||S.last;S.done=r.done};
const hit=o=>{const c=o.customer||{},q=S.q.trim().toLowerCase(),d=toDate(o.createdAt),dk=d?dayKey(d):'',pay=readPayment(o).status;
 if(q&&!(String(o.id).toLowerCase().includes(q)||String(c.name||'').toLowerCase().includes(q)||(q.replace(/\D/g,'').length>=3&&String(c.phone||'').replace(/\D/g,'').includes(q.replace(/\D/g,'')))))return false;
 return(!S.st||o.status===S.st)&&(!S.pm||o.pay===S.pm)&&(!S.ps||pay===S.ps)&&(!S.from||dk>=S.from)&&(!S.to||dk<=S.to)};
const opts=(m,v)=>Object.entries(m).map(([k,l])=>`<option value="${k}"${v===k?' selected':''}>${esc(l)}</option>`).join('');
const rowsDraw=()=>{const L=S.rows.filter(hit),cod=L.filter(o=>o.pay==='COD').length;
 $('#zl').innerHTML=L.length?L.map(o=>{const c=o.customer||{};return`<a href="#" class="ir" data-z="open" data-id="${esc(o.id)}"><span><b>${esc(c.name)}</b><br><span class="mu">${esc(o.id)} · ${esc(ts(o.createdAt))} · ${o.pay==='COD'?'COD':'Prepaid'}</span></span><span class="r">${R(o.total)}<br>${stB(o.status)} ${pyB(o)}</span></a>`}).join(''):'<p class="empty">No matching orders in the loaded set.</p>';
 $('#zc').textContent=`Showing ${L.length} of ${S.rows.length} loaded orders (COD ${cod} · Prepaid ${L.length-cod}).${S.done?' All orders are loaded.':' Search and filters only cover loaded orders.'}`;
 $('#zm').hidden=S.done};
export const mount=async(root,ctx)=>{cssOnce();[CFG,CAT]=await Promise.all([config(),products()]);
 root.innerHTML='<div class="zadm"><p><a href="#" data-go="home">← Dashboard</a></p><h1 class="ttl">Orders</h1><p id="nt" class="mu">Loading…</p></div>';
 try{if(!S.rows.length)await more()}catch(e){ctx.fail(e);return}
 root.innerHTML=`<div class="zadm"><p><a href="#" data-go="home">← Dashboard</a></p><h1 class="ttl">Orders</h1><p id="nt" class="mu"></p>
 <div class="zf"><input id="zq" type="search" placeholder="Search order ID, name or phone" value="${esc(S.q)}" aria-label="Search orders">
 <select id="zst" aria-label="Status"><option value="">All statuses</option>${opts(ST,S.st)}</select>
 <select id="zpm" aria-label="Payment method"><option value="">COD + Prepaid</option><option value="COD"${S.pm==='COD'?' selected':''}>COD only</option><option value="UPI"${S.pm==='UPI'?' selected':''}>Prepaid (UPI) only</option></select>
 <select id="zps" aria-label="Payment status"><option value="">Any payment status</option>${opts(PAY_LABEL,S.ps)}</select>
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
// Status/note changes: ONE atomic batch = order update + append-only history entry (server timestamp).
const write=async(o,patch,ev)=>{const f=await FS(),a=await AUTH(),who=a.auth.currentUser&&a.auth.currentUser.email,ref=f.doc(f.db,'orders',o.id),b=f.writeBatch(f.db);
 b.update(ref,{...patch,updatedAt:f.serverTimestamp()});b.set(f.doc(f.collection(ref,'history')),{at:f.serverTimestamp(),by:who,...ev});await b.commit()};
export const showOrder=async(root,ctx,o,back)=>{cssOnce();if(!CAT.length)[CFG,CAT]=await Promise.all([config(),products()]);
 const c=o.customer||{},its=o.items||[],m=money(o,CFG),F=flags(o,CFG,CAT,dupUtrs(S.rows)),p=m.p,done=o.status==='cancelled';
 const rw=(k,v)=>`<p class="tot"><span>${k}</span><b>${v}</b></p>`;
 root.innerHTML=`<div class="zadm"><p><a href="#" data-z="back">← Orders</a></p><div class="inv"><div class="ih"><div><b>${esc(o.id)}</b><br><span class="mu">${esc(ts(o.createdAt))}</span></div><div class="r">${stB(o.status)}<br>${pyB(o)}</div></div>
 <p><b>${esc(c.name)}</b><br>${esc(c.phone)}<br>${esc(c.addr)}<br>Pincode ${esc(c.pin)}${c.land?'<br>Landmark: '+esc(c.land):''}</p>
 <div class="zt"><table><tr><th>Product</th><th>ID</th><th class="r">Qty</th><th class="r">Unit</th></tr>${its.map(x=>`<tr><td>${esc(x.name)}${x.variant?' ('+esc(x.variant)+')':''}</td><td>${esc(x.id)}</td><td class="r">${N(x.qty)}</td><td class="r">${R(x.price)}</td></tr>`).join('')}</table></div>
 ${rw('Subtotal',R(o.subtotal))}${N(o.discount)?rw('Coupon'+(o.coupon?' ('+esc(o.coupon)+')':''),'−'+R(o.discount)):''}${m.legacyCharge?rw('COD charge (legacy field)',R(m.legacyCharge)):''}${rw('Delivery',esc(o.deliveryNote||'—'))}${rw('Stored total (excl. delivery)',R(o.total))}</div>
 <div class="inv zp"><h3>Payment</h3>${rw('Method',o.pay==='COD'?'Cash on Delivery':'UPI Prepaid')}${rw('Payment status',esc(PAY_LABEL[p.status]))}${rw('Transaction / UTR',esc(p.utr||'—'))}${rw('Order amount (goods)',R(m.base))}${rw('Amount paid (verified)',R(m.paid))}
 ${m.cod?rw('COD advance (configured)',m.configuredAdvance?R(m.configuredAdvance):'not configured')+rw('Remaining COD at delivery',R(m.due)):rw('Still to collect',R(m.due))}
 ${m.provisional!==null?`<p class="mu">Not counted yet: if the ${R(m.configuredAdvance)} advance gets verified, the remaining COD would become ${R(m.provisional)}. Awaiting verification counts as ₹0 paid.</p>`:''}
 <p class="mu">Verification: ${p.status==='paid'?`server-verified${p.paidAt?' · '+esc(ts(p.paidAt)):''}`:p.status==='unpaid'?'no record from the payment backend':'not verified'}${p.gatewayOrderId?' · gateway order '+esc(p.gatewayOrderId):''}${p.raw?' · raw status “'+esc(p.raw)+'”':''}</p></div>
 ${F.length?`<div class="inv zw"><h3>Checks (warnings only)</h3><ul>${F.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><p class="mu">These compare the customer’s browser data with the public catalog. They are not security; server-side validation is still needed.</p></div>`:''}
 <p id="nt" class="mu"></p><p id="zmsg"></p>
 <div class="inv fm"><h3>Update</h3><label>Status<select id="zs"${done?' disabled':''}>${opts(ST,o.status)}</select></label><label>Note (saved in history, max 500 characters)<input id="zn" maxlength="500"></label>
 <p class="act"><button class="btn" data-z="st"${done?' disabled':''}>Update status</button><button class="btn o" data-z="note">Save note only</button></p>${o.adminNote?`<p class="mu">Latest admin note: ${esc(o.adminNote)}</p>`:''}</div>
 <p class="act">${o.invoiceNo?`<a href="#" class="btn o" data-go="view" data-n="${esc(o.invoiceNo)}">Invoice ${esc(o.invoiceNo)} / PDF</a>`:!done?'<button class="btn o" data-z="inv">Create invoice</button>':''}<a class="btn o" href="${waLink(c.phone,`Hi ${c.name||''}, this is Zayumi Jewels about your order ${o.id}.`)}" target="_blank" rel="noopener">WhatsApp customer</a></p>
 <h3>History</h3><div id="zh"><p class="mu">Loading…</p></div></div>`;
 histOf(o.id).then(H=>{$('#zh').innerHTML=H.length?H.map(h=>`<div class="ir"><span>${esc(h.type==='status'?(ST[h.from]||h.from)+' → '+(ST[h.to]||h.to):'Note')}${h.note?'<br><span class="mu">'+esc(h.note)+'</span>':''}</span><span class="mu r">${esc(ts(h.at))}<br>${esc(h.by)}</span></div>`).join(''):'<p class="mu">No history recorded yet.</p>'}).catch(e=>{$('#zh').innerHTML='<p class="er">History could not be loaded (the new Firestore rules may not be published yet).</p>'});
 root.onclick=async e=>{const t=e.target.closest('[data-z]');if(!t)return;e.preventDefault();const z=t.dataset.z,note=$('#zn').value.trim();
  if(z==='back')return back();if(z==='inv')return ctx.createInvoice(o);
  const to=$('#zs').value;
  try{if(z==='st'){if(to===o.status){msg('Choose a different status.',1);return}if(to==='cancelled'&&!confirm('Mark this order as cancelled? Cancelled orders cannot be reopened.'))return;
    t.disabled=true;await write(o,{status:to},{type:'status',from:o.status,to,...(note?{note}:{})});o.status=to;const r=S.rows.find(x=>x.id===o.id);if(r)r.status=to}
   if(z==='note'){if(!note){msg('Type a note first.',1);return}t.disabled=true;await write(o,{adminNote:note},{type:'note',note});o.adminNote=note}
   await showOrder(root,ctx,o,back);msg('Saved.')}
  catch(x){t.disabled=false;ctx.fail(x)}}};
