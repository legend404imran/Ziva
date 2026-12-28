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
  <div class="inv fm" style="margin-top:14px"><h3>Send to all customers</h3><p class="mu">Shows in the 🔔 bell of every logged-in customer. Keep it short.</p><label>Title (max 60)<input id="bt" maxlength="60"></label><label>Message (max 300)<textarea id="bb" maxlength="300" rows="3"></textarea></label><button class="btn" id="bs">Send to everyone</button></div>
  <h3 style="margin:18px 0 8px">Recent broadcasts</h3><div class="lst">${rows.length?rows.map(r=>`<div class="ir"><span><b>${esc(r.title)}</b><br>${esc(r.body)}<br><span class="mu">${esc(ts(r.createdAt))}</span></span><button class="btn o sm" data-del="${esc(r.id)}">Delete</button></div>`).join(''):'<p class="mu">Nothing sent yet.</p>'}</div></div>`;
  const fill=()=>{const k=($('#ps',root).value||'').trim().toLowerCase();const L=PL.filter(p=>!k||(p.name+' '+p.phone+' '+p.email).toLowerCase().includes(k));$('#pu',root).innerHTML=L.length?L.map(p=>`<option value="${esc(p.uid)}">${esc(p.name)}${p.phone?' · '+esc(p.phone):''}</option>`).join(''):'<option value="">No customer found</option>'};
  const TP=[['Sorry for the delay','Your order is delayed by a day. Sorry for the wait, it is on its way soon.'],['A special offer for you','We have a special offer just for you. Message us on WhatsApp to claim it.'],['Thank you!','Thank you for shopping with Zayumi Jewels. We hope you love your jewellery.']];
  root.querySelectorAll('[data-t]').forEach(x=>x.onclick=e=>{e.preventDefault();const t=TP[+x.dataset.t];$('#pt',root).value=t[0];$('#pb',root).value=t[1]});
  fill();$('#ps',root).oninput=fill;
  $('#po',root).onclick=async()=>{const u=$('#pu',root).value,t=$('#pt',root).value.trim(),b=$('#pb',root).value.trim();if(!u){toast('Choose a customer');return}if(!t||!b){toast('Write a title and a message');return}
   const who=($('#pu',root).selectedOptions[0]||{}).textContent||'this customer';
   if(!await confirmBox({title:'Send to '+who+'?',text:t,okText:'Send',cancelText:'Cancel'}))return;
   try{const f=await FS();await f.addDoc(f.collection(f.doc(f.db,'customers',u),'notifications'),{title:t,body:b,type:'info',createdAt:f.serverTimestamp(),read:false});toast('Sent');$('#pt',root).value='';$('#pb',root).value=''}catch{toast('Could not send. Please try again.')}};
  $('#bs',root).onclick=async()=>{const t=$('#bt',root).value.trim(),b=$('#bb',root).value.trim();if(!t||!b){toast('Write a title and a message');return}
   if(!await confirmBox({title:'Send to all customers?',text:t,okText:'Send',cancelText:'Cancel'}))return;
   try{const f=await FS();await f.addDoc(f.collection(f.db,'broadcasts'),{title:t,body:b,createdAt:f.serverTimestamp()});toast('Sent');draw()}catch{toast('Could not send. Please try again.')}};
  root.querySelectorAll('[data-del]').forEach(x=>x.onclick=async()=>{if(!await confirmBox({title:'Delete this broadcast?',okText:'Delete',cancelText:'Keep',danger:true}))return;try{const f=await FS();await f.deleteDoc(f.doc(f.db,'broadcasts',x.dataset.del));draw()}catch{toast('Could not delete')}})};
 draw()};
