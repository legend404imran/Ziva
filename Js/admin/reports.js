// Reports for a date range + CSV export. Numbers come from the orders loaded for the range (up to 2,500); the screen says so.
import{$,esc,N,R,toDate,dayKey,FS,cssOnce,ST,isCod}from'./common.js';
import{toast,busy,skel}from'./ui.js';
import{bars}from'./charts.js';
import{ordersCsv,productsCsv,download}from'./exports.js';
import*as CAT from'./catalog.js';
import{loadJson}from'./common.js';
const PAGE=500,MAXP=5,S={from:'',to:'',rows:null,capped:false};
const iso=d=>d.toLocaleDateString('en-CA'),back=n=>{const d=new Date();d.setDate(d.getDate()-n);return iso(d)};
const load=async(from,to)=>{const f=await FS(),a=new Date(from+'T00:00:00'),b=new Date(to+'T00:00:00');b.setDate(b.getDate()+1);let rows=[],last=null,capped=false;
 for(let i=0;i<MAXP;i++){const q=[f.collection(f.db,'orders'),f.where('createdAt','>=',f.Timestamp.fromDate(a)),f.where('createdAt','<',f.Timestamp.fromDate(b)),f.orderBy('createdAt','desc')];if(last)q.push(f.startAfter(last));q.push(f.limit(PAGE));
  const sn=await f.getDocs(f.query(...q));rows=rows.concat(sn.docs.map(d=>({...d.data(),id:d.id})));last=sn.docs[sn.docs.length-1];if(sn.docs.length<PAGE)break;if(i===MAXP-1)capped=true}
 return{rows,capped}};
const calc=rows=>{const live=rows.filter(o=>o.status!=='cancelled'),rev=live.reduce((a,o)=>a+N(o.total),0),cod=live.filter(isCod),pre=live.filter(o=>!isCod(o)),P={},C={},D={};
 for(const o of live){for(const it of o.items||[]){const p=P[it.id]||(P[it.id]={id:it.id,name:it.name,qty:0,rev:0});p.qty+=N(it.qty);p.rev+=N(it.qty)*N(it.price)}
  if(o.coupon){const c=C[o.coupon]||(C[o.coupon]={code:o.coupon,n:0,off:0});c.n++;c.off+=N(o.discount)}
  const d=toDate(o.createdAt);if(d){const k=iso(d),x=D[k]||(D[k]={k,n:0,rev:0});x.n++;x.rev+=N(o.total)}}
 return{all:rows.length,live:live.length,cancelled:rows.length-live.length,rev,avg:live.length?Math.round(rev/live.length):0,online:live.reduce((a,o)=>a+N(o.onlinePaid),0),bal:live.reduce((a,o)=>a+N(o.balanceDue),0),cod:{n:cod.length,rev:cod.reduce((a,o)=>a+N(o.total),0)},pre:{n:pre.length,rev:pre.reduce((a,o)=>a+N(o.total),0)},
  top:Object.values(P).sort((a,b)=>b.qty-a.qty||b.rev-a.rev).slice(0,10),coupons:Object.values(C).sort((a,b)=>b.n-a.n),days:Object.values(D).sort((a,b)=>a.k<b.k?-1:1)}};
export const mount=async(root,ctx)=>{document.body.classList.remove('full');await cssOnce();if(!S.from){S.from=back(29);S.to=iso(new Date())}
 const draw=()=>{const c=S.rows?calc(S.rows):null;
  root.innerHTML=`<div class="zadm"><p><a href="#" data-go="more">← More</a></p>
  <div class="chips">${[['Today',0],['7 days',6],['30 days',29]].map(([l,n])=>`<button data-z="pre" data-n="${n}">${l}</button>`).join('')}<button data-z="pre" data-n="m">This month</button></div>
  <div class="zf"><label>From<input type="date" id="rf" value="${esc(S.from)}"></label><label>To<input type="date" id="rt" value="${esc(S.to)}"></label><button class="btn" data-z="run" style="grid-column:1/-1">Show report</button></div>
  ${!c?'<p class="empty">Pick a date range and tap “Show report”.</p>':`<p class="mu">${c.all} order(s) loaded for ${esc(S.from)} to ${esc(S.to)}.${S.capped?` Capped at ${PAGE*MAXP}: pick a shorter range for exact numbers.`:''} Cancelled orders are excluded from revenue.</p>
  <div class="zg"><div class="zk"><b>${c.live}</b><span>Orders</span><i>${c.cancelled} cancelled</i></div><div class="zk"><b>${R(c.rev)}</b><span>Revenue</span><i>avg ${R(c.avg)} per order</i></div><div class="zk"><b>${R(c.online)}</b><span>Paid online</span><i>${R(c.bal)} balance on delivery</i></div><div class="zk"><b>${c.cod.n} / ${c.pre.n}</b><span>COD / Prepaid</span><i>${R(c.cod.rev)} / ${R(c.pre.rev)}</i></div></div>
  ${c.days.length?`<div class="card"><h3>Revenue by day</h3>${bars(c.days.map(d=>({label:d.k.slice(5),value:d.rev})),R)}</div>`:''}
  <h3>Top products</h3>${c.top.length?`<div class="lst">${c.top.map(p=>`<div class="ir"><span><b>${esc(p.name)}</b><br><span class="mu">${esc(p.id)}</span></span><span class="r">${p.qty} sold<br><span class="mu">${R(p.rev)}</span></span></div>`).join('')}</div>`:'<p class="mu">No sales in this range.</p>'}
  <h3>Coupons used</h3>${c.coupons.length?`<div class="lst">${c.coupons.map(x=>`<div class="ir"><span><b>${esc(x.code)}</b></span><span class="r">${x.n} order(s)<br><span class="mu">${R(x.off)} discount</span></span></div>`).join('')}</div>`:'<p class="mu">No coupons used in this range.</p>'}
  <div class="card"><h3>Export</h3><p class="mu">Orders CSV includes customer names, phones and addresses. Keep the file private.</p><p class="act"><button class="btn o" data-z="exo">Orders CSV (this range)</button><button class="btn o" data-z="exp">Products CSV</button></p></div>`}</div>`};
 const run=async b=>{S.from=$('#rf').value;S.to=$('#rt').value;if(!S.from||!S.to||S.from>S.to){toast('Choose a valid date range (From is not after To).','error');return}
  try{await busy(b,async()=>{const r=await load(S.from,S.to);S.rows=r.rows;S.capped=r.capped},'Loading…');draw()}catch(e){ctx.fail(e)}};
 root.onclick=async e=>{const t=e.target.closest('[data-z]');if(!t)return;e.preventDefault();const z=t.dataset.z;
  if(z==='pre'){const n=t.dataset.n;S.to=iso(new Date());S.from=n==='m'?iso(new Date(new Date().getFullYear(),new Date().getMonth(),1)):back(+n);draw();return run(root.querySelector('[data-z=run]'))}
  if(z==='run')return run(t);
  if(z==='exo'){if(!S.rows||!S.rows.length){toast('No orders in this range to export.','error');return}download(`zayumi-orders-${S.from}_to_${S.to}.csv`,ordersCsv(S.rows));toast(`Exported ${S.rows.length} order(s).`,'ok')}
  if(z==='exp'){try{const d=await CAT.read('products');const ps=d?d.products:((await loadJson('Data/products.json','Data/products.json'))||{}).products||[];download(`zayumi-products-${iso(new Date())}.csv`,productsCsv(ps));toast(`Exported ${ps.length} product(s).`,'ok')}catch(x){toast(x.message,'error')}}};
 draw()};
