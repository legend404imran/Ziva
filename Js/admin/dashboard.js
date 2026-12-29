// New Home. Period toggle (Today / Weekly / Monthly) works on a LOADED sample (latest orders of the last 30 days).
// The money split, status donut and alerts are ALL-TIME numbers from server-side aggregates. Every block says which it is.
import{esc,N,R,ts,toDate,dayKey,FS,cssOnce,ST,BOOKED,loadJson}from'./common.js';
import{av,skel}from'./ui.js';
import{spark,bars,donut,trade,bindTrade}from'./charts.js';
import*as CAT from'./catalog.js';
import*as OFF from'./offers.js';
const LIMIT=500,TOCOLLECT=['new','confirmed','packed','shipped','invoiced'],PER_L={day:'Today',week:'Weekly',month:'Monthly'};
let CACHE=null,PER='week',CHM='line';
const startOf=per=>{const d=new Date();d.setHours(0,0,0,0);if(per==='week')d.setDate(d.getDate()-6);if(per==='month')d.setDate(d.getDate()-29);return d};
const NB={day:12,week:7,month:30};
const idx=(per,d)=>per==='day'?Math.floor(d.getHours()/2):Math.round((new Date(d.getFullYear(),d.getMonth(),d.getDate())-startOf(per))/864e5);
const lab=(per,i)=>per==='day'?`${i*2}h`:dayKey(new Date(startOf(per).getTime()+i*864e5)).slice(5);
const money=x=>x===null||x===undefined?'<span class="mu">unavailable</span>':R(x);
const load=async f=>{const col=f.collection(f.db,'orders'),pay=f.collection(f.db,'payments'),Q=(...c)=>f.query(col,...c),P=(...c)=>f.query(pay,...c),W=f.where;
 const agg=async q=>{try{const r=(await f.getAggregateFromServer(q,{n:f.count(),t:f.sum('total'),o:f.sum('onlinePaid'),b:f.sum('balanceDue')})).data();return{n:N(r.n),t:N(r.t),o:N(r.o),b:N(r.b)}}catch{return null}};
 const cnt=async q=>{try{return(await f.getCountFromServer(q)).data().count}catch{return null}};
 const t30=new Date();t30.setHours(0,0,0,0);t30.setDate(t30.getDate()-29);const ALL=[...BOOKED,'cancelled'];
 const m0=new Date();m0.setHours(0,0,0,0);
 const[st,cod,refundNeed,refunded,review,pending,failed,sample,reviewDocs,pd,offToday]=await Promise.all([
  Promise.all(ALL.map(s=>agg(Q(W('status','==',s))))),Promise.all(TOCOLLECT.map(s=>agg(Q(W('status','==',s),W('pay','==','COD'))))),
  agg(Q(W('status','==','cancelled'),W('paymentStatus','==','successful'))),agg(Q(W('paymentStatus','==','refunded'))),
  cnt(P(W('status','==','verification_required'))),cnt(P(W('status','==','pending'))),cnt(P(W('status','in',['failed','cancelled']))),
  f.getDocs(Q(W('createdAt','>=',f.Timestamp.fromDate(t30)),f.orderBy('createdAt','desc'),f.limit(LIMIT))).then(s=>s.docs.map(d=>({...d.data(),id:d.id}))).catch(()=>null),
  f.getDocs(P(W('status','==','verification_required'),f.limit(200))).then(s=>s.docs.map(d=>d.data())).catch(()=>[]),
  CAT.read('products').then(d=>d?d.products:null).catch(()=>null),
  f.getDocs(f.query(f.collection(f.db,'offers'),f.where('createdTs','>=',Math.floor(m0.getTime()/1000)),f.orderBy('createdTs','desc'),f.limit(300))).then(s=>s.docs.map(d=>d.data())).catch(()=>null)]);
 const prods=pd||((await loadJson('Data/products.json','Data/products.json'))||{}).products||[];
 return{t:Date.now(),st:Object.fromEntries(ALL.map((s,i)=>[s,st[i]])),cod,refundNeed,refunded,review,pending,failed,sample,reviewDocs,prods,fromCloud:!!pd,offToday}};
