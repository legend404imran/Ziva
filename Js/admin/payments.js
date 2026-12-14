// Payment adapter (READ-ONLY). Interprets the fields the payment backend writes into each order:
// paymentStatus ('successful' | 'refunded'), onlinePaid, balanceDue, paymentId, txnId, paidAt, verification{}.
// The browser never writes order or payment fields; payment state only changes through the payment API.
import{N,isCod}from'./common.js';
export const PAY_LABEL={paid:'Paid (verified)',refunded:'Refunded',legacy:'Legacy order (no online payment)',unknown:'Payment status unknown'};
export const PS_LABEL={initiated:'Started',pending:'Pending',verification_required:'Needs review',successful:'Successful',failed:'Failed',cancelled:'Cancelled',refunded:'Refunded'};
export const REASON={mail_not_found:'No matching money-received email found',amount_mismatch:'Amount in the email does not match the order amount',utr_reused:'This UTR was already used for another payment',duplicate_payment_needs_refund:'Duplicate payment: customer paid twice and needs a refund',dkim_not_verified:'Email signature (DKIM) could not be verified',sender_not_allowed:'Email came from a sender that is not allowed',outside_time_window:'Payment email is outside the allowed time window',not_a_credit_mail:'Email is not a money-received (credit) email',utr_not_in_mail:'The UTR typed by the customer is not in the email',mailbox_unreachable:'Mailbox could not be reached',expired:'Payment attempt expired',user_cancelled:'Customer cancelled the payment'};
export const reasonText=r=>r?(REASON[r]||String(r).replace(/_/g,' ')):'—';
// 'paid' ONLY when the backend wrote paymentStatus === 'successful'.
export const readPayment=o=>{const raw=String(o.paymentStatus||'').toLowerCase(),p=o.payment&&typeof o.payment==='object'?o.payment:{},v=o.verification&&typeof o.verification==='object'?o.verification:{};
 const status=raw==='successful'?'paid':raw==='refunded'?'refunded':raw?'unknown':(o.paymentId||o.txnId?'unknown':'legacy');
 return{status,raw,method:o.paymentMethod||o.pay||'',utr:String(o.txnId||p.txnId||''),paymentId:String(o.paymentId||p.paymentId||''),paidAt:o.paidAt||p.paidAt||null,verifiedBy:String(v.by||''),verifiedSource:String(v.source||''),mailTs:v.mailTs||null}};
const r2=x=>Math.round(N(x)*100)/100;
// Money picture straight from the stored order. total = goods + delivery + COD booking charge;
// onlinePaid + balanceDue = total. For COD the Rs 99 is inside onlinePaid and is never charged again.
export const money=o=>{const subtotal=N(o.subtotal),discount=N(o.discount),goods=o.goodsTotal!==undefined?N(o.goodsTotal):Math.max(0,subtotal-discount),delivery=N(o.deliveryCharge);
 return{subtotal,discount,goods,delivery,deliveryFree:!!o.deliveryFree||delivery===0,codCharge:N(o.codCharge),total:N(o.total),paid:N(o.onlinePaid),balance:N(o.balanceDue),cod:isCod(o)}};
// Warnings for an admin to look at. A normal order (incl. Rs 59 delivery) must produce none.
export const flags=(o,dupUtr)=>{const F=[],p=readPayment(o),m=money(o);
 if(p.status==='legacy'){F.push('Legacy order created before online payments. Payment and delivery were handled manually, so the totals are not comparable.');return F}
 const sum=(o.items||[]).reduce((a,x)=>a+N(x.qty)*N(x.price),0);
 if(r2(sum)!==r2(o.subtotal))F.push(`Items add up to ₹${r2(sum)} but subtotal says ₹${r2(o.subtotal)}.`);
 if(o.goodsTotal!==undefined&&r2(o.goodsTotal)!==r2(Math.max(0,m.subtotal-m.discount)))F.push(`Goods total ₹${r2(o.goodsTotal)} differs from subtotal − discount (₹${r2(Math.max(0,m.subtotal-m.discount))}).`);
 if(r2(m.total)!==r2(m.goods+m.delivery+m.codCharge))F.push(`Total ₹${r2(m.total)} differs from goods + delivery + COD charge (₹${r2(m.goods+m.delivery+m.codCharge)}).`);
 if(r2(m.paid+m.balance)!==r2(m.total))F.push(`Paid online ₹${r2(m.paid)} + balance ₹${r2(m.balance)} does not equal total ₹${r2(m.total)}.`);
 if(!p.paymentId)F.push('paymentId is missing on this order.');
 if(!p.utr)F.push('Transaction ID (UTR) is missing on this order.');
 if(p.utr&&dupUtr&&dupUtr.has(p.utr))F.push(`Transaction ID ${p.utr} appears on more than one loaded order.`);
 if(m.cod&&m.paid&&r2(m.paid)!==r2(m.codCharge))F.push(`COD order: paid online ₹${r2(m.paid)} differs from the COD booking charge ₹${r2(m.codCharge)}.`);
 if(!m.cod&&m.balance>0)F.push(`Prepaid order still shows a balance of ₹${r2(m.balance)} on delivery.`);
 return F};
// Transaction IDs that appear on more than one of the given orders (only covers the orders passed in).
export const dupUtrs=orders=>{const s=new Map();orders.forEach(o=>{const u=readPayment(o).utr;if(u)s.set(u,(s.get(u)||0)+1)});return new Set([...s].filter(([,n])=>n>1).map(([u])=>u))};
// Cancelled order whose money is still with us: needs a refund through the Payments tab.
export const refundNeeded=o=>o.status==='cancelled'&&readPayment(o).status==='paid';
