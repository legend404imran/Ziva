// Messages to customers' notification bell: (1) broadcast to everyone, (2) a message to ONE customer who has ordered before.
// Customers who have never ordered cannot be picked (the admin has no list of them).
import{$,esc,ts,FS,cssOnce}from'./common.js';
import{toast,confirmBox}from'./ui.js';
const people=async f=>{const m=new Map();try{const q=f.query(f.collection(f.db,'orders'),f.orderBy('createdAt','desc'),f.limit(400));(await f.getDocs(q)).docs.forEach(d=>{const o=d.data(),u=o.uid;if(u&&!m.has(u)){const c=o.customer||{};m.set(u,{uid:u,name:c.name||'Customer',phone:c.phone||'',email:c.email||''})}})}catch{}return[...m.values()]};
export const mount=async root=>{document.body.classList.remove('full');await cssOnce();
 let PL=[];
 const draw=async()=>{let rows=[];try{const f=await FS();rows=(await f.getDocs(f.query(f.collection(f.db,'broadcasts'),f.orderBy('createdAt','desc'),f.limit(10)))).docs.map(d=>({id:d.id,...d.data()}));if(!PL.length)PL=await people(f)}catch{}
  root.innerHTML=`<div class="zadm"><p><a href="#" data-go="more">← More</a></p>
  <div class="inv fm"><h3>Send to one customer</h3><p class="mu">Shows only in that customer's 🔔 bell. You can pick customers who have placed an order.</p>
   <p class="act" id="tp"><button class="btn o sm" data-t="0">Order delay</button><button class="btn o sm" data-t="1">Special offer</button><button class="btn o sm" data-t="2">Thank you</button></p><label>Search<input id="ps" placeholder="Name or phone" autocomplete="off"></label>
   <label>Customer<select id="pu"></select></label>
   <label>Title (max 60)<input id="pt" maxlength="60"></label><label>Message (max 300)<textarea id="pb" maxlength="300" rows="3"></textarea></label><button class="btn" id="po">Send to this customer</button></div>
  <div class="inv fm" style="margin-top:14px"><h3>Give a private coupon</h3><p class="mu">Only this customer can use it, only once. It is sent to their 🔔 bell with the code.</p>
   <label>Search<input id="cs" placeholder="Name or phone" autocomplete="off"></label><label>Customer<select id="cu"></select></label>
   <label>Coupon type<select id="ct"><option value="flat">Flat ₹ off</option><option value="percent">Percent % off</option><option value="freeship">Free delivery</option></select></label>
   <label id="cvl">Amount (₹ or %)<input id="cv" inputmode="numeric" placeholder="e.g. 50"></label>
   <label>Minimum order (₹, 0 = none)<input id="cm" inputmode="numeric" value="0"></label>
   <label>Valid for (days)<input id="cd" inputmode="numeric" value="7"></label>
   <button class="btn" id="cg">Create and send coupon</button></div>
  <div class="inv fm" style="margin-top:14px"><h3>Send to all customers</h3><p class="mu">Shows in the 🔔 bell of every logged-in customer. Keep it short.</p><label>Title (max 60)<input id="bt" maxlength="60"></label><label>Message (max 300)<textarea id="bb" maxlength="300" rows="3"></textarea></label><button class="btn" id="bs">Send to everyone</button></div>
  <h3 style="margin:18px 0 8px">Recent broadcasts</h3><div class="lst">${rows.length?rows.map(r=>`<div class="ir"><span><b>${esc(r.title)}</b><br>${esc(r.body)}<br><span class="mu">${esc(ts(r.createdAt))}</span></span><button class="btn o sm" data-del="${esc(r.id)}">Delete</button></div>`).join(''):'<p class="mu">Nothing sent yet.</p>'}</div></div>`;
  const fill=()=>{const k=($('#ps',root).value||'').trim().toLowerCase();const L=PL.filter(p=>!k||(p.name+' '+p.phone+' '+p.email).toLowerCase().includes(k));$('#pu',root).innerHTML=L.length?L.map(p=>`<option value="${esc(p.uid)}">${esc(p.name)}${p.phone?' · '+esc(p.phone):''}</option>`).join(''):'<option value="">No customer found</option>'};
  const TP=[['Sorry for the delay','Your order is delayed by a day. Sorry for the wait, it is on its way soon.'],['A special offer for you','We have a special offer just for you. Message us on WhatsApp to claim it.'],['Thank you!','Thank you for shopping with Zayumi Jewels. We hope you love your jewellery.']];
  root.querySelectorAll('[data-t]').forEach(x=>x.onclick=e=>{e.preventDefault();const t=TP[+x.dataset.t];$('#pt',root).value=t[0];$('#pb',root).value=t[1]});
  fill();$('#ps',root).oninput=fill;
  const fill2=()=>{const k=($('#cs',root).value||'').trim().toLowerCase();const L=PL.filter(p=>!k||(p.name+' '+p.phone+' '+p.email).toLowerCase().includes(k));$('#cu',root).innerHTML=L.length?L.map(p=>`<option value="${esc(p.uid)}">${esc(p.name)}${p.phone?' · '+esc(p.phone):''}</option>`).join(''):'<option value="">No customer found</option>'};
  fill2();$('#cs',root).oninput=fill2;$('#ct',root).onchange=()=>{$('#cvl',root).style.display=$('#ct',root).value==='freeship'?'none':''};
  $('#cg',root).onclick=async()=>{const u=$('#cu',root).value,ty=$('#ct',root).value,v=+($('#cv',root).value||0),mn=+($('#cm',root).value||0),dy=+($('#cd',root).value||0);
   if(!u){toast('Choose a customer');return}if(ty!=='freeship'&&!(v>0)){toast('Enter the amount');return}if(ty==='percent'&&v>90){toast('Percent must be 90 or less');return}if(!(dy>=1&&dy<=90)||!(mn>=0)||v<0){toast('Check days (1 to 90) and minimum order');return}
   const who=($('#cu',root).selectedOptions[0]||{}).textContent||'this customer',lab=ty==='flat'?'₹'+v+' off':ty==='percent'?v+'% off':'free delivery';
   if(!await confirmBox({title:'Send coupon to '+who+'?',text:lab+(mn?' on orders above ₹'+mn:'')+', valid '+dy+' days, single use.',okText:'Send',cancelText:'Cancel'}))return;
   const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let code='ZJ';{const r=new Uint32Array(5);crypto.getRandomValues(r);code+=[...r].map(x=>A[x%A.length]).join('')}
   const ex=new Date(Date.now()+dy*864e5),exs=ex.getFullYear()+'-'+String(ex.getMonth()+1).padStart(2,'0')+'-'+String(ex.getDate()).padStart(2,'0');
   try{const f=await FS();await f.setDoc(f.doc(f.db,'customers',u,'coupons',code),{code,type:ty,value:ty==='freeship'?0:v,minOrder:mn,maxDiscount:0,payment:'any',active:true,oncePerDevice:true,used:false,expires:exs,createdAt:f.serverTimestamp()});
    await f.addDoc(f.collection(f.doc(f.db,'customers',u),'notifications'),{title:'A coupon just for you',body:'Use code '+code+' at checkout for '+lab+(mn?' on orders above ₹'+mn:'')+'. Valid till '+exs+'. Only you can use it, once.',type:'coupon',createdAt:f.serverTimestamp(),read:false});
    toast('Coupon '+code+' sent');$('#cv',root).value=''}catch{toast('Could not send. Please try again.')}};
  $('#po',root).onclick=async()=>{const u=$('#pu',root).value,t=$('#pt',root).value.trim(),b=$('#pb',root).value.trim();if(!u){toast('Choose a customer');return}if(!t||!b){toast('Write a title and a message');return}
   const who=($('#pu',root).selectedOptions[0]||{}).textContent||'this customer';
   if(!await confirmBox({title:'Send to '+who+'?',text:t,okText:'Send',cancelText:'Cancel'}))return;
   try{const f=await FS();await f.addDoc(f.collection(f.doc(f.db,'customers',u),'notifications'),{title:t,body:b,type:'info',createdAt:f.serverTimestamp(),read:false});toast('Sent');$('#pt',root).value='';$('#pb',root).value=''}catch{toast('Could not send. Please try again.')}};
  $('#bs',root).onclick=async()=>{const t=$('#bt',root).value.trim(),b=$('#bb',root).value.trim();if(!t||!b){toast('Write a title and a message');return}
   if(!await confirmBox({title:'Send to all customers?',text:t,okText:'Send',cancelText:'Cancel'}))return;
   try{const f=await FS();await f.addDoc(f.collection(f.db,'broadcasts'),{title:t,body:b,createdAt:f.serverTimestamp()});toast('Sent');draw()}catch{toast('Could not send. Please try again.')}};
  root.querySelectorAll('[data-del]').forEach(x=>x.onclick=async()=>{if(!await confirmBox({title:'Delete this broadcast?',okText:'Delete',cancelText:'Keep',danger:true}))return;try{const f=await FS();await f.deleteDoc(f.doc(f.db,'broadcasts',x.dataset.del));draw()}catch{toast('Could not delete')}})};
 draw()};
