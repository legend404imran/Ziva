// Products: list with quick stock / availability, full add-edit form, duplicate, delete (or hide).
import{$,esc,N,R}from'./common.js';
import*as CAT from'./catalog.js';
import{toast,confirmBox,promptBox,sheet,busy,skel}from'./ui.js';
import{photoGrid,safeSrc,MAXIMG}from'./images.js';
const FLOORS='offerRules/floors';
// Minimum offer prices live ONLY in the private doc offerRules/floors. They are never written into catalog/products.
const ensureFloors=async()=>{if(!(await CAT.read(FLOORS,true)))await CAT.create(FLOORS,{floors:{}})};
const setFloor=async(id,v)=>{await ensureFloors();return(await CAT.save(FLOORS,d=>{d.floors=d.floors||{};d.floors[id]=v},{retry:true})).doc};
const removeFloor=async id=>{const d0=await CAT.read(FLOORS,true);if(!d0||!d0.floors||d0.floors[id]===undefined)return;await CAT.save(FLOORS,d=>{if(d.floors)delete d.floors[id]},{retry:true})};
const S={q:'',cat:'',flt:'all',sort:'new'},PEND={};let T=null,SAVING=false,DOC=null;
const FLAGS=[['available','Available to customers'],['newArrival','New arrival'],['bestSeller','Best seller'],['trending','Trending'],['sale','On sale']];
const stockB=n=>n<=0?'<i class="bg x">Out of stock</i>':n<=5?`<i class="bg w">Low · ${n}</i>`:`<i class="bg g">In stock · ${n}</i>`;
const th=p=>{const u=safeSrc((p.images||[])[0]);return u?`<img class="th" src="${esc(u)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`:'<span class="th"></span>'};
const eff=p=>{const x=PEND[p.id]||{};return{...p,stock:Math.max(0,N(p.stock)+N0(x.dStock)),...('available' in x?{available:x.available}:{})}};
const N0=v=>+v||0;
const sizeNote=sz=>sz>CAT.SOFT?`<p class="er">The catalogue is ${Math.round(sz/1024)} KB of the 1024 KB limit. Remove old products or photos soon.</p>`:'';
const letter=c=>((String(c||'X').match(/[A-Za-z]/)||['X'])[0]).toUpperCase();
const suggestId=(cat,list)=>{const L=letter(cat),re=new RegExp('^ZJ-'+L+'(\\d+)','i');return 'ZJ-'+L+(Math.max(0,...list.map(p=>(String(p.id).match(re)||[0,0])[1]|0))+1)};
export const mount=async(root,ctx,arg)=>{document.body.classList.remove('full');root.innerHTML=`<div class="zadm">${skel(6)}</div>`;
 try{DOC=await CAT.read('products',true)}catch(e){ctx.fail(e);return}
 if(!DOC)return first(root,ctx);if(arg&&arg.add)return form(root,ctx,null);list(root,ctx)};
const first=(root,ctx)=>{root.innerHTML=`<div class="zadm"><div class="card"><h3>Set up your product catalogue</h3><p>Your products currently live in a file on GitHub. Import them once into the cloud so you can add, edit and delete products and photos from this panel.</p><p class="mu">This reads Data/products.json and creates the cloud copy. It never overwrites an existing cloud catalogue.</p><p class="act"><button class="btn" id="imp1">Import current catalogue</button></p></div></div>`;
 $('#imp1').onclick=async e=>{try{await busy(e.target,async()=>{DOC=await CAT.importProducts()},'Importing…');toast(`Imported ${DOC.products.length} products.`,'ok');list(root,ctx)}catch(x){toast(x.message,'error')}}};
