// CSV export helpers. Orders export never includes the customer uid; it does include phone/address, so keep the file private.
import{N,toDate}from'./common.js';
import{readPayment}from'./payments.js';
const cell=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return/[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};   // quotes + spreadsheet-formula guard
export const toCsv=(head,rows)=>'\ufeff'+[head,...rows].map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
export const download=(name,text)=>{const a=document.createElement('a'),u=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)};
const iso=x=>{const d=toDate(x);return d?d.toISOString().replace('T',' ').slice(0,19)+' UTC':''};
export const ORDER_HEAD=['Order ID','Created (UTC)','Order status','Payment method','Payment status','Customer name','Phone','Address','Pincode','Items','Subtotal','Discount','Coupon','Delivery','COD booking charge','Total','Paid online','Balance on delivery','Transaction ID'];
export const orderRow=o=>{const c=o.customer||{},p=readPayment(o);return[o.id,iso(o.createdAt),o.status,o.pay||o.paymentMethod||'',p.status,c.name,c.phone,c.addr,c.pin,(o.items||[]).map(x=>`${x.name}${x.variant?' ('+x.variant+')':''} x${N(x.qty)} @${N(x.price)}`).join('; '),N(o.subtotal),N(o.discount),o.coupon||'',N(o.deliveryCharge),N(o.codCharge),N(o.total),N(o.onlinePaid),N(o.balanceDue),p.utr]};
export const ordersCsv=orders=>toCsv(ORDER_HEAD,orders.map(orderRow));
export const PRODUCT_HEAD=['ID','Name','Category','SKU','MRP','Price','Stock','Available','Badge','New arrival','Best seller','Trending','On sale','Photos','Variants','Material','Colour'];
export const productsCsv=ps=>toCsv(PRODUCT_HEAD,ps.map(p=>[p.id,p.name,p.category,p.sku||'',N(p.mrp),N(p.price),N(p.stock),p.available===false?'no':'yes',p.badge||'',p.newArrival?'yes':'',p.bestSeller?'yes':'',p.trending?'yes':'',p.sale?'yes':'',(p.images||[]).length,(p.variants||[]).length,p.material||'',p.colour||'']));
