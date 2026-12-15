// UI kit for the admin: toasts, confirm / prompt dialogs, bottom sheets, loading buttons, theme.
// Replaces the browser's native alert/confirm/prompt. Back button and Escape close the top dialog.
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const layer=()=>document.getElementById('ui-layer')||document.body.appendChild(Object.assign(document.createElement('div'),{id:'ui-layer'}));
const nl=s=>esc(s).replace(/\n/g,'<br>');
export const toast=(msg,type='info',ms=3400)=>{let h=document.getElementById('ui-toasts');if(!h){h=document.createElement('div');h.id='ui-toasts';h.setAttribute('aria-live','polite');document.body.appendChild(h)}
 const t=document.createElement('div');t.className='toast '+type;t.setAttribute('role',type==='error'?'alert':'status');t.textContent=msg;h.appendChild(t);requestAnimationFrame(()=>t.classList.add('on'));
 setTimeout(()=>{t.classList.remove('on');setTimeout(()=>t.remove(),250)},type==='error'?Math.max(ms,5500):ms);return t};
const stack=[];let uid=0,skip=0;
const FOC='a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const closeRec=(r,val,fromPop)=>{if(r.done)return;r.done=true;stack.splice(stack.indexOf(r),1);r.ov.remove();if(!stack.length)document.body.classList.remove('ui-lock');
 try{r.prev&&r.prev.focus&&r.prev.focus()}catch{}
 if(!fromPop&&history.state&&history.state.zui===r.id){skip++;history.back()}
 if(r.onClose)r.onClose(val)};
const openRec=(html,{kind='sheet',label='Dialog',dismissible=true,onClose}={})=>{const id=++uid,ov=document.createElement('div');ov.className='ui-ov '+kind;
 ov.innerHTML=`<div class="ui-dlg" role="dialog" aria-modal="true" aria-label="${esc(label)}" tabindex="-1" data-ui-dialog>${html}</div>`;
 const r={id,ov,dlg:ov.firstElementChild,prev:document.activeElement,onClose,dismissible,done:false};layer().appendChild(ov);document.body.classList.add('ui-lock');
 try{history.pushState({zui:id},'')}catch{}stack.push(r);
 ov.addEventListener('mousedown',e=>{if(e.target===ov&&dismissible)closeRec(r,null)});
 const f=r.dlg.querySelector('[data-autofocus]')||r.dlg.querySelector(FOC);(f||r.dlg).focus({preventScroll:true});return r};
window.addEventListener('popstate',()=>{if(skip){skip--;return}const t=stack[stack.length-1];if(t)closeRec(t,null,true)});
document.addEventListener('keydown',e=>{const t=stack[stack.length-1];if(!t)return;
 if(e.key==='Escape'&&t.dismissible){e.preventDefault();closeRec(t,null)}
 else if(e.key==='Tab'){const f=[...t.dlg.querySelectorAll(FOC)].filter(x=>x.offsetParent!==null);if(!f.length){e.preventDefault();return}
  const a=f[0],z=f[f.length-1];if(e.shiftKey&&(document.activeElement===a||document.activeElement===t.dlg)){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}}});
export const closeAll=()=>{[...stack].reverse().forEach(r=>closeRec(r,null))};
// confirmBox({title,text,okText,cancelText,danger}) -> Promise<boolean>
export const confirmBox=({title='Are you sure?',text='',okText='OK',cancelText='Cancel',danger=false}={})=>new Promise(res=>{
 const r=openRec(`<h3 class="ui-t">${esc(title)}</h3>${text?`<p class="ui-p">${nl(text)}</p>`:''}<div class="ui-act"><button class="btn o" data-ui="cancel">${esc(cancelText)}</button><button class="btn ${danger?'d':''}" data-ui="ok" data-autofocus>${esc(okText)}</button></div>`,{kind:'modal',label:title,onClose:v=>res(v===true)});
 r.dlg.addEventListener('click',e=>{const b=e.target.closest('[data-ui]');if(b)closeRec(r,b.dataset.ui==='ok')})});
// promptBox({title,text,label,value,okText,multiline,placeholder}) -> Promise<string|null>
export const promptBox=({title='',text='',label='',value='',okText='Save',multiline=false,placeholder='',maxLength=200}={})=>new Promise(res=>{
 const f=multiline?`<textarea rows="3" data-autofocus data-ui-in maxlength="${maxLength}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`:`<input data-autofocus data-ui-in maxlength="${maxLength}" placeholder="${esc(placeholder)}" value="${esc(value)}">`;
 const r=openRec(`<h3 class="ui-t">${esc(title)}</h3>${text?`<p class="ui-p">${nl(text)}</p>`:''}<label class="ui-l">${esc(label)}${f}</label><div class="ui-act"><button class="btn o" data-ui="cancel">Cancel</button><button class="btn" data-ui="ok">${esc(okText)}</button></div>`,{kind:'modal',label:title,onClose:v=>res(v)});
 const inp=r.dlg.querySelector('[data-ui-in]'),go=()=>closeRec(r,inp.value.trim());
 r.dlg.addEventListener('click',e=>{const b=e.target.closest('[data-ui]');if(b)b.dataset.ui==='ok'?go():closeRec(r,null)});
 if(!multiline)inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go()}})});
// sheet(html,{title}) -> {el, close()}. html may contain [data-close] buttons.
export const sheet=(html,{title='Details',kind='sheet',onClose}={})=>{const r=openRec(`<div class="ui-grab"></div>${title?`<h3 class="ui-t">${esc(title)}</h3>`:''}${html}`,{kind,label:title,onClose});
 r.dlg.addEventListener('click',e=>{if(e.target.closest('[data-close]'))closeRec(r,null)});return{el:r.dlg,close:v=>closeRec(r,v)}};
export const modal=(html,o={})=>sheet(html,{...o,kind:'modal'});
// Disables a button while an async job runs, then restores it. Returns the job's result.
export const busy=async(btn,job,text='Working…')=>{const t=btn&&btn.textContent,w=btn&&btn.offsetWidth;if(btn){btn.disabled=true;btn.style.minWidth=w+'px';btn.classList.add('ld');btn.textContent=text}
 try{return await job()}finally{if(btn&&btn.isConnected){btn.disabled=false;btn.classList.remove('ld');btn.textContent=t;btn.style.minWidth=''}}};
export const skel=(n=4)=>Array.from({length:n},()=>'<div class="sk"><span class="sk-a"></span><span class="sk-b"><i></i><i></i></span></div>').join('');
export const av=name=>{const s=String(name||'?').trim(),p=s.split(/\s+/).filter(Boolean),ini=((p[0]||'?')[0]+(p.length>1?p[p.length-1][0]:'')).toUpperCase();let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))%360;return`<span class="av" style="--h:${h}" aria-hidden="true">${esc(ini)}</span>`};
export const setTheme=t=>{const v=t==='light'?'light':'dark';document.documentElement.dataset.theme=v;try{localStorage.setItem('zadm_theme',v)}catch{}const m=document.querySelector('meta[name=theme-color]');if(m)m.content=v==='light'?'#f6f3ee':'#121214';return v};
export const toggleTheme=()=>setTheme(document.documentElement.dataset.theme==='light'?'dark':'light');
