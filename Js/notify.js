// Customer notification bell: order updates (customers/{uid}/notifications) + broadcasts from admin (broadcasts).
// Read-only for the customer except marking own notifications as read. Admin writes them from the admin panel.
import{fire}from'./firebase.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY='zj_bc_seen',ICON='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9"></path><path d="M10 20a2 2 0 0 0 4 0"></path></svg>';
let uid=null,unsubs=[],mine=[],bc=[],btn=null,panel=null,open=false;
const ms=x=>{try{return x&&x.toMillis?x.toMillis():x&&x.seconds?x.seconds*1000:Date.now()}catch{return Date.now()}};
const seen=()=>{try{return +localStorage.getItem(KEY)||0}catch{return 0}},setSeen=t=>{try{localStorage.setItem(KEY,String(t))}catch{}};
const ago=t=>{const s=Math.max(1,Math.round((Date.now()-t)/1000));if(s<60)return'just now';if(s<3600)return Math.floor(s/60)+' min ago';if(s<86400)return Math.floor(s/3600)+' h ago';return new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short'})};
const all=()=>[...mine.map(n=>({...n,k:'m'})),...bc.map(n=>({...n,k:'b',read:ms(n.createdAt)<=seen()}))].sort((a,b)=>ms(b.createdAt)-ms(a.createdAt)).slice(0,40);
const unread=()=>uid?all().filter(n=>!n.read).length:0;
const paint=()=>{if(!btn)return;const n=unread(),b=btn.querySelector('.bn');b.textContent='';b.hidden=!n;if(open)list()};
const list=()=>{if(!uid){panel.innerHTML='<div class="bh"><b>Notifications</b><button type="button" data-x aria-label="Close">×</button></div><p class="be">Log in to see your order updates and offers from Zayumi Jewels.</p><p style="text-align:center;margin:0 0 18px"><a class="btn" href="#/login">Login</a></p>';return}const L=all();panel.innerHTML=`<div class="bh"><b>Notifications</b><button type="button" data-x aria-label="Close">×</button></div>${L.length?L.map(n=>{const inner=`<b>${esc(n.title)}</b><span>${esc(n.body)}</span><i>${ago(ms(n.createdAt))}</i>`;return n.k==='m'&&n.orderId?`<a class="bi${n.read?'':' un'}" href="#/account/orders/${encodeURIComponent(n.orderId)}">${inner}</a>`:`<div class="bi${n.read?'':' un'}">${inner}</div>`}).join(''):'<p class="be">No notifications yet.</p>'}`};
const markRead=async()=>{const f=await fire();const u=mine.filter(n=>!n.read).slice(0,30);if(bc.length)setSeen(Math.max(...bc.map(n=>ms(n.createdAt))));if(!u.length){paint();return}
 try{const b=f.writeBatch(f.db);u.forEach(n=>b.update(f.doc(f.db,'customers',uid,'notifications',n.id),{read:true}));await b.commit()}catch{}};
const toggle=async e=>{e&&e.stopPropagation();open=!open;panel.hidden=!open;if(open){list();if(uid)await markRead()}};
const mountUi=()=>{if(btn)return;const host=document.querySelector('.acc-ico');if(!host)return;btn=document.createElement('button');btn.type='button';btn.className='bell';btn.setAttribute('aria-label','Notifications');btn.innerHTML=ICON+'<i class="bn" hidden></i>';let hr=host.parentNode;if(!hr.classList.contains('hr')){const w=document.createElement('div');w.className='hr';hr.insertBefore(w,host);w.appendChild(host);hr=w}hr.insertBefore(btn,host);
 panel=document.createElement('div');panel.className='bpn';panel.hidden=true;document.body.appendChild(panel);btn.onclick=toggle;
 panel.addEventListener('click',e=>{if(e.target.closest('[data-x]')||e.target.closest('a')){open=false;panel.hidden=true}});
 addEventListener('hashchange',()=>{open=false;if(panel)panel.hidden=true});document.addEventListener('click',e=>{if(open&&!panel.contains(e.target)&&!btn.contains(e.target)){open=false;panel.hidden=true}})};
const stop=()=>{unsubs.forEach(u=>{try{u()}catch{}});unsubs=[];mine=[];bc=[];open=false;if(panel)panel.hidden=true};
let ready=false;
export async function setUser(user){const id=user&&user.uid||null;if(ready&&id===uid)return;ready=true;stop();uid=id;mountUi();paint();if(!uid)return;
 try{const f=await fire();if(uid!==id)return;
  unsubs.push(f.onSnapshot(f.query(f.collection(f.db,'customers',uid,'notifications'),f.orderBy('createdAt','desc'),f.limit(30)),s=>{mine=s.docs.map(d=>({id:d.id,...d.data()}));paint()},()=>{}));
  unsubs.push(f.onSnapshot(f.query(f.collection(f.db,'broadcasts'),f.orderBy('createdAt','desc'),f.limit(10)),s=>{bc=s.docs.map(d=>({id:d.id,...d.data()}));paint()},()=>{}))}catch{}}