const sum=(arr,k)=>arr.some(x=>x===null)?null:arr.reduce((a,x)=>a+x[k],0);
const draw=(el,D)=>{const per=PER,st0=startOf(per),nb=NB[per],S=D.sample,inP=S?S.filter(o=>{const d=toDate(o.createdAt);return d&&d>=st0}):null;
 const live=BOOKED.map(s=>D.st[s]),collected=sum(live,'o'),toCollect=sum(D.cod,'b'),booked=sum(live,'t'),liveB=sum(live,'b'),allN=sum([...live,D.st.cancelled],'n');
 const bk=Array.from({length:nb},(_,i)=>({label:lab(per,i),vals:[],n:0})),bo=Array(nb).fill(0),br=Array(nb).fill(0),bp=Array(nb).fill(0),bv=Array(nb).fill(0);let rev=0;
 if(inP)for(const o of inP.slice().reverse()){const d=toDate(o.createdAt),i=Math.min(nb-1,Math.max(0,idx(per,d)));bo[i]++;if(o.status!=='cancelled'){br[i]+=N(o.total);rev+=N(o.total);bk[i].vals.push(N(o.total));bk[i].n++}if(o.status==='new')bp[i]++}
 for(const r of D.reviewDocs){const d=toDate(r.createdTs);if(d&&d>=st0)bv[Math.min(nb-1,Math.max(0,idx(per,d)))]++}
 const capped=S&&S.length>=LIMIT&&(toDate(S[S.length-1].createdAt)||0)>st0;
 const kp=(l,v,sp,c)=>`<div class="kp"><span class="kl">${esc(l)}</span><b>${v}</b>${sp}<i>${esc(c)}</i></div>`,pl=PER_L[per];
 const low=D.prods.filter(p=>p.available!==false&&N(p.stock)>0&&N(p.stock)<=5),out=D.prods.filter(p=>N(p.stock)<=0&&p.available!==false);
 const chk=liveB===null||collected===null||booked===null?'':Math.abs(collected+liveB-booked)<1?'<p class="ok">✓ Check: paid online + balance on delivery = order totals.</p>':`<p class="er">⚠ Check failed: paid online ${R(collected)} + balance ${R(liveB)} ≠ order totals ${R(booked)}. Some orders have inconsistent amounts.</p>`;
 const cats=['new','confirmed','packed','shipped','delivered','invoiced','cancelled'],parts=cats.map(s=>({label:ST[s],value:D.st[s]?D.st[s].n:0}));
 el.innerHTML=`<div class="zadm"><div class="seg" role="tablist" aria-label="Period">${Object.entries(PER_L).map(([k,l])=>`<button data-z="per" data-k="${k}" role="tab" aria-selected="${PER===k}" class="${PER===k?'on':''}">${l}</button>`).join('')}</div>
 ${S?'':'<p class="er">Recent orders could not be loaded, so the period numbers are unavailable.</p>'}
 <div class="kg">${kp('Orders',inP?inP.length:'—',spark(bo),`${pl}, loaded sample`)}${kp('Revenue',inP?R(rev):'—',spark(br),`${pl}, excl. cancelled`)}${kp('Pending',inP?bp.reduce((a,b)=>a+b,0):'—',spark(bp),`${pl}, status New`)}${kp('Needs review',D.review===null?'—':D.review,spark(bv),'Payments waiting for you, all-time')}</div>
 <p class="mu">${S?`${pl} numbers come from ${S.length} order(s) loaded from the last 30 days${capped?` — capped at ${LIMIT}, so older days in this period may be missing`:''}.`:''} Revenue = order totals incl. delivery and the COD booking charge.</p>
 <div class="card"><h3 style="display:flex;justify-content:space-between;align-items:center;gap:8px">${pl} revenue<span class="seg" style="width:auto;margin:0"><button data-z="chm" data-k="line" class="${CHM==='line'?'on':''}">Line</button><button data-z="chm" data-k="candle" class="${CHM==='candle'?'on':''}">Candles</button></span></h3>${trade(bk,CHM)}<p class="mu" style="margin-top:6px">${CHM==='line'?'Running total of revenue in this period.':'Each candle = the order amounts of that day (open, high, low, close). Green = last order bigger than first.'} Bars below = number of orders.</p></div>
 ${(()=>{const pc=OFF.pendingCount();return pc?`<div class="card zw"><h3>${pc} offer(s) waiting for your answer</h3><p>Customers wait only 5 minutes.</p><p class="act"><button class="btn" data-go="offers">Answer now</button></p></div>`:''})()}
 <h3>Offers today <span class="mu">(read-only)</span></h3>${(()=>{const L=D.offToday;if(!L)return'<p class="mu">unavailable</p>';const c=k=>L.filter(o=>OFF.derive(o)===k).length;return`<div class="mini"><div><b>${c('pending')}</b><span>Pending</span></div><div><b>${c('accepted')+c('used')}</b><span>Accepted</span></div><div><b>${c('rejected')}</b><span>Rejected</span></div><div><b>${c('expired')}</b><span>Expired</span></div></div><p class="mu">${L.length} offer(s) today${c('countered')?`, ${c('countered')} countered`:''}. Accepted includes offers already used to buy.</p>`})()}
 <h3>Money <span class="mu">(all-time, server totals)</span></h3><div class="zg3"><div class="zk"><b>${money(collected)}</b><span>Collected online</span><i>Paid online on live orders</i></div><div class="zk"><b>${money(toCollect)}</b><span>To collect on delivery</span><i>COD balance, not yet delivered</i></div><div class="zk"><b class="${D.refundNeed&&D.refundNeed.o?'dng':''}">${money(D.refundNeed?D.refundNeed.o:null)}</b><span>Refund needed</span><i>${D.refundNeed?D.refundNeed.n:'—'} cancelled order(s), money still with you</i></div></div>
 ${chk}<p class="mu">Already refunded so far: ${money(D.refunded?D.refunded.o:null)} (${D.refunded?D.refunded.n:'—'} order(s)). COD balances that are not received yet are never counted as collected.</p>
 ${D.refundNeed&&D.refundNeed.n?`<div class="card zw"><h3>Refund needed</h3><p>${D.refundNeed.n} cancelled order(s) with ${R(D.refundNeed.o)} still with you. Send the money back by UPI first, then mark it refunded in Payments.</p><p class="act"><button class="btn o" data-z="refund">Show these orders</button><button class="btn o" data-go="pays">Open Payments</button></p></div>`:''}
 ${D.review?`<div class="card zw"><h3>${D.review} payment(s) need review</h3><p>A customer paid but the system could not match it automatically.</p><p class="act"><button class="btn" data-go="pays">Review now</button></p></div>`:''}
 ${low.length||out.length?`<div class="card zw"><h3>Stock alerts <span class="mu">(${D.fromCloud?'live catalogue':'products.json, may be outdated'})</span></h3>${out.length?`<p><b>${out.length} out of stock:</b> ${out.slice(0,6).map(p=>esc(p.name)).join(', ')}${out.length>6?'…':''}</p>`:''}${low.length?`<p><b>${low.length} low (≤5):</b> ${low.slice(0,6).map(p=>`${esc(p.name)} (${N(p.stock)})`).join(', ')}${low.length>6?'…':''}</p>`:''}<p class="act"><button class="btn o" data-go="products">Open Products</button></p></div>`:''}
 <div class="card"><h3>Order status <span class="mu">(all-time)</span></h3>${allN===null?'<p class="mu">unavailable</p>':donut(parts,allN)}</div>
 <h3>Recent orders</h3>${S&&S.length?'<div class="lst">'+S.slice(0,8).map(o=>`<div class="ir"><span class="rw">${av((o.customer||{}).name)}<span><b>${esc((o.customer||{}).name)}</b><br><span class="mu">${esc(o.id)} · ${esc(ts(o.createdAt))}</span></span></span><span class="r">${R(o.total)}<br><i class="bg ${o.status==='cancelled'?'x':''}">${esc(ST[o.status]||o.status)}</i></span></div>`).join('')+'</div>':'<p class="mu">No orders in the last 30 days.</p>'}
 <p class="act"><button class="btn o" data-z="rf">Refresh</button></p><p class="mu">Cached for 1 minute to save Firebase reads. Updated ${esc(ts(D.t))}.</p></div>`;bindTrade(el)};
export const mount=async(_root,ctx,el)=>{if(!el)return;await cssOnce();_root.onclick=null;
 el.onclick=async e=>{const t=e.target.closest('[data-z]');if(!t)return;e.preventDefault();const z=t.dataset.z;
  if(z==='per'){PER=t.dataset.k;if(CACHE)draw(el,CACHE)}else if(z==='chm'){CHM=t.dataset.k;if(CACHE)draw(el,CACHE)}else if(z==='rf'){CACHE=null;mount(_root,ctx,el)}
  else if(z==='refund'){const m=await import('./orders.js');m.preset({ps:'refund',st:'',pm:'',q:'',from:'',to:''});ctx.open('orders')}};
 if(CACHE&&Date.now()-CACHE.t<6e4){draw(el,CACHE);return}
 el.innerHTML=`<div class="zadm">${skel(4)}</div>`;const f=await FS().catch(e=>{ctx.fail(e)});if(!f)return;
 try{CACHE=await load(f);draw(el,CACHE)}catch(e){ctx.fail(e)}};