const flush=async root=>{if(SAVING||!Object.keys(PEND).length)return;SAVING=true;const snap={...PEND};for(const k in snap)delete PEND[k];const pill=$('#sv');if(pill)pill.textContent='Saving…';
 try{const r=await CAT.save('products',d=>{for(const id in snap){const p=d.products.find(x=>x.id===id),x=snap[id];if(p){if(x.dStock)p.stock=Math.max(0,N(p.stock)+x.dStock);if('available' in x)p.available=x.available;p.updatedAt=Date.now()}}},{retry:true});DOC=r.doc;if(r.retried)toast(CAT.RETRY_MSG,'info',7000);if($('#sv'))$('#sv').textContent='All changes saved'}
 catch(e){Object.assign(PEND,{});toast(e.message,'error');DOC=await CAT.read('products',true).catch(()=>DOC);if($('#sv'))$('#sv').textContent='Not saved'}
 SAVING=false;if(Object.keys(PEND).length)flush(root);if($('#pl'))rows()};
const rows=()=>{const q=S.q.trim().toLowerCase();let L=DOC.products.map((p,i)=>({...eff(p),_i:i})).filter(p=>(!S.cat||p.category===S.cat)&&(!q||[p.name,p.id,p.sku].some(x=>String(x||'').toLowerCase().includes(q)))
  &&(S.flt==='all'||(S.flt==='out'&&N(p.stock)<=0)||(S.flt==='low'&&N(p.stock)>0&&N(p.stock)<=5)||(S.flt==='hidden'&&p.available===false)));
 const so={new:(a,b)=>(b.createdAt||0)-(a.createdAt||0)||b._i-a._i,name:(a,b)=>String(a.name).localeCompare(b.name),pl:(a,b)=>N(a.price)-N(b.price),ph:(a,b)=>N(b.price)-N(a.price),sl:(a,b)=>N(a.stock)-N(b.stock)};L.sort(so[S.sort]);
 $('#pl').innerHTML=L.length?`<div class="lst">${L.map(p=>`<div class="pcard" data-id="${esc(p.id)}"><a href="#" data-z="edit" data-id="${esc(p.id)}" aria-label="Edit ${esc(p.name)}">${th(p)}</a><div class="bd"><a href="#" data-z="edit" data-id="${esc(p.id)}" style="color:inherit;text-decoration:none"><b>${esc(p.name)}</b></a><span class="mu">${esc(p.id)} · ${esc(p.category)}</span><br><b style="display:inline">${R(p.price)}</b>${N(p.mrp)>N(p.price)?`<s>${R(p.mrp)}</s>`:''} ${stockB(N(p.stock))}${p.available===false?' <i class="bg">Hidden</i>':''}
  <div class="qs"><button data-z="dec" data-id="${esc(p.id)}" aria-label="Decrease stock">−</button><span>${N(p.stock)}</span><button data-z="inc" data-id="${esc(p.id)}" aria-label="Increase stock">+</button></div></div>
  <label class="sw" title="Available to customers"><input type="checkbox" data-z="avail" data-id="${esc(p.id)}" ${p.available!==false?'checked':''} aria-label="Available"><i></i></label></div>`).join('')}</div>`:'<p class="empty">No products match. Clear the search or filters.</p>';
 $('#pc').textContent=`${L.length} of ${DOC.products.length} products`};
