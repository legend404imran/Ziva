// Zayumi admin offer alerts (push notifications).
// SCOPE: this worker is registered by Js/admin/push.js with scope '/admin-push/', which is a DIFFERENT scope from the storefront
// service-worker.js (scope '/'). Two registrations with different scopes never replace each other, so the storefront worker,
// its caching and its updates are not touched. No pages live under /admin-push/, so this worker controls no page; it only receives push events.
// It deliberately does NOT import the Firebase SDK: it shows the notification itself from the push payload (works for both
// "notification" and data-only FCM messages).
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>{let p={};try{p=e.data?e.data.json():{}}catch(x){try{p={notification:{body:e.data.text()}}}catch(y){}}
 const n=p.notification||{},d=p.data||{},url=d.url||(p.fcmOptions&&p.fcmOptions.link)||'/originaladminpanel#offers';
 e.waitUntil(self.registration.showNotification(n.title||d.title||'New offer',{body:n.body||d.body||'A customer sent an offer. Answer within 5 minutes.',icon:'/Assets/icons/icon-192.png',badge:'/Assets/icons/icon-192.png',tag:d.offerId||'zj-offer',renotify:true,requireInteraction:true,data:{url,offerId:d.offerId||''}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=(e.notification.data&&e.notification.data.url)||'/originaladminpanel#offers';
 e.waitUntil((async()=>{const all=await self.clients.matchAll({type:'window',includeUncontrolled:true}),c=all.find(x=>x.url&&x.url.indexOf('/originaladminpanel')>-1);
  if(c){try{await c.focus()}catch(x){}try{const b=new BroadcastChannel('zadm-offers');b.postMessage({go:'offers'});b.close()}catch(x){}return}
  return self.clients.openWindow(url)})())});
