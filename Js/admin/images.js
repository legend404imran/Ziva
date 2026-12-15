// Product photos: pick -> compress in the browser (canvas) -> unsigned Cloudinary upload -> secure_url.
// No API secret is ever used. cloudName / uploadPreset come from catalog/settings.imageHost.
import{esc}from'./common.js';
import{toast,sheet}from'./ui.js';
export const MAXIMG=8,MAXSIDE=1200,TARGET=250*1024;
// Only https URLs, blob previews and plain relative paths (old catalogue: assets/products/x.jpg) may be shown.
export const safeSrc=u=>{u=String(u||'');return/^(https:\/\/|blob:)/.test(u)||(/^[\w.\-\/ ]+$/.test(u)&&!/^[a-z]+:/i.test(u))?u:''};
const decode=async f=>{try{return await createImageBitmap(f,{imageOrientation:'from-image'})}catch{return await new Promise((ok,no)=>{const i=new Image(),u=URL.createObjectURL(f);i.onload=()=>{URL.revokeObjectURL(u);ok(i)};i.onerror=()=>no(new Error('This file is not a readable image.'));i.src=u})}};
const sizeOf=i=>[i.width||i.naturalWidth,i.height||i.naturalHeight];
// Longest side <= 1200 px, JPEG, white background, <= ~250 KB (quality then size are reduced step by step).
export const compress=async(file,{max=MAXSIDE,target=TARGET}={})=>{const img=await decode(file),[W,H]=sizeOf(img);if(!W||!H)throw new Error('This file is not a readable image.');
 let sc=Math.min(1,max/Math.max(W,H)),q=.82,out=null;const c=document.createElement('canvas'),x=c.getContext('2d');
 for(let k=0;k<10;k++){c.width=Math.max(1,Math.round(W*sc));c.height=Math.max(1,Math.round(H*sc));x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
  out=await new Promise(r=>c.toBlob(r,'image/jpeg',q));if(!out)throw new Error('Could not compress this image.');if(out.size<=target)break;if(q>.56)q-=.1;else sc*=.85}
 if(img.close)img.close();return out};
export const upload=(blob,host,onProgress)=>new Promise((ok,no)=>{const x=new XMLHttpRequest(),fd=new FormData();fd.append('file',blob,'photo.jpg');fd.append('upload_preset',host.uploadPreset);fd.append('folder','zayumi/products');
 x.open('POST',`https://api.cloudinary.com/v1_1/${encodeURIComponent(host.cloudName)}/image/upload`);
 if(x.upload)x.upload.onprogress=e=>{if(e.lengthComputable)onProgress(e.loaded/e.total)};
 x.onload=()=>{let j=null;try{j=JSON.parse(x.responseText)}catch{}if(x.status<300&&j&&/^https:\/\//.test(j.secure_url||''))ok(j.secure_url);else no(new Error((j&&j.error&&j.error.message)||'Upload failed (HTTP '+x.status+').'))};
 x.onerror=()=>no(new Error('No internet connection. Check your network and tap Retry.'));x.send(fd)});
const pick=cam=>new Promise(res=>{const i=document.createElement('input');i.type='file';i.accept='image/*';i.multiple=!cam;if(cam)i.setAttribute('capture','environment');i.onchange=()=>res([...i.files]);i.click()});
// photoGrid(host,{list,max,getHost,onChange,noHost}) -> {urls(),busy()}
export const photoGrid=(host,{list=[],max=MAXIMG,getHost,onChange=()=>{},noHost=()=>{}})=>{const items=list.map(u=>({u,s:'done'}));
 const urls=()=>items.filter(i=>i.s==='done').map(i=>i.u),busy=()=>items.some(i=>i.s==='up');
 const src=i=>i.s==='done'?safeSrc(i.u):i.pv;
 const draw=()=>{host.innerHTML=`<div class="pg">${items.map((i,k)=>`<button type="button" class="ph ${i.s==='err'?'bad':''}" data-k="${k}" aria-label="Photo ${k+1}, tap for options">${src(i)?`<img src="${esc(src(i))}" alt="" loading="lazy" onerror="this.style.display='none'">`:''}${k===0&&i.s==='done'?'<span class="cv">Cover</span>':''}${i.s==='up'?`<span class="pr"><i style="width:${Math.round(i.p*100)}%"></i></span>`:''}${i.s==='err'?`<span class="tx">Failed. Tap to retry</span>`:''}</button>`).join('')}${items.length<max?'<button type="button" class="add" data-add="gal">+ Photos</button><button type="button" class="add" data-add="cam">Camera</button>':''}</div><p class="mu">${items.length} of ${max} photos. The first photo is the cover. Tap a photo for options.</p>`};
 const run=async i=>{const h=await getHost();if(!h){items.splice(items.indexOf(i),1);draw();noHost();return}
  i.s='up';i.p=0;i.m='';draw();try{const b=await compress(i.f);i.u=await upload(b,h,p=>{i.p=p;draw()});i.s='done';if(i.pv)URL.revokeObjectURL(i.pv);delete i.f;delete i.pv}catch(e){i.s='err';i.m=e.message;toast(e.message,'error')}draw();onChange()};
 const add=async cam=>{const room=max-items.length;if(room<=0)return;if(!(await getHost())){noHost();return}const fs=(await pick(cam)).slice(0,room);if(!fs.length)return;
  const n=fs.map(f=>({s:'up',p:0,f,pv:URL.createObjectURL(f)}));items.push(...n);draw();n.forEach(run)};
 const opts=k=>{const i=items[k],last=items.length-1,b=(a,l,c='')=>`<button class="btn ${c||'o'}" data-a="${a}">${l}</button>`;
  const s=sheet(`<div class="ui-stack">${i.s==='err'?b('retry','Retry upload')+`<p class="er">${esc(i.m||'')}</p>`:''}${k>0&&i.s==='done'?b('cover','Make cover'):''}${k>0?b('left','Move earlier'):''}${k<last?b('right','Move later'):''}${b('rm','Remove from product','od')}<p class="mu">Removing only unlinks the photo from this product. It stays in your image library.</p></div>`,{title:'Photo '+(k+1)});
  s.el.addEventListener('click',e=>{const a=e.target.closest('[data-a]');if(!a)return;const t=a.dataset.a;s.close();
   if(t==='rm'){if(i.pv)URL.revokeObjectURL(i.pv);items.splice(k,1)}else if(t==='cover'){items.splice(k,1);items.unshift(i)}else if(t==='left'){[items[k-1],items[k]]=[items[k],items[k-1]]}else if(t==='right'){[items[k+1],items[k]]=[items[k],items[k+1]]}else if(t==='retry'){run(i);return}
   draw();onChange()})};
 host.onclick=e=>{const a=e.target.closest('[data-add]'),p=e.target.closest('[data-k]');if(a)add(a.dataset.add==='cam');else if(p)opts(+p.dataset.k)};draw();return{urls,busy}};
