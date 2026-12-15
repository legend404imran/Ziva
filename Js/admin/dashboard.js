// Dashboard block on the main admin screen. Every number is labelled either
// "All-time" (server-side count/sum over the whole collection) or "Loaded sample" (limited window).
import{esc,N,R,ts,toDate,dayKey,FS,cssOnce,products,ST,BOOKED}from'./common.js';
import{av,skel}from'./ui.js';
let CACHE=null;
export const mount=async(_root,ctx,el)=>{if(!el)return;await cssOnce();
 _root.onclick=null;el.onclick=e=>{if(e.target.closest('[data-z=rf]')){e.preventDefault();CACHE=null;mount(_root,ctx,el)}};
 if(CACHE&&Date.now()-CACHE.t<6e4){el.innerHTML=CACHE.h;return}
 el.innerHTML=`<div class="zadm">${skel(3)}</div>`;
 const f=await FS().catch(e=>{ctx.fail(e)});if(!f)return;
 const col=f.collection(f.db,'orders'),pay=f.collection(f.db,'payments'),Q=(...c)=>f.query(col,...c),P=(...c)=>f.query(pay,...c),W=f.where;
 const cnt=async q=>{try{return(await f.getCountFromServer(q)).data().count}catch{return null}};
 const sum=async q=>{try{return N((await f.getAggregateFromServer(q,{t:f.sum('total')})).data().t)}catch{return null}};
 const d0=new Date();d0.setHours(0,0,0,0);const T0=f.Timestamp.fromDate(d0),w0=new Date(d0);w0.setDate(w0.getDate()-6);
 const[all,pend,canc,delN,delS,bookS,tN,paid,refd,refNeed,review,pending,failed,week,PR]=await Promise.all([
  cnt(Q()),cnt(Q(W('status','==','new'))),cnt(Q(W('status','==','cancelled'))),cnt(Q(W('status','==','delivered'))),sum(Q(W('status','==','delivered'))),sum(Q(W('status','in',BOOKED))),
  cnt(Q(W('createdAt','>=',T0))),
  cnt(Q(W('paymentStatus','==','successful'))),cnt(Q(W('paymentStatus','==','refunded'))),cnt(Q(W('status','==','cancelled'),W('paymentStatus','==','successful'))),
  cnt(P(W('status','==','verification_required'))),cnt(P(W('status','==','pending'))),cnt(P(W('status','in',['failed','cancelled']))),
  f.getDocs(Q(W('createdAt','>=',f.Timestamp.fromDate(w0)),f.orderBy('createdAt','desc'),f.limit(500))).then(s=>s.docs.map(d=>({...d.data(),id:d.id}))).catch(()=>null),products()]);
 const v=x=>x===null?'<span class="mu">unavailable</span>':x.toLocaleString('en-IN'),m=x=>x===null?'<span class="mu">unavailable</span>':R(x);
 const card=(l,val,cap)=>`<div class="zk"><b>${val}</b><span>${esc(l)}</span><i>${esc(cap)}</i></div>`,A='All-time';
 // Today's sales come from the loaded 7-day sample (needs no composite index); shown only if the sample is complete.
 const todaySales=week&&week.length<500?week.filter(o=>BOOKED.includes(o.status)&&(toDate(o.createdAt)||0)>=d0).reduce((a,o)=>a+N(o.total),0):null;
 const low=PR.filter(p=>p.available!==false&&p.stock>0&&p.stock<=5).length,out=PR.filter(p=>p.available===false||p.stock<=0).length;
 let ch='';
 if(week){const days=[...Array(7)].map((_,i)=>{const d=new Date(w0);d.setDate(d.getDate()+i);return{k:dayKey(d),n:0,s:0}});
  week.filter(o=>BOOKED.includes(o.status)).forEach(o=>{const d=toDate(o.createdAt),x=d&&days.find(y=>y.k===dayKey(d));if(x){x.n++;x.s+=N(o.total)}});
  const mx=Math.max(1,...days.map(x=>x.s));
  ch=`<h3>Sales overview — last 7 days</h3><div class="zb">${days.map(x=>`<div><span style="height:${Math.round(x.s/mx*100)}%"></span><b>${x.n}</b><i>${x.k.slice(5)}</i></div>`).join('')}</div><p class="mu">Order count above each bar, bar height = ₹ total. Based on ${week.length} order(s) loaded for these 7 days${week.length>=500?' — capped at 500, so older days may be incomplete':''}. Cancelled orders excluded.</p>`}
 else ch='<p class="mu">Sales overview unavailable.</p>';
 const recent=week?week.slice(0,8):[];
 el.innerHTML=`<div class="zadm"><h3>Orders &amp; revenue</h3><div class="zg">${card('Total orders',v(all),A)}${card('Pending (new)',v(pend),A)}${card('Today’s orders',v(tN),'Today, device time')}${card('Today’s sales',m(todaySales),'Today, from loaded sample')}${card('Booked value',m(bookS),A+', excl. cancelled')}${card('Delivered revenue',m(delS),A+', '+(delN===null?'':delN+' orders'))}${card('Cancelled',v(canc),A)}</div>
 <p class="mu">Order totals include delivery and the COD booking charge. Only orders whose payment was verified exist here.</p>
 <h3>Payments</h3><div class="zg">${card('Paid (verified)',v(paid),A+', orders')}${card('Refunded',v(refd),A+', orders')}${card('Refund needed',v(refNeed),A+', cancelled but money received')}${card('Needs review',v(review),A+', payments')}${card('Pending',v(pending),A+', payments')}${card('Failed / cancelled',v(failed),A+', payments')}</div>
 <p class="mu">A payment counts as successful only when the payment backend verified it. Open the Payments tab to act on “Needs review”.</p>
 <h3>Products</h3><div class="zg">${card('Total products',PR.length,'From products.json')}${card('Low stock (≤5)',low,'products.json stock, static')}${card('Out of stock',out,'products.json stock, static')}</div>
 <p class="mu">Product stock here is the number written in products.json. Real stock tracking is a later phase.</p>
 ${ch}<h3>Recent orders</h3>${recent.length?'<div class="lst">'+recent.map(o=>`<div class="ir"><span class="rw">${av((o.customer||{}).name)}<span><b>${esc((o.customer||{}).name)}</b><br><span class="mu">${esc(o.id)} · ${esc(ts(o.createdAt))}</span></span></span><span class="r">${R(o.total)}<br><i class="bg ${o.status==='cancelled'?'x':''}">${esc(ST[o.status]||o.status)}</i></span></div>`).join('')+'</div>':'<p class="mu">No orders in the last 7 days.</p>'}
 <p class="mu">Recent orders = latest 8 from the loaded 7-day sample, not all-time.</p><p class="act"><button class="btn o" data-z="rf">Refresh statistics</button></p><p class="mu">Statistics are cached for 1 minute to save Firebase reads.</p></div>`;CACHE={t:Date.now(),h:el.innerHTML}};
