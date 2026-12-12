// Payment adapter. READ-ONLY: it only interprets the `payment` map that the payment backend writes
// into the Firestore order (Admin SDK). The browser never writes payment fields and never calls the
// payment API. If the backend schema changes, only this file needs to change.
// Expected (proposed) schema: order.payment = {gatewayOrderId, status, utr, amount, paidAt, verifiedBy:'server'}
import{N}from'./common.js';
export const PAY_LABEL={unpaid:'No payment record',awaiting:'Awaiting verification',paid:'Paid (verified)',failed:'Failed / rejected',expired:'Expired'};
// An order counts as PAID only when the server wrote status 'paid' AND a UTR AND a positive amount.
// Anything else (including a submitted-but-unverified UTR) is NOT paid.
export const readPayment=o=>{const p=o&&o.payment&&typeof o.payment==='object'?o.payment:null;
 if(!p)return{status:'unpaid',raw:'',utr:'',amount:0,paidAt:null,verifiedBy:'',gatewayOrderId:''};
 const raw=String(p.status||'').toLowerCase(),utr=String(p.utr||p.txnId||''),amt=N(p.amount);
 let status='awaiting';
 if(raw==='paid'&&p.verifiedBy==='server'&&utr&&amt>0)status='paid';
 else if(raw==='expired')status='expired';
 else if(raw==='failed'||raw==='rejected')status='failed';
 return{status,raw,utr,amount:status==='paid'?amt:0,paidAt:p.paidAt||null,verifiedBy:String(p.verifiedBy||''),gatewayOrderId:String(p.gatewayOrderId||p.orderId||'')}};
// Amount the customer owes for goods: subtotal minus discount. Delivery (confirmed later on WhatsApp)
// and the legacy `codCharge` field are not part of it.
export const baseAmount=o=>Math.max(0,N(o.subtotal)-N(o.discount));
// COD / prepaid money picture. `cfg.codAdvance` (data/config.json) is the ONLY place the advance is configured.
export const money=(o,cfg)=>{const p=readPayment(o),adv=N(cfg&&cfg.codAdvance),base=baseAmount(o),cod=o.pay==='COD',paid=p.amount;
 return{p,base,cod,configuredAdvance:adv,paid,
  due:Math.max(0,base-paid),                                   // what is still to collect (verified payments only)
  provisional:cod&&adv&&p.status!=='paid'?Math.max(0,base-adv):null, // preview only, never used in totals
  legacyCharge:N(o.codCharge)}};
// Heuristic flags. These compare client-supplied order data with the public catalog. They are WARNINGS,
// not security: orders are created by the browser, so real validation must happen on a server.
export const flags=(o,cfg,catalog,dupUtr)=>{const F=[],m=money(o,cfg),its=o.items||[],c=new Map((catalog||[]).map(p=>[p.id,p]));
 if(!o.validatedBy)F.push('Not validated by a server (order data came from the customer’s browser).');
 const sum=its.reduce((a,x)=>a+N(x.qty)*N(x.price),0);
 if(sum!==N(o.subtotal))F.push(`Items add up to ₹${sum} but subtotal says ₹${N(o.subtotal)}.`);
 if(N(o.total)!==base2(o))F.push(`Total ₹${N(o.total)} differs from subtotal − discount + COD charge (₹${base2(o)}).`);
 for(const x of its){const p=c.get(x.id);if(!p)F.push(`Unknown product ID ${x.id}.`);else if(N(p.price)!==N(x.price))F.push(`${x.id}: order price ₹${N(x.price)} ≠ catalog ₹${N(p.price)}.`)}
 if(m.cod&&m.legacyCharge>0&&m.p.status==='paid')F.push('Legacy COD charge is present together with a verified advance (double-charge risk).');
 if(m.cod&&m.p.status==='paid'&&m.configuredAdvance&&m.paid!==m.configuredAdvance)F.push(`Verified advance ₹${m.paid} differs from configured ₹${m.configuredAdvance}.`);
 if(m.p.utr&&dupUtr&&dupUtr.has(m.p.utr))F.push(`UTR ${m.p.utr} appears on more than one loaded order.`);
 return F};
const base2=o=>Math.max(0,N(o.subtotal)-N(o.discount))+N(o.codCharge);
// UTRs that occur on more than one order in `orders` (only covers the orders passed in).
export const dupUtrs=orders=>{const s=new Map();orders.forEach(o=>{const u=readPayment(o).utr;if(u)s.set(u,(s.get(u)||0)+1)});return new Set([...s].filter(([,n])=>n>1).map(([u])=>u))};
