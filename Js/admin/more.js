// "More" menu: links to secondary screens.
import{cssOnce}from'./common.js';
import{toggleTheme}from'./ui.js';
const I=(n,t,s)=>`<a href="#" class="ir" data-go="${n}"><span><b>${t}</b><br><span class="mu">${s}</span></span><span class="mu">›</span></a>`;
export const mount=async(root)=>{document.body.classList.remove('full');await cssOnce();
 root.innerHTML=`<div class="zadm"><div class="lst">${I('custs','Customers','Everyone who ordered, with their order history')}${I('invs','Invoices','Create, view and share PDF invoices')}${I('offers','Offers','Customer bargaining requests, with live alerts')}${I('bcast','Broadcast','Send a message to every customer\'s bell')}${I('coupons','Coupons','Discount codes: add, edit, enable or disable')}${I('reports','Reports and export','Sales, top products, coupons used, CSV download')}${I('cats','Categories','Add, rename, reorder and delete')}${I('sets','Settings','Delivery, COD, contact and photo hosting')}</div>
 <div class="lst"><div class="ir"><span><b>Theme</b><br><span class="mu">Dark or light</span></span><button class="btn o sm" data-z="theme">Switch</button></div><a href="#" class="ir" data-go="out"><span><b>Log out</b></span><span class="mu">›</span></a></div></div>`;
 root.onclick=e=>{if(e.target.closest('[data-z=theme]'))toggleTheme()}};
