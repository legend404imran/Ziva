// Categories: add, rename (updates every product), reorder, delete (blocked while products use it; offers to move them).
import{$,esc}from'./common.js';
import*as CAT from'./catalog.js';
import{toast,confirmBox,promptBox,sheet,skel}from'./ui.js';
const norm=d=>{d.categories=[...new Set([...(d.categories||[]),...d.products.map(p=>p.category).filter(Boolean)])]};
const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
export const mount=async(root,ctx)=>{document.body.classList.remove('full');root.innerHTML=`<div class="zadm">${skel(4)}</div>`;let DOC;
 try{DOC=await CAT.read('products',true)}catch(e){ctx.fail(e);return}
 if(!DOC){root.innerHTML='<div class="zadm"><p><a href="#" data-go="more">← More</a></p><p class="empty">Set up the product catalogue first (open Products and tap “Import current catalogue”).</p></div>';return}
 const draft={...DOC,categories:[...(DOC.categories||[])],products:DOC.products};norm(draft);
 const run=async(fn,ok)=>{try{const r=await CAT.save('products',d=>{norm(d);fn(d)},{retry:true});toast(ok,'ok');if(r.retried)toast(CAT.RETRY_MSG,'info',7000)}catch(x){if(x.conflict)toast(x.message,'error');else toast(x.message||String(x),'error')}mount(root,ctx)};
 const cnt=c=>DOC.products.filter(p=>p.category===c).length,L=draft.categories;
 root.innerHTML=`<div class="zadm"><p><a href="#" data-go="more">← More</a></p><p class="act"><button class="btn" data-z="add">+ Add category</button></p><div class="lst">${L.length?L.map((c,i)=>`<div class="ir"><span><b>${esc(c)}</b><br><span class="mu">${cnt(c)} product(s)</span></span><span class="act" style="margin:0;flex-wrap:nowrap"><button class="btn o sm" data-z="up" data-i="${i}" ${i?'':'disabled'} aria-label="Move ${esc(c)} up">▲</button><button class="btn o sm" data-z="dn" data-i="${i}" ${i<L.length-1?'':'disabled'} aria-label="Move ${esc(c)} down">▼</button><button class="btn o sm" data-z="ren" data-i="${i}">Rename</button><button class="btn od sm" data-z="del" data-i="${i}">Delete</button></span></div>`).join(''):'<p class="empty">No categories yet.</p>'}</div><p class="mu">The order here is the order customers see.</p></div>`;
 root.onclick=async e=>{const t=e.target.closest('[data-z]');if(!t)return;e.preventDefault();const z=t.dataset.z,i=+t.dataset.i,c=L[i];
  if(z==='add'){const v=clean(await promptBox({title:'New category',label:'Category name',okText:'Add',maxLength:40}));if(!v)return;if(L.some(x=>x.toLowerCase()===v.toLowerCase())){toast('That category already exists.','error');return}run(d=>{d.categories.push(v)},'Category added.')}
  if(z==='up'||z==='dn')run(d=>{const a=d.categories.indexOf(c),b=a+(z==='up'?-1:1);if(b<0||b>=d.categories.length)return;[d.categories[a],d.categories[b]]=[d.categories[b],d.categories[a]]},'Order saved.');
  if(z==='ren'){const v=clean(await promptBox({title:'Rename category',text:'Every product in it is updated too.',label:'New name',value:c,okText:'Rename',maxLength:40}));if(!v||v===c)return;if(L.some(x=>x!==c&&x.toLowerCase()===v.toLowerCase())){toast('That name is already used.','error');return}
   run(d=>{d.categories=d.categories.map(x=>x===c?v:x);d.products.forEach(p=>{if(p.category===c){p.category=v;p.updatedAt=Date.now()}})},'Renamed.')}
  if(z==='del'){const n=cnt(c);if(!n){if(await confirmBox({title:'Delete category?',text:`“${c}” has no products.`,okText:'Delete',danger:true}))run(d=>{d.categories=d.categories.filter(x=>x!==c)},'Category deleted.');return}
   const others=L.filter(x=>x!==c);if(!others.length){toast(`${n} product(s) use “${c}”. Add another category first so they can be moved.`,'error');return}
   const s=sheet(`<p class="ui-p">${n} product(s) use “${esc(c)}”, so it cannot be deleted yet. Move them to another category first.</p><label class="ui-l">Move products to<select id="mv">${others.map(x=>`<option>${esc(x)}</option>`).join('')}</select></label><div class="ui-act"><button class="btn o" data-close>Cancel</button><button class="btn d" data-a="mv">Move and delete</button></div>`,{title:'Delete category',kind:'modal'});
   s.el.addEventListener('click',ev=>{if(!ev.target.closest('[data-a=mv]'))return;const to=s.el.querySelector('#mv').value;s.close();run(d=>{d.products.forEach(p=>{if(p.category===c){p.category=to;p.updatedAt=Date.now()}});d.categories=d.categories.filter(x=>x!==c)},`Moved ${n} product(s) and deleted “${c}”.`)})}}};
