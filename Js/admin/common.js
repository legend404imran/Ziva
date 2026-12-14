// Shared helpers for the admin modules (formatting, config loading, Firestore paging).
export const $=(s,e=document)=>e.querySelector(s);
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const N=x=>Math.max(0,+x||0);
export const R=n=>'₹'+N(n).toLocaleString('en-IN');
// Accepts Firestore Timestamp, Date, ISO string, {seconds}, or epoch (seconds or milliseconds).
export const toDate=x=>{try{if(x&&x.toDate)return x.toDate();if(x&&typeof x==='object'&&x.seconds!==undefined)return new Date(x.seconds*1000);if(typeof x==='number')x=x<1e11?x*1000:x;const d=x?new Date(x):null;return d&&!isNaN(d)?d:null}catch{return null}};
export const ts=x=>{const d=toDate(x);return d?d.toLocaleString('en-IN',{day:'numeric',month:'short',year:'2-digit',hour:'2-digit',minute:'2-digit'}):'—'};
export const dayKey=d=>d.toLocaleDateString('en-CA');
export const FS=async()=>(await import('../firebase.js')).fire();
export const AUTH=async()=>(await import('../firebase.js')).authx();
// The repo folders are written "Css/Data" or "css/data" depending on who uploaded; try both.
export const cssOnce=async()=>{if(document.getElementById('zadm-css'))return;for(const u of['css/admin.css','Css/admin.css']){try{const r=await fetch(u,{method:'HEAD'});if(r.ok){const l=document.createElement('link');l.id='zadm-css';l.rel='stylesheet';l.href=u;document.head.appendChild(l);return}}catch{}}};
export const loadJson=async(...paths)=>{for(const u of paths){try{const r=await fetch(u);if(r.ok)return await r.json()}catch{}}return null};
let _cfg;export const config=async()=>_cfg||(_cfg=(await loadJson('Data/config.json','data/config.json'))||{});
export const products=async()=>((await loadJson('Data/products.json','data/products.json'))||{}).products||[];
// Order workflow statuses (admin's own flow). 'invoiced' is kept because the invoice flow sets it.
export const ST={new:'New',confirmed:'Confirmed',packed:'Packed',shipped:'Shipped',delivered:'Delivered',invoiced:'Invoiced',cancelled:'Cancelled'};
export const BOOKED=['new','confirmed','packed','shipped','delivered','invoiced'];
export const isCod=o=>(o.pay||o.paymentMethod)==='COD';
export const phoneKey=p=>String(p||'').replace(/\D/g,'').slice(-10);
export const waLink=(phone,text)=>{const p=String(phone||'').replace(/\D/g,'');return`https://wa.me/${p.length===10?'91'+p:p}?text=`+encodeURIComponent(text)};
// Newest-first page of orders. Pass the last snapshot as `after` for the next page.
export const loadOrders=async(size=100,after=null)=>{const f=await FS();const q=[f.collection(f.db,'orders'),f.orderBy('createdAt','desc')];if(after)q.push(f.startAfter(after));q.push(f.limit(size));
 const sn=await f.getDocs(f.query(...q));return{rows:sn.docs.map(d=>({...d.data(),id:d.id})),last:sn.docs[sn.docs.length-1]||null,done:sn.docs.length<size}};