const list=(root,ctx)=>{document.body.classList.remove('full');const cats=[...new Set([...(DOC.categories||[]),...DOC.products.map(p=>p.category)])];
 root.innerHTML=`<div class="zadm"><div class="zf"><input id="pq" type="search" placeholder="Search name, ID or SKU" value="${esc(S.q)}" aria-label="Search products"><select id="pcat" aria-label="Category"><option value="">All categories</option>${cats.map(c=>`<option${S.cat===c?' selected':''}>${esc(c)}</option>`).join('')}</select>
  <select id="pso" aria-label="Sort">${[['new','Newest first'],['name','Name A–Z'],['pl','Price: low to high'],['ph','Price: high to low'],['sl','Stock: low to high']].map(([k,l])=>`<option value="${k}"${S.sort===k?' selected':''}>${l}</option>`).join('')}</select></div>
  <div class="chips">${[['all','All'],['out','Out of stock'],['low','Low stock'],['hidden','Hidden']].map(([k,l])=>`<button data-z="flt" data-k="${k}" class="${S.flt===k?'on':''}">${l}</button>`).join('')}</div>
  <p class="mu"><span id="pc"></span> · <span id="sv">Changes save automatically</span></p>${sizeNote(CAT.sizeOf({categories:DOC.categories,products:DOC.products}))}<div id="pl"></div><button class="fab" data-z="add" aria-label="Add product">+</button></div>`;
 $('#pq').oninput=e=>{S.q=e.target.value;rows()};$('#pcat').onchange=e=>{S.cat=e.target.value;rows()};$('#pso').onchange=e=>{S.sort=e.target.value;rows()};rows();
 const bump=(id,d)=>{const p=DOC.products.find(x=>x.id===id);if(!p)return;const c=eff(p);if(N(c.stock)+d<0)return;PEND[id]={...(PEND[id]||{}),dStock:N0((PEND[id]||{}).dStock)+d};rows();clearTimeout(T);T=setTimeout(()=>flush(root),700);$('#sv').textContent='Saving soon…'};
 root.onclick=e=>{const t=e.target.closest('[data-z]');if(!t)return;const z=t.dataset.z;
  if(z==='flt'){e.preventDefault();S.flt=t.dataset.k;list(root,ctx)}else if(z==='add'){form(root,ctx,null)}
  else if(z==='edit'){e.preventDefault();form(root,ctx,DOC.products.find(p=>p.id===t.dataset.id))}
  else if(z==='inc'||z==='dec')bump(t.dataset.id,z==='inc'?1:-1)};
 root.onchange=e=>{const t=e.target.closest('[data-z=avail]');if(!t)return;PEND[t.dataset.id]={...(PEND[t.dataset.id]||{}),available:t.checked};rows();clearTimeout(T);T=setTimeout(()=>flush(root),400);$('#sv').textContent='Saving soon…'}};
