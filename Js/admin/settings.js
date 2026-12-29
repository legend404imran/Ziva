// Store settings (doc catalog/settings). Delivery and COD numbers change REAL customer prices.
// upiId, upiQr, payApi and invoicePrefix are deliberately not editable here.
import{$,esc,N,config}from'./common.js';
import*as CAT from'./catalog.js';
import{toast,confirmBox,busy,skel}from'./ui.js';
import*as AL from'./alerts.js';
const NUMS=[['deliveryCharge','Delivery charge (₹)'],['codCharge','COD booking charge (₹)'],['freePre','Free delivery from (₹), prepaid'],['freeCod','Free delivery from (₹), COD']];
const val=(s,k)=>k==='freePre'?(s.freeDelivery||{}).prepaid:k==='freeCod'?(s.freeDelivery||{}).cod:s[k];
export const mount=async(root,ctx)=>{document.body.classList.remove('full');root.innerHTML=`<div class="zadm">${skel(5)}</div>`;let doc,cfg;
 try{[doc,cfg]=await Promise.all([CAT.read('settings',true),config()])}catch(e){ctx.fail(e);return}
 const first=!doc,s=doc||{deliveryCharge:cfg.deliveryCharge,codCharge:cfg.codCharge,freeDelivery:cfg.freeDelivery||{},deliveryEstimate:cfg.deliveryEstimate||'',announcement:cfg.announcement||'',whatsapp:cfg.whatsapp||'',email:cfg.email||'',instagram:cfg.instagram||'',youtube:cfg.youtube||'',imageHost:{}};
 const ih=s.imageHost||{},f=(l,n,v,x='')=>`<label class="fl">${l}<input name="${n}" value="${esc(v??'')}" ${x}></label>`;
 root.innerHTML=`<div class="zadm"><p><a href="#" data-go="more">← More</a></p>
 <div class="card zw"><h3>Careful</h3><p>Delivery and COD numbers change what real customers pay, as soon as the shop uses this document. Check every number before saving.</p>${first?'<p class="mu">Not saved in the cloud yet. The boxes are filled from Data/config.json where possible. Fill in any empty ones.</p>':''}</div>
 <div id="alertbox"></div>
 <form id="sf" class="fm" novalidate><div class="card"><h3>Delivery and COD</h3>${NUMS.map(([k,l])=>f(l,k,val(s,k),'inputmode="numeric"')).join('')}${f('Delivery estimate','deliveryEstimate',s.deliveryEstimate,'maxlength="60"')}${f('Announcement bar (optional)','announcement',s.announcement,'maxlength="200"')}</div>
 <div class="card"><h3>Payment options</h3><p class="mu">Choose which payment methods customers can use at checkout. Changing this works at once, in the shop and on the payment server.</p><label class="fl">Customers can pay by<select name="payMode">${[['both','Both: Prepaid and Cash on Delivery'],['prepaid','Only Prepaid (UPI)'],['cod','Only Cash on Delivery (with booking charge)']].map(([v,l])=>`<option value="${v}"${(s.payMode||'both')===v?' selected':''}>${l}</option>`).join('')}</select></label></div>
 <div class="card"><h3>Contact and social</h3>${f('WhatsApp (digits only, with country code)','whatsapp',s.whatsapp,'inputmode="numeric"')}${f('Email','email',s.email,'inputmode="email"')}${f('Instagram link','instagram',s.instagram,'inputmode="url"')}${f('YouTube link','youtube',s.youtube,'inputmode="url"')}</div>
 <div class="card"><h3>Photo hosting (Cloudinary)</h3><p class="mu">Create a free Cloudinary account, then an “unsigned” upload preset. Paste only these two public values. Never paste your API secret here.</p>${f('Cloud name','cloudName',ih.cloudName)}${f('Upload preset','uploadPreset',ih.uploadPreset)}</div>
 <p class="er" id="serr" role="alert"></p></form><div class="sbar"><button class="btn" data-z="save">Save settings</button></div></div>`;
 AL.render($('#alertbox')).catch(()=>{});document.body.classList.add('full');const g=n=>root.querySelector(`[name="${n}"]`),t=n=>g(n).value.trim();
 root.onclick=async e=>{const b=e.target.closest('[data-z=save]');if(!b)return;const E=[],int=n=>{const v=t(n);if(!/^\d+$/.test(v)){E.push(`${NUMS.find(x=>x[0]===n)[1]} must be a whole number (0 or more).`);return 0}return +v};
  const d={deliveryCharge:int('deliveryCharge'),codCharge:int('codCharge'),freeDelivery:{prepaid:int('freePre'),cod:int('freeCod')},payMode:t('payMode')||'both',deliveryEstimate:t('deliveryEstimate'),announcement:t('announcement'),whatsapp:t('whatsapp'),email:t('email'),instagram:t('instagram'),youtube:t('youtube'),imageHost:{cloudName:t('cloudName'),uploadPreset:t('uploadPreset')}};
  if(d.whatsapp&&!/^\d{10,15}$/.test(d.whatsapp))E.push('WhatsApp must be 10–15 digits, no spaces or +.');if(d.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email))E.push('Email does not look right.');
  for(const k of['instagram','youtube'])if(d[k]&&!/^https:\/\/\S+$/.test(d[k]))E.push(`${k==='instagram'?'Instagram':'YouTube'} link must start with https://`);
  const h=d.imageHost;if(!!h.cloudName!==!!h.uploadPreset)E.push('Fill both Cloudinary fields, or leave both empty.');if(h.cloudName&&!/^[A-Za-z0-9_-]{2,60}$/.test(h.cloudName))E.push('Cloud name may only use letters, numbers, - and _.');if(h.uploadPreset&&!/^[A-Za-z0-9_-]{1,80}$/.test(h.uploadPreset))E.push('Upload preset may only use letters, numbers, - and _.');
  $('#serr').textContent=E.join(' ');if(E.length){toast(E.length+' thing(s) to fix.','error');return}
  const price=k=>JSON.stringify([d.deliveryCharge,d.codCharge,d.freeDelivery,d.payMode]),changed=first||price()!==JSON.stringify([N(s.deliveryCharge),N(s.codCharge),{prepaid:N((s.freeDelivery||{}).prepaid),cod:N((s.freeDelivery||{}).cod)},s.payMode||'both']);
  if(changed&&!await confirmBox({title:'Change real prices?',text:`Delivery ₹${d.deliveryCharge}, COD charge ₹${d.codCharge}, free delivery from ₹${d.freeDelivery.prepaid} (prepaid) / ₹${d.freeDelivery.cod} (COD).\nCustomers will pay these amounts.`,okText:'Save settings',danger:true}))return;
  if(!h.cloudName)delete d.imageHost;
  try{await busy(b,async()=>{if(first)await CAT.create('settings',d);else await CAT.save('settings',x=>{Object.assign(x,d);if(!h.cloudName)x.imageHost={cloudName:'',uploadPreset:''}})},'Saving…');toast('Settings saved.','ok');mount(root,ctx)}
  catch(x){toast(x.message||String(x),'error')}}};
