// Data layer for the Firestore docs catalog/products, catalog/coupons, catalog/settings.
// Every save is a transaction that checks the version number `v`, so two devices can never overwrite each other.
import{FS,AUTH,N,loadJson}from'./common.js';
export class Conflict extends Error{constructor(){super('The catalogue was changed somewhere else (another phone or tab). Reload and try again. Nothing was saved.');this.conflict=true}}
export const SOFT=800000,HARD=950000;                       // bytes; Firestore's hard limit is 1 MiB per document
export const sizeOf=o=>new Blob([JSON.stringify(o)]).size;
const C={};let chain=Promise.resolve();
// 'products' -> catalog/products ; 'offerRules/floors' -> offerRules/floors (any name with a slash is a full path)
export const ref=(f,n)=>String(n).includes('/')?f.doc(f.db,...String(n).split('/')):f.doc(f.db,'catalog',n);
export const read=async(name,force)=>{if(C[name]!==undefined&&!force)return C[name];const f=await FS(),s=await f.getDoc(ref(f,name));return C[name]=s.exists()?s.data():null};
const who=async()=>{const a=await AUTH();return(a.auth.currentUser&&a.auth.currentUser.email)||''};
const strip=d=>{const{v,updatedAt,updatedBy,...r}=d;return structuredClone(r)};
// save(name, mut, {retry}): mut(draft) edits a private copy; the copy is written only if v is still the same.
// With retry:true a changed version (e.g. the payment server lowered stock after an order) is NOT overwritten:
// the latest document is read again, ONLY mut() is re-applied on top of it, and it is saved again (max 3 retries).
export const save=(name,mut,opt={})=>chain=chain.catch(()=>{}).then(async()=>{let retried=false;
 for(let a=0;;a++){const base=await read(name,a>0);if(!base)throw new Error('This part of the catalogue is not set up yet.');
  const draft=strip(base);mut(draft);const size=sizeOf(draft);if(size>HARD)throw new Error(`The catalogue would be ${Math.round(size/1024)} KB, which is too big (limit about 950 KB). Delete old products or photos first.`);
  const f=await FS(),rf=ref(f,name),by=await who();
  try{const out=await f.runTransaction(f.db,async tx=>{const s=await tx.get(rf);if(!s.exists()||N(s.data().v)!==N(base.v))throw new Conflict();const nd={...draft,v:N(base.v)+1,updatedAt:f.serverTimestamp(),updatedBy:by};tx.set(rf,nd);return nd});
   C[name]={...out,updatedAt:new Date()};return{doc:C[name],size,retried}}
  catch(e){if(e.conflict&&opt.retry&&a<3){retried=true;continue}throw e}}});
// First-time creation. Never overwrites an existing document.
export const create=async(name,data)=>{const f=await FS(),rf=ref(f,name),by=await who();
 await f.runTransaction(f.db,async tx=>{const s=await tx.get(rf);if(s.exists())throw new Error('This already exists in the cloud, so nothing was overwritten. Reload the screen.');tx.set(rf,{...data,v:1,updatedAt:f.serverTimestamp(),updatedBy:by})});
 return read(name,true)};
export const importProducts=async()=>{const j=await loadJson('Data/products.json','Data/products.json');const list=j&&Array.isArray(j.products)?j.products:null;if(!list||!list.length)throw new Error('Could not read Data/products.json.');
 const cats=[...new Set(list.map(p=>p.category).filter(Boolean))];return create('products',{categories:cats,products:list})};
export const importCoupons=async()=>{const j=await loadJson('Data/coupons.json','Data/coupons.json');const list=j&&Array.isArray(j.coupons)?j.coupons:null;if(!list)throw new Error('Could not read Data/coupons.json.');return create('coupons',{coupons:list})};
export const RETRY_MSG='The catalogue was updated while you were editing (for example stock changed after an order). Your change was applied on top of the latest version. Please check it.';
export const imageHost=async()=>{const s=await read('settings');const h=s&&s.imageHost;return h&&h.cloudName&&h.uploadPreset?h:null};