const fld=(l,n,v,x='')=>`<label class="fl">${l}<input name="${n}" value="${esc(v)}" ${x}></label>`;
const form=async(root,ctx,p0,seed)=>{root.innerHTML=`<div class="zadm">${skel(4)}</div>`;let FL=null,floorErr=false;try{FL=await CAT.read(FLOORS,true)}catch{floorErr=true}
 const isNew=!p0||!!seed,src=seed||p0||{},cats=[...new Set([...(DOC.categories||[]),...DOC.products.map(p=>p.category)])];
 const F={...src,images:[...(src.images||[])],variants:(src.variants||[]).map(v=>({name:v.name||'',hex:v.hex||'#c9a45c',images:[...(v.images||[])]}))};if(!F.id&&cats[0])F.category=F.category||cats[0];F.minOffer=(!seed&&p0&&FL&&FL.floors&&FL.floors[p0.id]!==undefined)?String(FL.floors[p0.id]):'';
 if(isNew&&!F.id)F.id=suggestId(F.category||cats[0],DOC.products);let G=null,GV=[];
 document.body.classList.add('full');
 const noHost=()=>{toast('Photo hosting is not set up yet. Open More › Settings and add your Cloudinary details.','error');};
 const draw=()=>{root.innerHTML=`<div class="zadm"><p><a href="#" data-z="back">← Products</a></p><h2 class="ui-t">${isNew?'Add product':'Edit product'}</h2><p class="er" id="ferr" role="alert"></p>
 <div class="card fm"><h3>Basics</h3>${fld('Product name *','name',F.name||'')}<label class="fl">Category *<select name="category">${cats.map(c=>`<option${F.category===c?' selected':''}>${esc(c)}</option>`).join('')}<option value="__new">+ New category…</option></select></label>
 ${fld('Product ID '+(isNew?'(cannot be changed later)':'(locked, orders use it)'),'id',F.id||'',isNew?'autocapitalize="characters" maxlength="40"':'readonly')}${fld('SKU','sku',F.sku||'')}<label class="fl">Description<textarea name="description" rows="4">${esc(F.description||'')}</textarea></label></div>
 <div class="card fm"><h3>Price and stock</h3><div class="g2">${fld('MRP (₹) *','mrp',F.mrp??'','inputmode="numeric"')}${fld('Selling price (₹) *','price',F.price??'','inputmode="numeric"')}</div><p class="mu" id="disc"></p>${fld('Stock (pieces) *','stock',F.stock??0,'inputmode="numeric"')}
 ${fld('Minimum offer price (₹, optional)','minOffer',F.minOffer||'','inputmode="numeric"'+(floorErr?' disabled':''))}<p class="mu" id="mohint">${floorErr?'Offer prices could not be loaded, so this field is switched off. Other changes still save.':'Leave blank = customers cannot make offers on this product. Offers at or above this price are accepted automatically. Customers never see this number.'}</p></div>
 <div class="card"><h3>Photos</h3><div id="ph0"></div></div>
 <div class="card fm"><h3>Details</h3>${fld('Material','material',F.material||'')}${fld('Colour','colour',F.colour||'')}<label class="fl">Care instructions<textarea name="care" rows="3">${esc(F.care||'')}</textarea></label>${fld('Badge text (e.g. Best Seller)','badge',F.badge||'')}</div>
 <div class="card"><h3>Show as</h3>${FLAGS.map(([k,l])=>`<div class="trow"><span>${l}</span><label class="sw"><input type="checkbox" name="${k}" ${(k==='available'?F[k]!==false:!!F[k])?'checked':''} aria-label="${l}"><i></i></label></div>`).join('')}<div class="trow"><span>Cash on Delivery allowed<br><small class="mu">Prepaid is always allowed. Switch off to make this product prepaid only.</small></span><label class="sw"><input type="checkbox" name="cod" ${F.cod!==false?'checked':''} aria-label="Cash on Delivery allowed"><i></i></label></div></div>
 <div class="card"><h3>Variants (colours)</h3><div id="vs">${F.variants.map((v,i)=>`<div class="vr" data-vi="${i}"><label class="fl">Variant name<input data-vn value="${esc(v.name)}"></label><label class="fl">Colour<input type="color" data-vh value="${esc(/^#[0-9a-f]{6}$/i.test(v.hex)?v.hex:'#c9a45c')}"></label><div data-vp></div><p class="act"><button class="btn od sm" data-z="rmv" data-i="${i}">Remove variant</button></p></div>`).join('')||'<p class="mu">No variants. Add one if the same product comes in other colours.</p>'}</div><p class="act"><button class="btn o" data-z="addv">+ Add variant</button></p></div>
 ${isNew?'':`<div class="card"><h3>More actions</h3><p class="act"><button class="btn o" data-z="dup">Duplicate</button><button class="btn od" data-z="del">Delete</button></p></div>`}</div>
 <div class="sbar"><button class="btn o" data-z="back">Cancel</button><button class="btn" data-z="save" id="sv1">Save product</button></div>`;
  const opts={getHost:CAT.imageHost,onChange:()=>{},noHost};G=photoGrid($('#ph0'),{...opts,list:F.images,max:MAXIMG});
  GV=F.variants.map((v,i)=>photoGrid(root.querySelector(`[data-vi="${i}"] [data-vp]`),{...opts,list:v.images,max:MAXIMG}));upd()};
 const upd=()=>{const m=N($('[name=mrp]').value),p=N($('[name=price]').value),mo=$('[name=minOffer]').value.trim();$('#disc').textContent=m>p&&p>0?`Discount: ${Math.round((m-p)/m*100)}% off (save ${R(m-p)})`:'';
  const base=floorErr?'Offer prices could not be loaded, so this field is switched off. Other changes still save.':'Leave blank = customers cannot make offers on this product. Offers at or above this price are accepted automatically. Customers never see this number.';
  $('#mohint').textContent=!floorErr&&/^\d+$/.test(mo)&&+mo>0&&p>0&&+mo<p?`Offers of ${R(+mo)} or more are accepted automatically.${+mo*2<p?` Offers between this price and the selling price are also accepted automatically.`:''} Customers never see this number.`:base};
 const raw=()=>{const g=n=>root.querySelector(`[name="${n}"]`),o={};['name','id','sku','description','material','colour','care','badge'].forEach(n=>{o[n]=g(n).value.trim()});o.category=g('category').value;
  o.mrp=g('mrp').value.trim();o.price=g('price').value.trim();o.stock=g('stock').value.trim();o.minOffer=g('minOffer').value.trim();FLAGS.forEach(([k])=>{o[k]=g(k).checked});o.cod=g('cod').checked;
  o.images=G.urls();o.variants=[...root.querySelectorAll('[data-vi]')].map((el,i)=>({name:el.querySelector('[data-vn]').value.trim(),hex:el.querySelector('[data-vh]').value,images:GV[i].urls()}));return o};
 const validate=o=>{const E=[],int=s=>/^\d+$/.test(String(s));
  if(!o.name)E.push('Product name is required.');if(!o.category||o.category==='__new')E.push('Choose a category.');
  if(isNew){if(!/^[A-Za-z0-9-]{1,40}$/.test(o.id))E.push('Product ID may only use letters, numbers and “-”.');else if(DOC.products.some(p=>p.id.toLowerCase()===o.id.toLowerCase()))E.push(`Product ID ${o.id} is already used.`)}
  if(!int(o.mrp))E.push('MRP must be a whole number (0 or more).');if(!int(o.price)||+o.price<=0)E.push('Selling price must be a whole number above 0.');if(!int(o.stock))E.push('Stock must be a whole number (0 or more).');
  if(o.minOffer!==''){if(!/^\d+$/.test(o.minOffer)||+o.minOffer<=0)E.push('Minimum offer price must be a whole number above 0 (or leave it blank).');else if(int(o.price)&&+o.minOffer>=+o.price)E.push(`Minimum offer price must be less than the selling price (₹${o.price}).`)}
  o.variants.forEach((v,i)=>{if(!v.name)E.push(`Variant ${i+1} needs a name.`)});return E};
 const sync=()=>{Object.assign(F,raw())};
 root.onclick=async e=>{const t=e.target.closest('[data-z]');if(!t)return;const z=t.dataset.z;if(t.tagName==='A')e.preventDefault();
  if(z==='back'){document.body.classList.remove('full');return list(root,ctx)}
  if(z==='addv'){sync();F.variants.push({name:'',hex:'#c9a45c',images:[]});return draw()}
  if(z==='rmv'){sync();F.variants.splice(+t.dataset.i,1);return draw()}
  if(z==='dup'){const c={...p0,id:'',name:p0.name+' (copy)',sku:'',images:[...(p0.images||[])],variants:(p0.variants||[]).map(v=>({...v,images:[...(v.images||[])]}))};c.id=suggestId(c.category,DOC.products);c.bargain=false;delete c.createdAt;delete c.updatedAt;toast('Duplicated. The minimum offer price is NOT copied. Set it if you want bargaining on.','ok');return form(root,ctx,null,c)}
  if(z==='del')return del(root,ctx,p0);
  if(z==='save'){sync();const o=raw(),E=validate(o);$('#ferr').textContent=E.join(' ');if(E.length){toast(E.length+' thing(s) to fix.','error');window.scrollTo(0,0);return}
   if(G.busy()||GV.some(g=>g.busy())){toast('Wait for the photos to finish uploading.','error');return}
   if(N(o.mrp)<N(o.price)&&!await confirmBox({title:'Price is higher than MRP',text:`Selling price ${R(o.price)} is above MRP ${R(o.mrp)}. Save anyway?`,okText:'Save anyway'}))return;
   const prod={...(p0||{}),id:o.id,name:o.name,category:o.category,description:o.description,mrp:+o.mrp,price:+o.price,images:o.images,variants:o.variants,material:o.material,colour:o.colour,care:o.care,sku:o.sku,stock:+o.stock,available:o.available,badge:o.badge,newArrival:o.newArrival,bestSeller:o.bestSeller,trending:o.trending,sale:o.sale,cod:o.cod};
   const want=o.minOffer!=='',had=!floorErr&&!!p0&&!seed&&!!FL&&!!FL.floors&&FL.floors[o.id]!==undefined,oldV=had?N(FL.floors[o.id]):null,newV=want?+o.minOffer:null,fchg=!floorErr&&(want!==had||(want&&newV!==oldV));
   prod.bargain=floorErr?(p0&&!seed?p0.bargain===true:false):want;
   const chg={};if(!isNew)for(const k of Object.keys(prod)){if(JSON.stringify(prod[k])!==JSON.stringify((p0||{})[k]))chg[k]=prod[k]}
   if(floorErr)delete chg.bargain;   // offer prices unreadable: leave the bargain flag exactly as it is
   try{const r=await busy(t,async()=>{if(fchg&&want)FL=await setFloor(o.id,newV);   // enabling/changing: private floor FIRST, public flag second
    let r2;try{r2=await CAT.save('products',d=>{const now=Date.now();if(isNew){if(d.products.some(x=>x.id.toLowerCase()===prod.id.toLowerCase()))throw new Error(`Product ID ${prod.id} is already used.`);prod.createdAt=now;prod.updatedAt=now;d.products.push(prod)}
      else{const i=d.products.findIndex(x=>x.id===prod.id);if(i<0)throw new Error('This product no longer exists in the catalogue.');d.products[i]={...d.products[i],...chg,updatedAt:now}}if(!d.categories.includes(prod.category))d.categories.push(prod.category)},{retry:true})}catch(x){if(fchg&&want&&!had)await removeFloor(o.id).catch(()=>{});throw x}
    if(fchg&&!want)await removeFloor(o.id).catch(()=>toast('Bargaining is OFF for this product, but its old minimum price could not be removed. Remove it later.','error'));   // disabling: public flag FIRST, floor removed after
    return r2},'Saving…');
    DOC=r.doc;toast(isNew?'Product added.':'Product saved.','ok');if(r.retried)toast(CAT.RETRY_MSG,'info',7000);if(r.size>CAT.SOFT)toast(`Catalogue is ${Math.round(r.size/1024)} KB of 1024 KB. Remove old items soon.`,'error');document.body.classList.remove('full');list(root,ctx)}
   catch(x){if(x.conflict){if(await confirmBox({title:'Catalogue changed',text:x.message,okText:'Reload',cancelText:'Stay here'})){DOC=await CAT.read('products',true);document.body.classList.remove('full');list(root,ctx)}}else toast(x.message||String(x),'error')}}};
 root.onchange=async e=>{const t=e.target;if(t.name==='category'&&t.value==='__new'){const v=await promptBox({title:'New category',label:'Category name',okText:'Add',maxLength:40});sync();
   if(v&&!cats.some(c=>c.toLowerCase()===v.toLowerCase())){cats.push(v);F.category=v;if(isNew&&!seed)F.id=suggestId(v,DOC.products)}else if(v)F.category=cats.find(c=>c.toLowerCase()===v.toLowerCase());draw()}
  else if(t.name==='category'&&isNew&&!seed){const id=root.querySelector('[name=id]');if(/^ZJ-[A-Z]\d+$/i.test(id.value))id.value=suggestId(t.value,DOC.products)}};
 root.oninput=e=>{if(['mrp','price','minOffer'].includes(e.target.name))upd()};draw();window.scrollTo(0,0)};
