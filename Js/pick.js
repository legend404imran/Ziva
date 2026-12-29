/* Zayumi picker: replaces the phone's plain <select> pop-up with a clean bottom sheet.
   Works on every <select> (also ones added later). The real <select> stays in the page,
   so all existing code that reads .value or listens for "change" keeps working. */
(function(){
if(window.__zpk)return;window.__zpk=1;
var css='.zpk{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:44px;padding:10px 12px;border:1px solid var(--ln,#d9d0bf);border-radius:12px;background:var(--card2,var(--iv,#fff));color:var(--tx,#222);font:inherit;text-align:left;cursor:pointer}'
+'.zpk span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.zpk svg{flex:none;opacity:.7;transition:transform .2s}.zpk:disabled{opacity:.55;cursor:not-allowed}.zpk:focus-visible{outline:2px solid var(--ac,var(--gd,#b8925a));outline-offset:1px}'
+'.zps{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center;animation:zpf .16s ease}'
+'.zps>div{width:100%;max-width:520px;max-height:72vh;display:flex;flex-direction:column;background:var(--card,var(--iv,#fff));color:var(--tx,#222);border-radius:22px 22px 0 0;box-shadow:0 -12px 40px rgba(0,0,0,.35);padding:8px 0 calc(10px + env(safe-area-inset-bottom));animation:zpu .22s cubic-bezier(.2,.8,.2,1);font-family:inherit}'
+'.zps i{display:block;width:42px;height:4px;border-radius:4px;background:var(--ln,#ccc);margin:4px auto 10px}.zps h4{margin:0;padding:0 20px 10px;font:600 13px/1.3 inherit;letter-spacing:.06em;text-transform:uppercase;color:var(--mu,#888);border-bottom:1px solid var(--ln,#e5e5e5)}'
+'.zps ul{list-style:none;margin:0;padding:6px 10px;overflow:auto;-webkit-overflow-scrolling:touch}.zps li{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:52px;padding:10px 12px;border-radius:12px;font-size:16px;cursor:pointer;line-height:1.35}'
+'.zps li:active,.zps li:hover{background:var(--card2,rgba(128,128,128,.12))}.zps li.on{background:rgba(184,146,90,.16);font-weight:600;color:var(--ac,var(--gd,#b8925a))}.zps li svg{flex:none}.zps li[aria-disabled=true]{opacity:.45;pointer-events:none}'
+'@keyframes zpf{from{opacity:0}}@keyframes zpu{from{transform:translateY(40px);opacity:.4}}@media(prefers-reduced-motion:reduce){.zps,.zps>div{animation:none}}';
var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
var CH='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
var OK='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function txt(sel){var o=sel.options[sel.selectedIndex];return o?o.textContent.trim():''}
function title(sel){var l=sel.closest('label'),t='';if(l){var c=l.cloneNode(true);c.querySelectorAll('select,.zpk').forEach(function(n){n.remove()});t=c.textContent.trim()}
 return t||sel.getAttribute('aria-label')||sel.getAttribute('title')||'Choose'}
function paint(sel){var b=sel.__zb;if(!b)return;b.firstChild.textContent=txt(sel)||'Select';b.disabled=sel.disabled}
function close(){var s=document.querySelector('.zps');if(s){s.remove();document.removeEventListener('keydown',kd,true)}}
function kd(e){if(e.key==='Escape'){e.stopPropagation();close()}}
function open(sel){close();var wrap=document.createElement('div');wrap.className='zps';
 var items=[].map.call(sel.options,function(o,i){return'<li role="option" data-i="'+i+'"'+(o.disabled?' aria-disabled="true"':'')+' class="'+(i===sel.selectedIndex?'on':'')+'" aria-selected="'+(i===sel.selectedIndex)+'"><span>'+esc(o.textContent.trim())+'</span>'+(i===sel.selectedIndex?OK:'')+'</li>'}).join('');
 wrap.innerHTML='<div role="listbox"><i></i><h4>'+esc(title(sel))+'</h4><ul>'+items+'</ul></div>';
 wrap.addEventListener('click',function(e){if(e.target===wrap){close();return}var li=e.target.closest('li');if(!li)return;var i=+li.dataset.i;
  if(i!==sel.selectedIndex){sel.selectedIndex=i;sel.dispatchEvent(new Event('input',{bubbles:true}));sel.dispatchEvent(new Event('change',{bubbles:true}))}paint(sel);close();if(sel.__zb)sel.__zb.focus()});
 document.body.appendChild(wrap);document.addEventListener('keydown',kd,true);
 var on=wrap.querySelector('li.on');if(on)on.scrollIntoView({block:'center'})}
function enhance(sel){if(sel.__zb||sel.multiple||sel.size>1||sel.dataset.native!==undefined)return;
 var b=document.createElement('button');b.type='button';b.className='zpk';b.innerHTML='<span></span>'+CH;
 b.setAttribute('aria-haspopup','listbox');if(sel.id)b.setAttribute('aria-label',title(sel));
 sel.__zb=b;sel.style.display='none';sel.parentNode.insertBefore(b,sel.nextSibling);paint(sel);
 b.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();open(sel)});
 sel.addEventListener('change',function(){paint(sel)});
 new MutationObserver(function(){paint(sel)}).observe(sel,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']})}
var q=0;function scan(){q=0;document.querySelectorAll('select').forEach(enhance)}
function sched(){if(!q)q=requestAnimationFrame(scan)}
new MutationObserver(sched).observe(document.documentElement,{childList:true,subtree:true});
scan();
})();
