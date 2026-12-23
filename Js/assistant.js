// Js/assistant.js
// Zayumi Jewels help assistant — code-first (no AI, no third-party calls),
// bilingual (English/Hinglish rule-based matching), WhatsApp handoff.
// NEW FILE. Does not import or touch Js/app.js, index.html, firestore.rules
// or any admin file. Reuses Js/orders-api.js's fetchMyOrders (same Bearer
// pattern already used for My Orders) rather than re-implementing it.
//
// Exports: initAssistant(opts), mountHelpButton(opts) — both do the same
// thing (create the button + panel, open it); initAssistant is the name
// used in the contract doc, mountHelpButton is what app.js's one-line hook
// calls on first tap. Kept as two names so either call site works.

import { fetchMyOrders } from './orders-api.js';

const MAX_HISTORY = 40;
const SESSION_KEY = 'zj_asst_chat_v1';
// ASSUMPTION: the checkout and payment routes use these hash prefixes
// (matches the #/checkout and #/pay route keys seen in the current V
// router table). Adjust this list if your actual hashes differ — it is
// the only route-specific knowledge in this file.
const HIDE_ON_PREFIXES = ['#/checkout', '#/pay'];

// ---- tiny local helpers (self-contained, no cross-module DOM/CSS deps) ----
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
function clamp(s, n) {
  s = String(s || '');
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}
const STOP = new Set(['the','a','an','is','are','am','do','does','did','you','your','have','has','i','my','me','to','of','in','it','its','and','or','on','at','be','can','how','what','which','when','where','why','for','with','this','that','please','hai','hain','kya','ka','ki','ke','ko','se','mein','me','kar','kare','karna','kaise','sakta','sakti','hu','ho','tha','mera','meri','aap','aapke','mujhe','bhi','toh','to']);
const stem = t => (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) ? t.slice(0, -1) : t;
function tokenize(s) {
  return String(s || '').toLowerCase().replace(/[^\p{L}\p{N}\s₹-]/gu, ' ').split(/\s+/).filter(Boolean).filter(t => !STOP.has(t)).map(stem);
}

// ---- Data/assistant.json loading — tries both folder casings so this
// never hard-fails on a case mismatch (see reply text for why). ----
let _dataPromise = null;
async function loadAssistantData() {
  if (_dataPromise) return _dataPromise;
  _dataPromise = (async () => {
    for (const path of ['Data/assistant.json', 'data/assistant.json']) {
      try {
        const r = await fetch(path);
        if (r.ok) return await r.json();
      } catch (_) { /* try the next casing */ }
    }
    // Minimal built-in fallback so the assistant never hard-crashes if the
    // file is briefly missing/misplaced — still usable, just dumber.
    return { greeting: "Hi! How can I help?", chips: [{ label: 'Talk on WhatsApp', tag: 'handoff' }], synonyms: {}, intents: [], urgent: [], thresholds: { minScore: 0.2 } };
  })();
  return _dataPromise;
}

// ---- exact same placeholder logic as app.js's tok() (copied, not shared,
// per the brief — app.js is not to be imported from here) ----
function fillPlaceholders(text, C, money) {
  return String(text).replace(/\{(prepaid|cod|eta|codcharge)\}/g, (m, k) =>
    k === 'prepaid' ? money(C.freeDelivery.prepaid) :
    k === 'cod' ? money(C.freeDelivery.cod) :
    k === 'eta' ? C.deliveryEstimate :
    (+C.codCharge > 0 ? money(C.codCharge) : 'a small COD charge'));
}

// Escapes first, then turns the FAQ's own [label](page.html) links into
// real anchors. Only a bare relative ".html" filename is ever allowed as a
// target — never a protocol, so this can't be turned into a javascript: link.
function renderSafeText(text) {
  const escaped = esc(text);
  return escaped.replace(/\[([^\]]+)\]\(([a-zA-Z0-9_-]+\.html)\)/g, (m, label, url) => `<a href="${url}" target="_blank" rel="noopener">${label}</a>`);
}