const del=async(root,ctx,p)=>{const s=sheet(`<p class="ui-p">“${esc(p.name)}” will be removed from the shop. Old orders are not affected, they keep their own copy of the item.</p><div class="ui-stack"><button class="btn o" data-a="hide">Hide instead (keeps it, customers cannot see it)</button><button class="btn d" data-a="del">Delete permanently</button><button class="btn o" data-close>Cancel</button></div>`,{title:'Delete product?',kind:'modal'});
 s.el.addEventListener('click',async e=>{const a=e.target.closest('[data-a]');if(!a)return;const act=a.dataset.a;
  try{await busy(a,()=>CAT.save('products',d=>{const i=d.products.findIndex(x=>x.id===p.id);if(i<0)throw new Error('This product no longer exists.');if(act==='del')d.products.splice(i,1);else{d.products[i].available=false;d.products[i].updatedAt=Date.now()}},{retry:true}),'Working…');
   DOC=await CAT.read('products');if(act==='del')removeFloor(p.id).catch(()=>toast('Product deleted, but its minimum offer price could not be removed. Remove it later.','error'));s.close();toast(act==='del'?'Product deleted.':'Product hidden.','ok');document.body.classList.remove('full');list(root,ctx)}
  catch(x){toast(x.message,'error')}})};
