// Offer alerts on this phone (Firebase Cloud Messaging web push, free).
// Uses the SAME Firebase app as Js/firebase.js (auth.app). Version below must match the version in Js/firebase.js.
import{FS,AUTH}from'./common.js';
const BASE='https://www.gstatic.com/firebasejs/10.14.1/';
export const SW_URL='/firebase-messaging-sw.js',SW_SCOPE='/admin-push/',KEY='zadm_push';
const sdk=()=>window.__ZADM_MSG?Promise.resolve(window.__ZADM_MSG):import(BASE+'firebase-messaging.js');   // window.__ZADM_MSG is only a test hook
export const support=async()=>{
 if(!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window))return{ok:false,why:'This browser cannot receive push alerts. Use Chrome on Android. On an iPhone, first add this admin page to the Home Screen (iOS 16.4 or newer).'};
 try{const m=await sdk();if(m.isSupported&&!(await m.isSupported()))return{ok:false,why:'Push alerts are not supported in this browser or mode (private/incognito windows block them).'}}catch{return{ok:false,why:'Could not load the alerts library. Check your internet connection and try again.'}}
 return{ok:true,why:''}};
export const hashOf=async t=>{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')};
export const hashHere=()=>{try{return localStorage.getItem(KEY)||''}catch{return''}};
const waitActive=reg=>new Promise((ok,no)=>{const w=reg.installing||reg.waiting||reg.active;if(!w)return no(new Error('The alerts worker did not start.'));if(w.state==='activated')return ok();
 const t=setTimeout(()=>no(new Error('The alerts worker took too long to start. Try again.')),15000);w.addEventListener('statechange',()=>{if(w.state==='activated'){clearTimeout(t);ok()}else if(w.state==='redundant'){clearTimeout(t);no(new Error('The alerts worker could not be installed.'))}})});
export const enable=async vapidKey=>{const s=await support();if(!s.ok)throw new Error(s.why);
 if(!vapidKey)throw new Error('Save the Alerts key (VAPID) first.');
 const perm=await Notification.requestPermission();if(perm!=='granted')throw new Error(perm==='denied'?'Notifications are blocked for this site. Open the browser menu › Site settings › Notifications, allow this site, then try again.':'Permission was not given.');
 const reg=await navigator.serviceWorker.register(SW_URL,{scope:SW_SCOPE});await waitActive(reg);
 const a=await AUTH(),m=await sdk(),token=await m.getToken(m.getMessaging(a.auth.app),{vapidKey,serviceWorkerRegistration:reg});if(!token)throw new Error('No alert token was returned. Check the Alerts key and try again.');
 const f=await FS(),h=await hashOf(token);
 await f.setDoc(f.doc(f.db,'adminTokens',h),{token,email:(a.auth.currentUser&&a.auth.currentUser.email)||'',createdAt:f.serverTimestamp(),ua:String(navigator.userAgent).slice(0,200)});
 try{localStorage.setItem(KEY,h)}catch{}return h};
export const disable=async()=>{const h=hashHere(),a=await AUTH();let err=null;
 try{const m=await sdk();await m.deleteToken(m.getMessaging(a.auth.app))}catch(e){err=e}
 if(h){const f=await FS();await f.deleteDoc(f.doc(f.db,'adminTokens',h))}
 try{localStorage.removeItem(KEY)}catch{}return!err};
