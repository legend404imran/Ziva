// js/orders-api.js
// Phase 2 — My Orders. Talks ONLY to the two read-only customer-order
// endpoints on the payment API (v1/my_orders, v1/my_order). NEW FILE.
// Does not touch customer-auth.js, account-ui.js's existing exports, or
// any checkout/payment code in app.js.

import { getCurrentCustomer } from './customer-auth.js';

async function authHeader() {
  const user = await getCurrentCustomer();
  if (!user) return null;
  return { Authorization: 'Bearer ' + await user.getIdToken() };
}

async function call(payApi, path, body) {
  const h = await authHeader();
  if (!h) return { ok: false, error: 'login_required', message: 'Please log in again.' };
  const u = String(payApi || '').replace(/\/$/, '');
  if (!u) return { ok: false, error: 'server_misconfigured', message: 'Orders service is not set up yet.' };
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
  try { d = await r.json(); } catch (_) { /* non-JSON response falls through to the generic error below */ }
  if (!r.ok || d.ok === false) {
    return { ok: false, error: d.error || 'server_error', message: d.message || 'Something went wrong. Please try again.' };
  }
  return d;
}

// Small in-memory cache so My Orders opens instantly; fresh data is fetched in the background.
let LC = null; const OC = {};
export const cachedOrders = () => LC;
export const cachedOrder = id => OC[id] || null;
export const clearOrderCache = () => { LC = null; for (const k in OC) delete OC[k]; };
export const prefetchMyOrders = payApi => { fetchMyOrders(payApi).catch(() => {}); };

export async function fetchMyOrders(payApi) {
  const r = await call(payApi, 'my_orders', {});
  if (r && r.ok) LC = r;
  return r;
}

export async function fetchMyOrder(payApi, orderId) {
  const r = await call(payApi, 'my_order', { orderId });
  if (r && r.ok) OC[orderId] = r;
  return r;
}

export async function fetchMyPayments(payApi) {
  return call(payApi, 'my_payments', {});
}
