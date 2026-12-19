// Js/offers-ui.js
// "Make an offer" (bargaining) customer UI. NEW FILE.
// Does not import or touch Js/app.js, Js/account-ui.js's existing code
// (only the one approved new link is added there separately), or
// firestore.rules. Talks only to the offer_* endpoints on the payment API,
// using the same Bearer-token pattern as the rest of the customer side.
//
// Exports:
//   openOfferDialog({ product, variant, payApi, onAccepted }) -> { close() }
//   renderMyOffers(container, payApi, { onBack })
//   getActiveOffer(payApi, productId) -> offer | null

import { getCurrentCustomer } from './customer-auth.js';

// ---- small local helpers (self-contained, no cross-module CSS/DOM deps) ----
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
function money(n) { return '₹' + Number(n || 0).toLocaleString('en-IN'); }
function nowTs() { return Math.floor(Date.now() / 1000); }

const ERR_MAP = {
  login_required: 'Please log in to make an offer.',
  bargain_not_available: 'This item is not available for bargaining right now.',
  price_invalid: 'Please enter a valid offer amount.',
  out_of_stock: 'Sorry, this item is out of stock.',
  active_offer_exists: 'You already have an active offer on this item.',
  daily_limit: "You've reached today's limit of 3 offers. Please try again tomorrow.",
  offer_not_pending: 'This offer has already been answered.',
  offer_invalid: 'This offer is no longer valid.',
  offer_expired: 'This offer has expired.',
  offer_no_coupon: 'An offer price cannot be combined with a coupon.',
  network: 'Network problem. Please check your connection and try again.'
};
function friendly(res) {
  return ERR_MAP[res.error] || res.message || 'Something went wrong. Please try again.';
}

// ---- API calls (Bearer = Firebase ID token, same pattern as My Orders) ----
async function authHeader() {
  const user = await getCurrentCustomer();
  if (!user) return null;
  return { Authorization: 'Bearer ' + await user.getIdToken() };
}
async function call(payApi, path, body) {
  const h = await authHeader();
  if (!h) return { ok: false, error: 'login_required', message: 'Please log in to continue.' };
  const u = String(payApi || '').replace(/\/$/, '');
  if (!u) return { ok: false, error: 'server_misconfigured', message: 'Offers service is not set up yet.' };
  let r;
  try {
    r = await fetch(u + '/v1/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...h },
      body: JSON.stringify(body || {})
    });
  } catch {
    return { ok: false, error: 'network', message: 'Network problem. Please check your connection and try again.' };
  }
  let d = {};
  try { d = await r.json(); } catch (_) { /* falls through to generic error below */ }
  if (!r.ok || d.ok === false) {
    return { ok: false, error: d.error || 'server_error', message: d.message || 'Something went wrong. Please try again.' };
  }
  return d;
}

// Finds this customer's current non-final offer for a product (pending,
// countered, or accepted-and-not-expired), re-checked via offer_get so an
// offer_list entry that has since expired is never shown as still live.
async function findActiveOffer(payApi, productId) {
  const res = await call(payApi, 'offer_list', {});
  if (!res.ok) return null;
  const match = (res.offers || []).find(o => o.productId === productId && ['pending', 'countered', 'accepted'].includes(o.status));
  if (!match) return null;
  const fresh = await call(payApi, 'offer_get', { offerId: match.offerId });
  return fresh.ok ? fresh.offer : match;
}

export async function getActiveOffer(payApi, productId) {
  const o = await findActiveOffer(payApi, productId);
  if (o && o.status === 'accepted' && o.validUntilTs && o.validUntilTs > nowTs()) return o;
  return null;
}