// ---- FAQ scoring: small weighted word-overlap, not a dependency ----
function scoreFaq(tokens, faq, boostWords) {
  if (!tokens.length) return 0;
  const qTokens = new Set(tokenize(faq.q || ''));
  const faqTokens = new Set(tokenize((faq.q || '') + ' ' + (faq.a || '')));
  let hit = 0;
  // a word found in the question counts double: the question is what the customer is really asking
  tokens.forEach(t => { if (faqTokens.has(t)) hit += qTokens.has(t) ? 2 : 1; });
  (boostWords || []).forEach(t => { const k = stem(String(t).toLowerCase()); if (faqTokens.has(k)) hit += qTokens.has(k) ? 1 : 0.5; });
  return hit / (tokens.length * 2);
}
function bestFaq(state, tokens, boostWords) {
  const min = (state.data.thresholds && state.data.thresholds.minScore) || 0.2;
  let best = null, bestScore = 0;
  (state.faqs.faqs || []).forEach(f => {
    const s = scoreFaq(tokens, f, boostWords);
    if (s > bestScore) { bestScore = s; best = f; }
  });
  return bestScore >= min ? best : null;
}
function closestFaqs(state, tokens, n) {
  return (state.faqs.faqs || [])
    .map(f => ({ f, s: scoreFaq(tokens, f, []) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map(x => x.f);
}

// ---- product search: "price of X", "ZJ-E1 available?", "earrings under 300" ----
function parseProductQuery(rawMsg) {
  const idMatch = rawMsg.match(/\bZJ-[A-Za-z0-9-]+\b/i);
  const priceMatch = rawMsg.match(/(?:under|below|less than|up ?to)\s*₹?\s*(\d+)/i);
  return { id: idMatch ? idMatch[0].toUpperCase() : null, maxPrice: priceMatch ? Number(priceMatch[1]) : null };
}
function looksLikeProductQuery(raw) {
  return /\bprice\b|\bavailable\b|\bstock\b|\bunder\b|\bbelow\b|₹|\bzj-/i.test(raw);
}
const PRODUCT_STOPWORDS = new Set(['price', 'of', 'is', 'the', 'a', 'an', 'for', 'hai', 'kya', 'kitna', 'kitne', 'show', 'me', 'please', 'under', 'below', 'available']);
function searchProducts(products, tokens, query) {
  const avail = (products || []).filter(p => p.available !== false);
  if (query.id) {
    const hit = avail.find(p => String(p.id).toUpperCase() === query.id);
    return hit ? [hit] : [];
  }
  let pool = avail;
  if (query.maxPrice != null) pool = pool.filter(p => Number(p.price) <= query.maxPrice);
  const qTokens = tokens.filter(t => !PRODUCT_STOPWORDS.has(t));
  if (qTokens.length) {
    pool = pool.filter(p => {
      const hay = (String(p.name || '') + ' ' + String(p.category || '')).toLowerCase();
      return qTokens.some(t => hay.includes(t));
    });
  }
  return pool.slice(0, 3);
}

// ---- normalisation: lowercase, strip punctuation, longest-phrase synonym match ----
function normalize(raw, data) {
  const msg = String(raw || '').slice(0, 300).toLowerCase().trim();
  const clean = msg.replace(/[^\p{L}\p{N}\s₹-]/gu, ' ').replace(/\s+/g, ' ').trim();
  const syn = data.synonyms || {};
  const phrases = Object.keys(syn).sort((a, b) => b.length - a.length);
  let tag = null;
  const padded = ' ' + clean + ' ';
  for (const p of phrases) { if (padded.includes(' ' + p + ' ')) { tag = syn[p]; break; } }
  return { raw: msg, clean, tokens: tokenize(clean), tag };
}
function isUrgent(norm, data) {
  const padded = ' ' + norm.clean + ' ';
  return (data.urgent || []).some(w => padded.includes(' ' + String(w).toLowerCase().trim() + ' '));
}

// ---- order status: reuses orders-api.js's own auth handling ----
async function handleOrderStatus(state, norm) {
  if (!state.getUser()) return { type: 'login_required' };
  const res = await fetchMyOrders(state.payApi);
  if (!res.ok) return { type: 'text', text: res.message || "I couldn't fetch your orders right now. Please try again." };
  let orders = res.orders || [];
  const idMatch = norm.raw.match(/\bZJ-[A-Za-z0-9-]+\b/i);
  if (idMatch) {
    const hit = orders.find(o => String(o.orderId).toUpperCase() === idMatch[0].toUpperCase());
    return hit ? { type: 'orders', orders: [hit] } : { type: 'text', text: "I couldn't find that order on your account." };
  }
  if (!orders.length) return { type: 'text', text: "You don't have any orders yet." };
  return { type: 'orders', orders: orders.slice(0, 3) };
}

function handleOfferIntent(state) {
  const ctx = state.getContext();
  if (ctx && ctx.productId) {
    const p = (state.products || []).find(pp => pp.id === ctx.productId);
    if (p && p.bargain === true) return { type: 'offer-cta' };
  }
  const best = bestFaq(state, tokenize('offer bargain make an offer'), ['offer', 'bargain']);
  return best ? { type: 'faq', faq: best } : { type: 'text', text: 'You can make an offer on eligible products — look for the "Make an offer" button on the product page.' };
}

// ---- main message pipeline ----
async function handleMessage(state, raw, forcedTag) {
  const norm = normalize(raw, state.data);
  if (forcedTag) norm.tag = forcedTag;
  state.lastRaw = norm.raw;
  if (isUrgent(norm, state.data)) return { type: 'handoff-now' };

  const intent = (state.data.intents || []).find(i => i.id === norm.tag);
  if (intent) {
    if (intent.action === 'greeting') return { type: 'text', text: state.data.greeting };
    if (intent.action === 'thanks') return { type: 'thanks' };
    if (intent.action === 'handoff') return { type: 'handoff-now' };
    if (intent.action === 'order_status') return await handleOrderStatus(state, norm);
    if (intent.action === 'offer') return handleOfferIntent(state);
    if (intent.action === 'faq') {
      const direct = intent.faqId && (state.faqs.faqs || []).find(f => f.id === intent.faqId);
      if (direct) return { type: 'faq', faq: direct };
      const best = bestFaq(state, norm.tokens, intent.keywords);
      if (best) return { type: 'faq', faq: best };
    }
  }

  const pq = parseProductQuery(norm.raw);
  if (pq.id || pq.maxPrice != null || looksLikeProductQuery(norm.raw)) {
    const results = searchProducts(state.products, norm.tokens, pq);
    if (results.length) return { type: 'products', products: results };
  }

  const generic = bestFaq(state, norm.tokens, []);
  if (generic) return { type: 'faq', faq: generic };

  if (norm.tokens.length) {
    const byName = searchProducts(state.products, norm.tokens, { id: null, maxPrice: null });
    if (byName.length) return { type: 'products', products: byName };
  }

  return { type: 'fallback' };
}

// ---- WhatsApp handoff ----
function buildWhatsAppLink(state) {
  const digits = String((state.C && state.C.whatsapp) || '').replace(/\D/g, '');
  const head = [];
  head.push('Hi Zayumi Jewels, I need help.');
  const u = state.getUser(); if (u && u.displayName) head.push('Name: ' + u.displayName);
  const ctx = state.getContext() || {};
  if (ctx.orderId) head.push('Order ID: ' + ctx.orderId);
  if (ctx.productId) {
    const p = (state.products || []).find(pp => pp.id === ctx.productId);
    if (p) head.push('Page: ' + p.name);
  }
  const fixedPart = head.join('\n') + '\nChat so far:\n';

  let hist = state.history.slice(-8).map(m => (m.role === 'user' ? 'Me: ' : 'Bot: ') + clamp(m.text || '', 160));
  while (hist.length && encodeURIComponent(fixedPart + hist.join('\n')).length > 1800) {
    hist.shift();
    if (hist.length) hist[0] = '...\n' + hist[0];
  }
  const body = fixedPart + (hist.length ? hist.join('\n') : '...');

  if (!digits) return { url: null, email: (state.C && state.C.email) || '' };
  return { url: 'https://wa.me/' + digits + '?text=' + encodeURIComponent(body) };
}

// ---- sessionStorage persistence (cleared when the tab closes) ----
function loadHistory() {
  try { const raw = sessionStorage.getItem(SESSION_KEY); return raw ? JSON.parse(raw) : []; }
  catch (_) { return []; }
}
function saveHistory(h) {
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(h)); } catch (_) { /* storage full/blocked — chat still works, just won't persist */ }
}

function trapFocus(e, container) {
  const list = container.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
  if (!list.length) return;
  const first = list[0], last = list[list.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

// =======================================================================
// Button + panel
// =======================================================================
export function mountHelpButton(opts) {
  if (window.__zjAsst) { window.__zjAsst.open(); return window.__zjAsst; }

  const state = {
    C: opts.C || {}, products: opts.products || [], faqs: opts.faqs || { faqs: [] }, pages: opts.pages || {},
    getUser: opts.getUser || (() => opts.user || null), payApi: opts.payApi, getToken: opts.getToken,
    money: opts.money || (n => '₹' + Number(n || 0).toLocaleString('en-IN')),
    go: opts.go || (h => { location.hash = h; }),
    getContext: opts.getContext || (() => ({ page: location.hash, productId: null, orderId: null })),
    data: null, history: loadHistory(), open: false, lastRaw: ''
  };

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'zj-asst-btn';
  btn.setAttribute('aria-label', 'Help');
  btn.textContent = '💬';
  document.body.appendChild(btn);

  const overlay = document.createElement('div');
  overlay.className = 'zj-asst-overlay';
  overlay.hidden = true;
  overlay.innerHTML = `
    <div class="zj-asst-panel" role="dialog" aria-modal="true" aria-label="Help assistant">
      <div class="zj-asst-head"><span>Zayumi Help</span><button type="button" class="zj-asst-x" aria-label="Close">&times;</button></div>
      <div class="zj-asst-msgs" aria-live="polite"></div>
      <div class="zj-asst-chips"></div>
      <form class="zj-asst-input">
        <input type="text" maxlength="300" placeholder="Type your question…" autocomplete="off">
        <button type="submit" aria-label="Send">➤</button>
      </form>
    </div>`;
  document.body.appendChild(overlay);

  const msgsEl = overlay.querySelector('.zj-asst-msgs');
  const chipsEl = overlay.querySelector('.zj-asst-chips');
  const form = overlay.querySelector('.zj-asst-input');
  const input = form.querySelector('input');

  // Delegated click handling inside the message list so buttons rendered
  // from replayed history (on reopen) work without re-wiring each one.
  msgsEl.addEventListener('click', e => {
    const v = e.target.closest('.zj-asst-view');
    if (v) { closePanel(); state.go('#/p/' + v.dataset.id); }
  });

  function routeHidden() {
    const page = (state.getContext().page || location.hash || '');
    return HIDE_ON_PREFIXES.some(h => page.indexOf(h) === 0);
  }
  function syncButtonVisibility() {
    const hidden = routeHidden();
    btn.style.display = hidden ? 'none' : '';
    if (hidden && state.open) closePanel();
  }
  window.addEventListener('hashchange', syncButtonVisibility);
  syncButtonVisibility();

  function onKeydown(e) {
    if (e.key === 'Escape') { closePanel(); return; }
    if (e.key === 'Tab') trapFocus(e, overlay);
  }
  function openPanel() {
    state.open = true;
    overlay.hidden = false;
    document.addEventListener('keydown', onKeydown);
    ensureData().then(renderAll);
    setTimeout(() => input.focus(), 30);
  }
  function closePanel() {
    state.open = false;
    overlay.hidden = true;
    document.removeEventListener('keydown', onKeydown);
    btn.focus();
  }
  btn.addEventListener('click', () => { if (state.open) closePanel(); else openPanel(); });
  overlay.querySelector('.zj-asst-x').addEventListener('click', closePanel);
  overlay.addEventListener('click', e => { if (e.target === overlay) closePanel(); });

  async function ensureData() { if (!state.data) state.data = await loadAssistantData(); }

  function appendBubble(role, html) {
    const d = document.createElement('div');
    d.className = 'zj-asst-msg zj-asst-msg--' + role;
    d.innerHTML = html;
    msgsEl.appendChild(d);
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }
  function pushMessage(role, text, save, htmlOverride) {
    if (save === undefined) save = true;
    appendBubble(role, htmlOverride || esc(text));
    if (save) {
      state.history.push({ role, text: text || '', html: htmlOverride || null, ts: Date.now() });
      if (state.history.length > MAX_HISTORY) state.history = state.history.slice(-MAX_HISTORY);
      saveHistory(state.history);
    }
  }
  function renderChips(chips) {
    chipsEl.innerHTML = '';
    (chips || []).forEach(c => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'zj-asst-chip'; b.textContent = c.label;
      b.addEventListener('click', () => {
        pushMessage('user', c.label);
        if (c.tag === 'handoff') return showHandoff("Let's connect you with our team.");
        handleAndRender(c.label, c.tag);
      });
      chipsEl.appendChild(b);
    });
  }
  function renderAll() {
    msgsEl.innerHTML = '';
    if (!state.history.length) pushMessage('bot', state.data.greeting, false);
    else state.history.forEach(m => appendBubble(m.role, m.html || esc(m.text)));
    renderChips(state.data.chips);
  }

  function afterAnswerChips() {
    chipsEl.innerHTML = '';
    const yes = document.createElement('button');
    yes.type = 'button'; yes.className = 'zj-asst-chip'; yes.textContent = 'Yes, thanks';
    const no = document.createElement('button');
    no.type = 'button'; no.className = 'zj-asst-chip zj-asst-chip--no'; no.textContent = 'No, I need help';
    yes.addEventListener('click', () => { pushMessage('bot', 'Glad I could help! Anything else?'); renderChips(state.data.chips); });
    no.addEventListener('click', () => showHandoff("No problem — let's connect you with our team."));
    chipsEl.appendChild(yes); chipsEl.appendChild(no);
  }

  let fallbackStreak = 0;

  function showHandoff(introText) {
    pushMessage('bot', introText + ' Your chat will be attached so our team does not ask you again.');
    const link = buildWhatsAppLink(state);
    chipsEl.innerHTML = '';
    if (link.url) {
      const a = document.createElement('a');
      a.href = link.url; a.target = '_blank'; a.rel = 'noopener';
      a.className = 'zj-asst-chip zj-asst-chip--primary'; a.textContent = 'Open WhatsApp';
      chipsEl.appendChild(a);
    } else if (link.email) {
      pushMessage('bot', 'Please email us at ' + link.email, false);
    }
  }

  function renderResult(res) {
    chipsEl.innerHTML = '';
    if (res.type === 'handoff-now') { fallbackStreak = 0; showHandoff("I think it's best our team helps you directly."); return; }
    if (res.type === 'thanks') { pushMessage('bot', "You're welcome! Anything else?"); renderChips(state.data.chips); return; }
    if (res.type === 'text') { pushMessage('bot', res.text); fallbackStreak = 0; afterAnswerChips(); return; }
    if (res.type === 'login_required') {
      pushMessage('bot', 'Please log in to see your orders.');
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'zj-asst-chip'; b.textContent = 'Log in';
      b.addEventListener('click', () => { closePanel(); state.go('#/account'); });
      chipsEl.appendChild(b);
      return;
    }
    if (res.type === 'orders') {
      const html = res.orders.map(o => `<div class="zj-asst-order"><b>${esc(o.orderId)}</b> — ${esc(o.status || 'new')}<br><span>${esc(new Date((o.createdTs || 0) * 1000).toLocaleDateString('en-IN'))}</span> · ${esc(state.money(o.total))}${o.balanceDue ? ' · Balance ' + esc(state.money(o.balanceDue)) : ''}</div>`).join('');
      pushMessage('bot', 'Here are your recent orders.', true, html);
      fallbackStreak = 0; afterAnswerChips();
      return;
    }
    if (res.type === 'products') {
      const html = res.products.map(p => `<div class="zj-asst-prod"><b>${esc(p.name)}</b> — ${esc(state.money(p.price))} <span class="${Number(p.stock) > 0 ? 'zj-asst-instock' : 'zj-asst-oos'}">${Number(p.stock) > 0 ? 'In stock' : 'Out of stock'}</span><button type="button" class="zj-asst-view" data-id="${esc(p.id)}">View</button></div>`).join('');
      pushMessage('bot', 'Here\u2019s what I found.', true, html);
      fallbackStreak = 0; afterAnswerChips();
      return;
    }
    if (res.type === 'offer-cta') {
      pushMessage('bot', 'You can make an offer on this item! Tap below to open the offer box.');
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'zj-asst-chip'; b.textContent = 'Make an offer';
      b.addEventListener('click', () => {
        closePanel();
        const mko = document.querySelector('#mko');
        if (mko) mko.click();
      });
      chipsEl.appendChild(b);
      return;
    }
    if (res.type === 'faq') {
      const text = fillPlaceholders(res.faq.a, state.C, state.money);
      const html = renderSafeText(text);
      pushMessage('bot', text, true, html);
      fallbackStreak = 0;
      afterAnswerChips();
      return;
    }
    // fallback
    fallbackStreak++;
    if (fallbackStreak >= 2) { showHandoff("I'm not fully sure — let's get you to our team."); return; }
    pushMessage('bot', "I'm not sure I understood that. Here are a few things I can help with, or you can reach our team directly.");
    const close3 = closestFaqs(state, tokenize(state.lastRaw), 3).map(f => ({ label: f.q }));
    renderChips(close3.concat([{ label: 'Talk on WhatsApp', tag: 'handoff' }]));
  }

  async function handleAndRender(raw, forcedTag) {
    await ensureData();
    const res = await handleMessage(state, raw, forcedTag);
    renderResult(res);
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    const v = input.value.trim();
    if (!v) return;
    input.value = '';
    pushMessage('user', v);
    handleAndRender(v);
  });

  const controller = { open: openPanel, close: closePanel };
  window.__zjAsst = controller;
  openPanel();
  return controller;
}

export function initAssistant(opts) {
  return mountHelpButton(opts);
}
