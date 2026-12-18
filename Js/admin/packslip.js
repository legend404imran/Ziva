// Packing slip for one order: items, customer, address and the cash to collect. Print-friendly (use the browser's Print / Save as PDF).
import{esc,N,R,ts,cssOnce}from'./common.js';
import{readPayment,money}from'./payments.js';
export const mount=async(root,ctx,arg)=>{await cssOnce();document.body.classList.remove('full');const o=arg&&arg.order;if(!o){ctx.home();return}
 const c=o.customer||{},m=money(o),p=readPayment(o),its=o.items||[],qty=its.reduce((a,x)=>a+N(x.qty),0),cancelled=o.status==='cancelled';
 const pay=cancelled?'<div class="sl-x">CANCELLED — DO NOT SHIP</div>':m.cod?`<div class="sl-pay">COLLECT CASH ON DELIVERY<b>${R(m.balance)}</b><span>₹${N(o.codCharge)} booking charge already paid online</span></div>`:p.status==='paid'?'<div class="sl-pay ok">PREPAID — nothing to collect</div>':'<div class="sl-x">Payment not verified — check before shipping</div>';
 root.innerHTML=`<div class="zadm"><div class="np"><p><a href="#" data-z="back">← Back to order</a></p><p class="act"><button class="btn" data-z="print">Print / Save as PDF</button></p><p class="mu">On your phone choose “Save as PDF” or your printer in the print screen.</p></div>
 <div class="slip" id="slip"><div class="sl-h"><b>Zayumi Jewels</b><span>Packing slip</span></div><div class="sl-r"><span>Order <b>${esc(o.id)}</b></span><span>${esc(ts(o.createdAt))}</span></div>${pay}
 <div class="sl-box"><div class="sl-l">Ship to</div><div class="sl-n">${esc(c.name)}</div><div>${esc(c.addr)}</div><div>Pincode <b>${esc(c.pin)}</b>${c.land?' · Landmark: '+esc(c.land):''}</div><div class="sl-ph">Phone: <b>${esc(c.phone)}</b></div></div>
 <table><tr><th>#</th><th>Item</th><th>ID</th><th class="r">Qty</th></tr>${its.map((x,i)=>`<tr><td>${i+1}</td><td>${esc(x.name)}${x.variant?' ('+esc(x.variant)+')':''}</td><td>${esc(x.id)}</td><td class="r"><b>${N(x.qty)}</b></td></tr>`).join('')}<tr><td colspan="3" class="r">Total pieces</td><td class="r"><b>${qty}</b></td></tr></table>
 <div class="sl-f"><span>Order total ${R(m.total)} · Paid online ${R(m.paid)}</span><span>Packed by: __________</span></div></div></div>`;
 root.onclick=e=>{const t=e.target.closest('[data-z]');if(!t)return;e.preventDefault();if(t.dataset.z==='back')return arg.back&&arg.back();if(t.dataset.z==='print')window.print()}};