// =======================================================================
// OFFER DIALOG
// =======================================================================
export function openOfferDialog({ product, variant, payApi, onAccepted }) {
  const overlay = document.createElement('div');
  overlay.className = 'zj-off-overlay';
  overlay.innerHTML = `
    <div class="zj-off-sheet" role="dialog" aria-modal="true" aria-label="Make an offer">
      <button type="button" class="zj-off-close" aria-label="Close">&times;</button>
      <div class="zj-off-body"><p class="zj-off-muted">Loading…</p></div>
    </div>`;
  document.body.appendChild(overlay);
  const body = overlay.querySelector('.zj-off-body');
  let pollTimer = null, countdownTimer = null, closed = false;

  function stopTimers() {
    if (pollTimer) clearInterval(pollTimer);
    if (countdownTimer) clearInterval(countdownTimer);
    pollTimer = countdownTimer = null;
  }
  function close() {
    if (closed) return;
    closed = true;
    stopTimers();
    overlay.remove();
  }
  overlay.querySelector('.zj-off-close').addEventListener('click', close);
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

  function countdownBlock(label, untilTs) {
    return `<p class="zj-off-countdown" data-until="${untilTs}">${esc(label)}: <span data-cd>—</span></p>`;
  }
  function startCountdown(onZero) {
    const wrap = body.querySelector('[data-until]'), el = body.querySelector('[data-cd]');
    if (!wrap || !el) return;
    const until = Number(wrap.dataset.until);
    const tick = () => {
      const left = until - nowTs();
      if (left <= 0) { el.textContent = '0:00'; clearInterval(countdownTimer); countdownTimer = null; onZero && onZero(); return; }
      el.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
    };
    tick();
    countdownTimer = setInterval(tick, 1000);
  }

  function showLoggedOut() {
    stopTimers();
    body.innerHTML = `<p class="zj-off-msg">Please log in to make an offer.</p><button type="button" class="zj-off-btn" data-login>Log in</button>`;
    body.querySelector('[data-login]').addEventListener('click', () => { close(); location.hash = '#/login'; });
  }

  function showForm(errorMsg) {
    stopTimers();
    body.innerHTML = `
      <p class="zj-off-list">List price: <b>${money(product.price)}</b></p>
      <form class="zj-off-form" data-f>
        <label>Your offer (₹)
          <input type="number" inputmode="numeric" pattern="[0-9]*" name="price" min="1" step="1" required autofocus>
        </label>
        ${errorMsg ? `<p class="zj-off-err">${esc(errorMsg)}</p>` : ''}
        <button type="submit" class="zj-off-btn">Submit Offer</button>
      </form>`;
    const form = body.querySelector('[data-f]');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const raw = form.price.value.trim();
      if (!/^\d+$/.test(raw)) return showForm('Please enter a valid whole number.');
      const price = parseInt(raw, 10);
      if (price <= 0) return showForm('Please enter a valid whole number.');
      if (price >= Number(product.price)) return showForm('Your offer must be less than the list price.');
      const btn = form.querySelector('button');
      btn.disabled = true;
      const res = await call(payApi, 'offer_create', { productId: product.id, variant: variant || '', price });
      if (!res.ok) {
        if (res.error === 'login_required') return showLoggedOut();
        return showForm(friendly(res));
      }
      renderOffer(res.offer);
    });
  }

  function renderOffer(offer) {
    stopTimers();
    if (offer.status === 'accepted') {
      const price = offer.finalPrice || offer.offerPrice;
      body.innerHTML = `<p class="zj-off-big">Offer accepted: ${money(price)}</p>${countdownBlock('Valid for', offer.validUntilTs)}<button type="button" class="zj-off-btn" data-add>Add to cart at ${money(price)}</button>`;
      startCountdown(() => renderOffer({ ...offer, status: 'expired' }));
      body.querySelector('[data-add]').addEventListener('click', e => {
        e.currentTarget.disabled = true;
        onAccepted && onAccepted(offer);
        close();
      });
    } else if (offer.status === 'rejected') {
      body.innerHTML = `<p class="zj-off-msg">That is too low for this piece. Try a higher offer.</p><button type="button" class="zj-off-btn" data-retry>Try Again</button>`;
      body.querySelector('[data-retry]').addEventListener('click', () => showForm());
    } else if (offer.status === 'pending') {
      body.innerHTML = `<p class="zj-off-msg">Waiting for the seller…</p>${countdownBlock('Time left', offer.pendingUntilTs)}<p class="zj-off-muted">We'll update this automatically — you can close this and come back anytime.</p>`;
      startCountdown(() => renderOffer({ ...offer, status: 'expired' }));
      pollTimer = setInterval(async () => {
        const res = await call(payApi, 'offer_get', { offerId: offer.offerId });
        if (!res.ok) return; // transient hiccup — keep polling silently
        if (res.offer.status !== 'pending') renderOffer(res.offer);
      }, 4000);
    } else if (offer.status === 'countered') {
      body.innerHTML = `
        <p class="zj-off-msg">Seller counter-offer: <b>${money(offer.counterPrice)}</b></p>
        <div class="zj-off-row">
          <button type="button" class="zj-off-btn" data-accept>Accept ${money(offer.counterPrice)}</button>
          <button type="button" class="zj-off-btn zj-off-btn--outline" data-decline>No thanks</button>
        </div>
        <p class="zj-off-err" data-err hidden></p>`;
      const errEl = body.querySelector('[data-err]');
      body.querySelector('[data-accept]').addEventListener('click', async e => {
        e.currentTarget.disabled = true;
        const res = await call(payApi, 'offer_respond', { offerId: offer.offerId, action: 'accept' });
        if (!res.ok) { errEl.hidden = false; errEl.textContent = friendly(res); e.currentTarget.disabled = false; return; }
        renderOffer(res.offer);
      });
      body.querySelector('[data-decline]').addEventListener('click', async e => {
        e.currentTarget.disabled = true;
        const res = await call(payApi, 'offer_respond', { offerId: offer.offerId, action: 'decline' });
        if (!res.ok) { errEl.hidden = false; errEl.textContent = friendly(res); e.currentTarget.disabled = false; return; }
        showForm();
      });
    } else if (offer.status === 'expired') {
      body.innerHTML = `<p class="zj-off-msg">The seller did not answer in time.</p><button type="button" class="zj-off-btn" data-retry>Try Again</button>`;
      body.querySelector('[data-retry]').addEventListener('click', () => showForm());
    } else {
      // used / cancelled / anything unrecognised -> safe fallback to a fresh form
      showForm();
    }
  }

  (async () => {
    const user = await getCurrentCustomer();
    if (!user) return showLoggedOut();
    const existing = await findActiveOffer(payApi, product.id);
    if (existing) return renderOffer(existing);
    showForm();
  })();

  return { close };
}

