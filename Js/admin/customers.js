// Customers: built from orders (the store has guest checkout only, so there are no customer accounts).
// Grouped by the last 10 digits of the phone number. No passwords or auth data exist or are shown.
import{$,esc,N,R,ts,toDate,cssOnce,loadOrders,phoneKey,ST}from'./common.js';
import{readPayment,PAY_LABEL}from'./payments.js';
import{av,skel}from'./ui.js';
import{showOrder}from'./orders.js';
const S={rows:[],last:null,done:false,q:''};
const group=()=>{const m=new Map();for(const o of S.rows){const c=o.customer||{},k=phoneKey(c.phone)||'?'+o.id,g=m.get(k)||{k,name:c.name||'',phone:c.phone||'',orders:[],spent:0,last:null};
  g.orders.push(o);if(o.status!=='cancelled'&&readPayment(o).status!=='refunded')g.spent+=N(o.total);const d=toDate(o.createdAt);if(d&&(!g.last||d>g.last)){g.last=d;g.name=c.name||g.name;g.phone=c.phone||g.phone}m.set(k,g)}
 return[...m.values()].sort((a,b)=>(b.last||0)-(a.last||0))};
const more=async()=>{const r=await loadOrders(200,S.last);S.rows=S.rows.concat(r.rows);S.last=r.last||S.last;S.done=r.done};
export const mount=async(root,ctx)=>{await cssOnce();
 root.innerHTML=`<div class="zadm"><p><a href="#" data-go="more">← More</a></p><p id="nt" class="mu"></p>${skel(6)}</div>`;
 try{if(!S.rows.length)await more()}catch(e){ctx.fail(e);return}
 const list=()=>{const q=S.q.trim().toLowerCase(),qd=q.replace(/\D/g,''),G=group().filter(g=>!q||g.name.toLowerCase().includes(q)||(qd.length>=3&&g.phone.replace(/\D/g,'').includes(qd)));
  $('#zl').innerHTML=G.length?'<div class="lst">'+G.map(g=>`<a href="#" class="ir" data-z="c" data-k="${esc(g.k)}"><span class="rw">${av(g.name)}<span><b>${esc(g.name)}</b><br><span class="mu">${esc(g.phone)} · last order ${esc(ts(g.last))}</span></span></span><span class="r">${g.orders.length} order${g.orders.length>1?'s':''}<br>${R(g.spent)}</span></a>`).join('')+'</div>':'<p class="empty">No matching customers.</p>';
  $('#zc').textContent=`${G.length} customer(s) from ${S.rows.length} loaded orders.${S.done?' All orders are loaded.':' Not all-time yet: load older orders to include earlier customers.'}`;$('#zm').hidden=S.done};
 root.innerHTML=`<div class="zadm"><p><a href="#" data-go="more">← More</a></p><p id="nt" class="mu"></p><div class="zf"><input id="zq" type="search" placeholder="Search name or phone" value="${esc(S.q)}" aria-label="Search customers"></div><p id="zc" class="mu"></p><div id="zl"></div><p class="act"><button class="btn o" id="zm" data-z="more">Load 200 older orders</button></p><p class="mu">Spent = sum of order totals (incl. delivery), excluding cancelled and refunded orders. Customers are identified by phone number.</p></div>`;
 $('#zq').oninput=e=>{S.q=e.target.value;list()};list();
 const detail=g=>{root.innerHTML=`<div class="zadm"><p><a href="#" data-z="back">← Customers</a></p><h1 class="ttl">${esc(g.name)}</h1><div class="inv"><p>${esc(g.phone)}</p><p class="tot"><span>Orders</span><b>${g.orders.length}</b></p><p class="tot"><span>Spent (excl. cancelled/refunded)</span><b>${R(g.spent)}</b></p></div><h3>Order history</h3>${g.orders.map(o=>`<a href="#" class="ir" data-z="o" data-id="${esc(o.id)}"><span><b>${esc(o.id)}</b><br><span class="mu">${esc(ts(o.createdAt))} · ${o.pay==='COD'?'COD':'Prepaid'} · ${esc(PAY_LABEL[readPayment(o).status])}</span></span><span class="r">${R(o.total)}<br><i class="bg ${o.status==='cancelled'?'x':''}">${esc(ST[o.status]||o.status)}</i></span></a>`).join('')}</div>`;
  root.onclick=e=>{const t=e.target.closest('[data-z]');if(!t)return;e.preventDefault();
   if(t.dataset.z==='back')mount(root,ctx);
   if(t.dataset.z==='o'){const o=g.orders.find(x=>x.id===t.dataset.id);if(o)showOrder(root,ctx,o,()=>detail(g))}}};
 root.onclick=async e=>{const t=e.target.closest('[data-z]');if(!t)return;e.preventDefault();
  if(t.dataset.z==='c'){const g=group().find(x=>x.k===t.dataset.k);if(g)detail(g)}
  if(t.dataset.z==='more'){t.disabled=true;try{await more();list()}catch(x){ctx.fail(x)}t.disabled=false}}};
