// Shared helpers for the Phase 1 admin modules (read-only config, formatting, Firestore paging).
export const $=(s,e=document)=>e.querySelector(s);
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const N=x=>Math.max(0,+x||0);
export const R=n=>'₹'+N(n).toLocaleString('en-IN');
export const toDate=x=>{try{const d=x&&x.toDate?x.toDate():x?new Date(x):null;return d&&!isNaN(d)?d:null}catch{return null}};
export const ts=x=>{const d=toDate(x);return d?d.toLocaleString('en-IN',{day:'numeric',month:'short',year:'2-digit',hour:'2-digit',minute:'2-digit'}):'—'};
export const dayKey=d=>d.toLocaleDateString('en-CA');
export const FS=async()=>(await import('../firebase.js')).fire();
export const AUTH=async()=>(await import('../firebase.js')).authx();
export const cssOnce=()=>{if(!document.getElementById('zadm-css')){const l=document.createElement('link');l.id='zadm-css';l.rel='stylesheet';l.href='css/admin.css';document.head.appendChild(l)}};
export const loadJson=async u=>{try{return await(await fetch(u)).json()}catch{return null}};
let _cfg;export const config=async()=>_cfg||(_cfg=(await loadJson('data/config.json'))||{});
export const products=async()=>((await loadJson('data/products.json'))||{}).products||[];
// Workflow statuses. 'invoiced' is kept because the existing invoice flow sets it.
export const ST={new:'New',confirmed:'Confirmed',packed:'Packed',shipped:'Shipped',delivered:'Delivered',invoiced:'Invoiced',cancelled:'Cancelled'};
export const BOOKED=['new','confirmed','packed','shipped','delivered','invoiced'];
export const phoneKey=p=>String(p||'').replace(/\D/g,'').slice(-10);
export const waLink=(phone,text)=>{const p=String(phone||'').replace(/\D/g,'');return`https://wa.me/${p.length===10?'91'+p:p}?text=`+encodeURIComponent(text)};
// Newest-first page of orders. Pass the last snapshot as `after` for the next page.
export const loadOrders=async(size=100,after=null)=>{const f=await FS();const q=[f.collection(f.db,'orders'),f.orderBy('createdAt','desc')];if(after)q.push(f.startAfter(after));q.push(f.limit(size));
 const sn=await f.getDocs(f.query(...q));return{rows:sn.docs.map(d=>({...d.data(),id:d.id})),last:sn.docs[sn.docs.length-1]||null,done:sn.docs.length<size}};