// =======================================================================
// MY OFFERS (list)
// =======================================================================
const OFFER_STATUS_LABEL = { pending: 'Pending', accepted: 'Accepted', rejected: 'Rejected', countered: 'Countered', expired: 'Expired', used: 'Used', cancelled: 'Cancelled' };
function offerStatusLabel(s) { return OFFER_STATUS_LABEL[s] || s || ''; }

function timeLeftStr(untilTs) {
  if (!untilTs) return '';
  const left = untilTs - nowTs();
  if (left <= 0) return 'Expired';
  const m = Math.floor(left / 60);
  return (m < 1 ? 'Less than a minute' : m + ' min') + ' left';
}

function offerCardHTML(o) {
  const untilTs = o.status === 'pending' ? o.pendingUntilTs : (o.status === 'accepted' ? o.validUntilTs : null);
  return `
    <div class="zj-off-card">
      <div class="zj-off-card-top">
        <span class="zj-off-pname">${esc(o.productName)}${o.variant ? ' (' + esc(o.variant) + ')' : ''}</span>
        <span class="zj-off-badge zj-off-badge--${esc(o.status)}">${esc(offerStatusLabel(o.status))}</span>
      </div>
      <p class="zj-off-price">Your offer: ${money(o.offerPrice)}${o.status === 'countered' ? ' · Seller: ' + money(o.counterPrice) : ''}</p>
      ${untilTs ? `<p class="zj-off-time">${esc(timeLeftStr(untilTs))}</p>` : ''}
      <a href="#/p/${encodeURIComponent(o.productId)}" class="zj-off-link">View product</a>
    </div>`;
}

export function renderMyOffers(container, payApi, { onBack } = {}) {
  container.innerHTML = `
    <div class="zj-off-page">
      <h2 class="zj-off-title">My Offers</h2>
      <div data-body><p class="zj-off-muted">Loading…</p></div>
      <p class="zj-off-back"><a href="#" data-go="back">Back to My Account</a></p>
    </div>`;
  const body = container.querySelector('[data-body]');
  container.querySelector('[data-go="back"]').addEventListener('click', e => { e.preventDefault(); onBack && onBack(); });

  (async () => {
    const res = await call(payApi, 'offer_list', {});
    if (!res.ok) {
      body.innerHTML = `<p class="zj-off-err">${esc(friendly(res))}</p>`;
      return;
    }
    const offers = res.offers || [];
    if (!offers.length) {
      body.innerHTML = '<p class="zj-off-muted">No offers yet.</p>';
      return;
    }
    body.innerHTML = offers.map(offerCardHTML).join('');
  })();
}
