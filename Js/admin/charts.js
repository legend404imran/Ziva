// Tiny chart helpers: pure SVG / CSS, no libraries, no network.
import{esc}from'./common.js';
export const spark=(vals,{w=88,h=30}={})=>{const n=vals.length,mx=Math.max(1,...vals),pt=vals.map((v,i)=>[n>1?1+i*(w-2)/(n-1):w/2,h-3-(v/mx)*(h-7)]);
 return`<svg class="sp" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Trend"><polyline points="${pt.map(p=>p.map(x=>x.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>${n?`<circle cx="${pt[n-1][0].toFixed(1)}" cy="${pt[n-1][1].toFixed(1)}" r="2.6" fill="currentColor"/>`:''}</svg>`};
// bars([{label,value,title}]) -> CSS bars, height relative to the biggest value.
export const bars=(items,fmt=x=>x)=>{const mx=Math.max(1,...items.map(i=>i.value));
 return`<div class="bars" role="img" aria-label="Bar chart">${items.map(i=>`<i style="height:${Math.max(2,Math.round(i.value/mx*100))}%" title="${esc(i.label)}: ${esc(fmt(i.value))}"></i>`).join('')}</div><div class="bl"><span>${esc((items[0]||{}).label||'')}</span><span>${esc((items[items.length-1]||{}).label||'')}</span></div>`};
// donut([{label,value}]) -> SVG ring + legend. Colours come from CSS classes .dc0 .. .dc6.
export const donut=(parts,total)=>{const T=total||parts.reduce((a,p)=>a+p.value,0);let acc=0;
 const ring=T?parts.map((p,i)=>{const pc=p.value/T*100,s=`<circle class="dn dc${i}" cx="21" cy="21" r="15.9155" fill="none" stroke-width="6" stroke-dasharray="${pc.toFixed(3)} ${(100-pc).toFixed(3)}" stroke-dashoffset="${(25-acc).toFixed(3)}"/>`;acc+=pc;return p.value?s:''}).join(''):'';
 return`<div class="dwrap"><svg viewBox="0 0 42 42" class="donut" role="img" aria-label="Order status share"><circle cx="21" cy="21" r="15.9155" fill="none" class="dn0" stroke-width="6"/>${ring}<text x="21" y="22.5" text-anchor="middle" class="dt">${T}</text></svg><ul class="dl">${parts.map((p,i)=>`<li><i class="dc${i}b"></i>${esc(p.label)} <b>${p.value}</b></li>`).join('')}</ul></div>`};
