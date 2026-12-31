// js/account-ui.js
// Phase 2 — Customer account UI (Register, Login, Logout, Forgot Password,
// email verification, profile load/create-on-session).
//
// NEW FILE. Does not modify js/app.js, js/admin.js, js/customer-auth.js,
// js/firebase.js, or firestore.rules. customer-auth.js is imported and
// used exactly as written in Phase 1 — no changes to it were needed.
//
// This module is router-agnostic: it only knows how to render into a
// container element you give it. Wiring it into app.js's hash router and
// the header nav is the one remaining step — see the integration notes
// sent alongside this file.

import {
  registerCustomer,
  loginCustomer,
  loginWithGoogle,
  logoutCustomer,
  sendPasswordReset,
  resendVerificationEmail,
  ensureCustomerProfile,
  onCustomerAuthChange,
  getCurrentCustomer,
  getCustomerProfile,
  updateCustomerProfile,
  addAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress
} from './customer-auth.js';
import { fetchMyOrders, fetchMyOrder, cachedOrders, cachedOrder, fetchMyPayments } from './orders-api.js';

// ---- tiny local helpers (self-contained — no dependency on app.js internals) ----
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Same shape as the storefront's existing checkout phone validation
// (section 4.1 of the handover) — kept optional here since phone is not
// required for account creation.
const PHONE_RE = /^(\+?91)?[6-9]\d{9}$/;

// Replacement request (no refunds): opens WhatsApp with the Order ID filled in.
const REPLACE_WA = '6282298431688';
function replacementHTML(o) {
  const msg = 'Hi Zayumi Jewels, I want to request a replacement.\nOrder ID: ' + o.orderId + '\nProblem: (damaged / wrong item / missing item)\nI am sending my unboxing video now.';
  const url = 'https://wa.me/' + REPLACE_WA + '?text=' + encodeURIComponent(msg);
  return `
      <h3 class="zj-ord-subhead">Problem with your order?</h3>
      <p class="zj-ord-addr">We offer replacement (no refund) for damaged, wrong or missing items. Request within <b>48 hours</b> of delivery and send your <b>unboxing video</b> (parcel seal, label and Order ID visible, one continuous video).</p>
      <a class="btn" style="display:block;text-align:center" href="${url}" target="_blank" rel="noopener">Request replacement on WhatsApp</a>`;
}

function statusBox(el, msg, kind) {
  // kind: 'error' | 'success' | 'info'
  el.textContent = msg;
  el.className = 'zj-acc-status zj-acc-status--' + (kind || 'info');
  el.hidden = !msg;
}

// Custom branded confirm popup — replaces the native browser confirm()
// dialog, which always looks like generic unstyled browser chrome.
function showConfirmModal(message, { confirmLabel = 'Confirm', cancelLabel = 'Cancel' } = {}) {
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'zj-acc-modal-overlay';
    overlay.innerHTML = `
      <div class="zj-acc-modal" role="dialog" aria-modal="true">
        <p class="zj-acc-modal-msg">${esc(message)}</p>
        <div class="zj-acc-modal-actions">
          <button type="button" class="zj-acc-btn zj-acc-btn--outline" data-cancel>${esc(cancelLabel)}</button>
          <button type="button" class="zj-acc-btn" data-confirm>${esc(confirmLabel)}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const cleanup = result => { overlay.remove(); resolve(result); };
    overlay.querySelector('[data-cancel]').addEventListener('click', () => cleanup(false));
    overlay.querySelector('[data-confirm]').addEventListener('click', () => cleanup(true));
    overlay.addEventListener('click', e => { if (e.target === overlay) cleanup(false); });
  });
}

function setBusy(form, busy) {
  form.querySelectorAll('button[type="submit"]').forEach(b => {
    b.disabled = busy;
    b.dataset.label = b.dataset.label || b.textContent;
    b.textContent = busy ? 'Please wait…' : b.dataset.label;
  });
}

// =======================================================================
// REGISTER
// =======================================================================
const G_SVG = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>';
const EYE = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19C5.6 19 2 12 2 12a18.6 18.6 0 0 1 5.1-5.9M9.9 5.2A9.7 9.7 0 0 1 12 5c6.4 0 10 7 10 7a18.5 18.5 0 0 1-2.2 3.2M1 1l22 22"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
const googleBlock = (label) => `<button type="button" class="zj-acc-g" data-go="google">${G_SVG}<span>${label}</span></button><div class="zj-acc-or"><span>or</span></div>`;

// Eye icon to show / hide the password on every password box inside `root`.
function addEyes(root) {
  root.querySelectorAll('input[type="password"]').forEach(inp => {
    const wrap = document.createElement('span');
    wrap.className = 'zj-pw';
    inp.replaceWith(wrap);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Show password');
    btn.innerHTML = EYE;
    btn.addEventListener('click', () => {
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      btn.innerHTML = show ? EYE_OFF : EYE;
      btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });
    wrap.append(inp, btn);
  });
}

function wireGoogle(container, status, onSuccess) {
  const gb = container.querySelector('[data-go="google"]');
  gb.addEventListener('click', async () => {
    gb.disabled = true;
    statusBox(status, '', null);
    const res = await loginWithGoogle();
    gb.disabled = false;
    if (res.ok && res.redirecting) return;
    if (!res.ok) { if (!res.cancelled) statusBox(status, res.error, 'error'); return; }
    onSuccess && onSuccess(res.user);
  });
}

export function renderRegister(container, { onSuccess, onGoToLogin } = {}) {
  container.innerHTML = `
    <div class="zj-acc-card">
      <h2 class="zj-acc-title">Create your Zayumi account</h2>
      <p class="zj-acc-sub">Optional — you can always checkout as a guest too.</p>
      ${googleBlock('Sign up with Google')}
      <form class="zj-acc-form" data-f="register">
        <label>Full name
          <input type="text" name="name" autocomplete="name" maxlength="100" required>
        </label>
        <label>Email
          <input type="email" name="email" autocomplete="email" maxlength="150" required>
        </label>
        <label>Password (at least 6 characters)
          <input type="password" name="password" autocomplete="new-password" minlength="6" required>
        </label>
        <div class="zj-acc-status" hidden></div>
        <button type="submit" class="zj-acc-btn">Create account</button>
      </form>
      <p class="zj-acc-switch">Already have an account? <a href="#" data-go="login">Log in</a></p>
    </div>`;

  const form = container.querySelector('[data-f="register"]');
  const status = form.querySelector('.zj-acc-status');
  addEyes(form);
  wireGoogle(container, status, onSuccess);

  container.querySelector('[data-go="login"]').addEventListener('click', e => {
    e.preventDefault();
    onGoToLogin && onGoToLogin();
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = fd.get('name').trim();
    const email = fd.get('email').trim();
    const phone = '';
    const password = fd.get('password');

    if (!name) return statusBox(status, 'Please enter your name.', 'error');
    if (!EMAIL_RE.test(email)) return statusBox(status, 'Please enter a valid email address.', 'error');
    if (password.length < 6) return statusBox(status, 'Password should be at least 6 characters.', 'error');

    setBusy(form, true);
    statusBox(status, '', null);
    const res = await registerCustomer({ name, email, phone, password });
    setBusy(form, false);

    if (!res.ok) {
      return statusBox(status, res.error, 'error');
    }

    let msg = 'Account created! Please check your email to verify your address.';
    if (res.warnings && res.warnings.length) msg += ' ' + res.warnings.join(' ');
    statusBox(status, msg, res.warnings.length ? 'info' : 'success');
    onSuccess && onSuccess(res.user);
  });
}

// =======================================================================
// LOGIN
// =======================================================================
export function renderLogin(container, { onSuccess, onGoToRegister, onGoToForgot } = {}) {
  container.innerHTML = `
    <div class="zj-acc-card">
      <h2 class="zj-acc-title">Log in to your account</h2>
      ${googleBlock('Continue with Google')}
      <form class="zj-acc-form" data-f="login">
        <label>Email
          <input type="email" name="email" autocomplete="email" required>
        </label>
        <label>Password
          <input type="password" name="password" autocomplete="current-password" required>
        </label>
        <div class="zj-acc-status" hidden></div>
        <button type="submit" class="zj-acc-btn">Log in</button>
      </form>
      <p class="zj-acc-switch"><a href="#" data-go="forgot">Forgot password?</a></p>
      <p class="zj-acc-switch">New to Zayumi? <a href="#" data-go="register">Create an account</a></p>
      <p class="zj-acc-switch zj-acc-muted">You can also <a href="#" data-go="guest">continue as guest</a> at checkout.</p>
    </div>`;

  const form = container.querySelector('[data-f="login"]');
  const status = form.querySelector('.zj-acc-status');
  addEyes(form);
  wireGoogle(container, status, onSuccess);

  container.querySelector('[data-go="forgot"]').addEventListener('click', e => { e.preventDefault(); onGoToForgot && onGoToForgot(); });
  container.querySelector('[data-go="register"]').addEventListener('click', e => { e.preventDefault(); onGoToRegister && onGoToRegister(); });
  container.querySelector('[data-go="guest"]').addEventListener('click', e => { e.preventDefault(); location.hash = '#/checkout'; });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(form);
    const email = fd.get('email').trim();
    const password = fd.get('password');
    if (!email || !password) return statusBox(status, 'Please enter both email and password.', 'error');

    setBusy(form, true);
    statusBox(status, '', null);
    const res = await loginCustomer({ email, password });
    setBusy(form, false);

    if (!res.ok) return statusBox(status, res.error, 'error'); // covers wrong-password case
    statusBox(status, 'Logged in successfully.', 'success');
    onSuccess && onSuccess(res.user);
  });
}

// =======================================================================
// FORGOT PASSWORD
// =======================================================================
export function renderForgotPassword(container, { onGoToLogin } = {}) {
  container.innerHTML = `
    <div class="zj-acc-card">
      <h2 class="zj-acc-title">Reset your password</h2>
      <p class="zj-acc-sub">Enter your account email and we'll send you a reset link.</p>
      <form class="zj-acc-form" data-f="forgot">
        <label>Email
          <input type="email" name="email" autocomplete="email" required>
        </label>
        <div class="zj-acc-status" hidden></div>
        <button type="submit" class="zj-acc-btn">Send reset link</button>
      </form>
      <p class="zj-acc-switch"><a href="#" data-go="login">Back to login</a></p>
    </div>`;

  const form = container.querySelector('[data-f="forgot"]');
  const status = form.querySelector('.zj-acc-status');
  container.querySelector('[data-go="login"]').addEventListener('click', e => { e.preventDefault(); onGoToLogin && onGoToLogin(); });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const email = new FormData(form).get('email').trim();
    if (!EMAIL_RE.test(email)) return statusBox(status, 'Please enter a valid email address.', 'error');

    setBusy(form, true);
    statusBox(status, '', null);
    const res = await sendPasswordReset({ email });
    setBusy(form, false);
    // Note: customer-auth.js currently surfaces Firebase's raw
    // "No account found with this email" message as-is (not changed here,
    // per the no-unnecessary-change instruction). If you'd prefer a
    // generic message to avoid confirming which emails have accounts,
    // that's a one-line change in customer-auth.js's friendlyError map —
    // flagging it as a future hardening option, not applied.
    if (!res.ok) return statusBox(status, res.error, 'error');
    statusBox(status, 'Reset link sent. Please check your inbox (and spam folder).', 'success');
  });
}

// =======================================================================
// ACCOUNT HOME (logged-in view: verification banner + logout)
// =======================================================================
export function renderAccountHome(container, user, { onLoggedOut, onContinue, onEditProfile, onManageAddresses, onManageOrders, onManageOffers, onManagePayments, onInstall } = {}) {
  const verified = !!user.emailVerified;
  const initial = esc(((user.displayName || user.email || '?').trim().charAt(0) || '?').toUpperCase());
  container.innerHTML = `
    <div class="zj-acc-card">
      <div class="zj-acc-avatar">${initial}</div>
      <h2 class="zj-acc-title">My Account</h2>
      <div class="zj-acc-fields">
        <div class="zj-acc-field"><span class="zj-acc-flabel">Name</span><span class="zj-acc-fval">${esc(user.displayName || '—')}</span></div>
        <div class="zj-acc-field"><span class="zj-acc-flabel">Email</span><span class="zj-acc-fval">${esc(user.email)}</span></div>
      </div>
      ${verified ? '' : `
        <div class="zj-acc-status zj-acc-status--info" data-verify-banner>
          Your email is not verified yet.
          <button type="button" class="zj-acc-link-btn" data-resend>Resend verification email</button>
        </div>`}
      <div class="zj-acc-status" hidden data-resend-status></div>
      <div class="zj-acc-menu">
        <a href="#" data-go="orders"><b>My Orders</b><small>Track your orders</small><span aria-hidden="true">›</span></a>
        <a href="#" data-go="payments"><b>My Payments</b><small>Success, failed and pending</small><span aria-hidden="true">›</span></a>
        <a href="#" data-go="offers"><b>My Offers</b><small>Your bargain offers and coupons</small><span aria-hidden="true">›</span></a>
        <a href="#" data-go="addresses"><b>Saved Addresses</b><small>Delivery addresses</small><span aria-hidden="true">›</span></a>
        <a href="#" data-go="profile"><b>Edit Profile</b><small>Name and phone</small><span aria-hidden="true">›</span></a>
        <a href="#" data-go="install"><b>Install App</b><small>Add Zayumi to your home screen</small><span aria-hidden="true">›</span></a>
      </div>
      <button type="button" class="zj-acc-btn" data-continue>Continue Shopping</button>
      <button type="button" class="zj-acc-btn zj-acc-btn--outline" data-logout>Log out</button>
    </div>`;

  container.querySelector('[data-go="orders"]').addEventListener('click', e => { e.preventDefault(); onManageOrders && onManageOrders(); });
  container.querySelector('[data-go="payments"]').addEventListener('click', e => { e.preventDefault(); onManagePayments && onManagePayments(); });
  container.querySelector('[data-go="offers"]').addEventListener('click', e => { e.preventDefault(); onManageOffers && onManageOffers(); });
  container.querySelector('[data-go="install"]').addEventListener('click', e => { e.preventDefault(); onInstall && onInstall(); });
  container.querySelector('[data-go="profile"]').addEventListener('click', e => { e.preventDefault(); onEditProfile && onEditProfile(); });
  container.querySelector('[data-go="addresses"]').addEventListener('click', e => { e.preventDefault(); onManageAddresses && onManageAddresses(); });

  const continueBtn = container.querySelector('[data-continue]');
  if (continueBtn) continueBtn.addEventListener('click', () => onContinue && onContinue());

  const resendBtn = container.querySelector('[data-resend]');
  if (resendBtn) {
    resendBtn.addEventListener('click', async () => {
      const st = container.querySelector('[data-resend-status]');
      resendBtn.disabled = true;
      const res = await resendVerificationEmail();
      resendBtn.disabled = false;
      statusBox(st, res.ok ? 'Verification email sent again.' : res.error, res.ok ? 'success' : 'error');
    });
  }

  container.querySelector('[data-logout]').addEventListener('click', async () => {
    const ok = await showConfirmModal('Are you sure you want to log out?', { confirmLabel: 'Log out' });
    if (!ok) return;
    const res = await logoutCustomer();
    if (res.ok) onLoggedOut && onLoggedOut();
  });
}

// =======================================================================
// SESSION BOOTSTRAP
// Call this once when the storefront boots. It does two things on every
// auth-state change (fresh login AND restored session on page reload):
//   1. tells your callback who is logged in (or null)
//   2. makes sure a customers/{uid} profile doc exists (self-heals a
//      profile that failed to save earlier) — this covers "profile
//      load/create after login" for BOTH explicit logins (already handled
//      inside loginCustomer) and silently-restored sessions on reload,
//      without adding anything to customer-auth.js itself.
// =======================================================================
export function bootAccountSession(onChange) {
  return onCustomerAuthChange(async user => {
    onChange && onChange(user); // tell the app immediately (bell, header)
    if (user) {
      ensureCustomerProfile(user).catch(() => {}); // background self-heal
    }
  });
}

export { getCurrentCustomer };

// =======================================================================
// EDIT PROFILE (Phase 3)
// =======================================================================
export function renderProfileEdit(container, { onBack } = {}) {
  container.innerHTML = `
    <div class="zj-acc-card">
      <h2 class="zj-acc-title">Edit Profile</h2>
      <form class="zj-acc-form" data-f="profile">
        <label>Full name
          <input type="text" name="name" maxlength="100" required>
        </label>
        <label>Phone
          <input type="tel" name="phone" maxlength="15">
        </label>
        <div class="zj-acc-status" hidden></div>
        <button type="submit" class="zj-acc-btn">Save changes</button>
      </form>
      <p class="zj-acc-switch"><a href="#" data-go="back">Back to My Account</a></p>
    </div>`;

  const form = container.querySelector('[data-f="profile"]');
  const status = form.querySelector('.zj-acc-status');
  form.name.addEventListener('input', () => { form.name.dataset.t = '1'; });
  container.querySelector('[data-go="back"]').addEventListener('click', e => { e.preventDefault(); onBack && onBack(); });

  (async () => {
    const user = await getCurrentCustomer();
    if (!user) return;
    if (!form.name.value) form.name.value = user.displayName || '';
    const res = await getCustomerProfile(user.uid);
    if (res.ok) {
      if (!form.name.value || !form.name.dataset.t) form.name.value = res.profile.name || form.name.value;
      if (!form.phone.value) form.phone.value = res.profile.phone || '';
    }
  })();

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const user = await getCurrentCustomer();
    if (!user) return statusBox(status, 'You are not logged in.', 'error');
    const fd = new FormData(form);
    const name = fd.get('name').trim();
    const phone = fd.get('phone').trim();
    if (!name) return statusBox(status, 'Please enter your name.', 'error');
    if (phone && !PHONE_RE.test(phone.replace(/[\s-]/g, ''))) return statusBox(status, 'Please enter a valid 10-digit Indian mobile number.', 'error');

    setBusy(form, true);
    statusBox(status, '', null);
    const res = await updateCustomerProfile(user.uid, { name, phone });
    setBusy(form, false);
    if (!res.ok) return statusBox(status, res.error, 'error');
    statusBox(status, 'Profile updated.', 'success');
  });
}

// =======================================================================
// SAVED ADDRESSES — list (Phase 3)
// =======================================================================
function addressCardHTML(a, i) {
  return `
    <div class="zj-acc-addr" data-idx="${i}">
      ${a.isDefault ? '<span class="zj-acc-addr-badge">Default</span>' : ''}
      <p class="zj-acc-addr-name">${esc(a.name)}${a.label ? ' · ' + esc(a.label) : ''}</p>
      <p class="zj-acc-addr-line">${esc(a.addr)}</p>
      <p class="zj-acc-addr-line">${esc(a.land ? a.land + ' — ' : '')}${esc(a.pin)}</p>
      <p class="zj-acc-addr-line">${esc(a.phone)}</p>
      <div class="zj-acc-addr-actions">
        ${a.isDefault ? '' : '<button type="button" class="zj-acc-link-btn" data-setdef>Set as default</button>'}
        <button type="button" class="zj-acc-link-btn" data-edit>Edit</button>
        <button type="button" class="zj-acc-link-btn zj-acc-link-btn--danger" data-del>Delete</button>
      </div>
    </div>`;
}

export function renderAddressBook(container, { onBack, onAdd, onEdit } = {}) {
  container.innerHTML = `
    <div class="zj-acc-card">
      <h2 class="zj-acc-title">Saved Addresses</h2>
      <div class="zj-acc-status" hidden></div>
      <div data-list></div>
      <button type="button" class="zj-acc-btn" data-add>+ Add New Address</button>
      <p class="zj-acc-switch"><a href="#" data-go="back">Back to My Account</a></p>
    </div>`;

  const status = container.querySelector('.zj-acc-status');
  const list = container.querySelector('[data-list]');
  container.querySelector('[data-go="back"]').addEventListener('click', e => { e.preventDefault(); onBack && onBack(); });
  container.querySelector('[data-add]').addEventListener('click', () => onAdd && onAdd());

  let user, addresses = [];

  async function load() {
    statusBox(status, '', null);
    user = await getCurrentCustomer();
    if (!user) return statusBox(status, 'You are not logged in.', 'error');
    const res = await getCustomerProfile(user.uid);
    if (!res.ok) return statusBox(status, res.error, 'error');
    addresses = res.profile.addresses || [];
    paint();
  }

  function paint() {
    if (!addresses.length) {
      list.innerHTML = '<p class="zj-acc-switch zj-acc-muted">No saved addresses yet.</p>';
      return;
    }
    list.innerHTML = addresses.map(addressCardHTML).join('');
    list.querySelectorAll('[data-idx]').forEach(card => {
      const i = Number(card.dataset.idx);
      const editBtn = card.querySelector('[data-edit]');
      const delBtn = card.querySelector('[data-del]');
      const defBtn = card.querySelector('[data-setdef]');
      editBtn.addEventListener('click', () => onEdit && onEdit(i, addresses[i]));
      delBtn.addEventListener('click', async () => {
        const ok = await showConfirmModal('Delete this address?', { confirmLabel: 'Delete' });
        if (!ok) return;
        const res = await deleteAddress(user.uid, i);
        if (!res.ok) return statusBox(status, res.error, 'error');
        await load();
      });
      if (defBtn) defBtn.addEventListener('click', async () => {
        const res = await setDefaultAddress(user.uid, i);
        if (!res.ok) return statusBox(status, res.error, 'error');
        await load();
      });
    });
  }

  load();
}

// =======================================================================
// SAVED ADDRESSES — add/edit form (Phase 3)
// =======================================================================
export function renderAddressForm(container, { index = null, address = null, onSaved, onCancel } = {}) {
  const a = address || {};
  container.innerHTML = `
    <div class="zj-acc-card">
      <h2 class="zj-acc-title">${index === null ? 'Add Address' : 'Edit Address'}</h2>
      <form class="zj-acc-form" data-f="addr">
        <label>Label (optional)
          <input type="text" name="label" maxlength="40" placeholder="Home, Office..." value="${esc(a.label || '')}">
        </label>
        <label>Full name
          <input type="text" name="name" maxlength="100" required value="${esc(a.name || '')}">
        </label>
        <label>Phone
          <input type="tel" name="phone" maxlength="15" required value="${esc(a.phone || '')}">
        </label>
        <label>Address
          <textarea name="addr" maxlength="400" required rows="3">${esc(a.addr || '')}</textarea>
        </label>
        <label>Pincode
          <input type="text" name="pin" maxlength="10" required value="${esc(a.pin || '')}">
        </label>
        <label>Landmark (optional)
          <input type="text" name="land" maxlength="150" value="${esc(a.land || '')}">
        </label>
        <label class="zj-acc-checkbox">
          <input type="checkbox" name="isDefault" ${a.isDefault ? 'checked' : ''}> Set as default address
        </label>
        <div class="zj-acc-status" hidden></div>
        <button type="submit" class="zj-acc-btn">Save Address</button>
      </form>
      <p class="zj-acc-switch"><a href="#" data-go="cancel">Cancel</a></p>
    </div>`;

  const form = container.querySelector('[data-f="addr"]');
  const status = form.querySelector('.zj-acc-status');
  container.querySelector('[data-go="cancel"]').addEventListener('click', e => { e.preventDefault(); onCancel && onCancel(); });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const user = await getCurrentCustomer();
    if (!user) return statusBox(status, 'You are not logged in.', 'error');
    const fd = new FormData(form);
    const data = {
      label: fd.get('label').trim(),
      name: fd.get('name').trim(),
      phone: fd.get('phone').trim(),
      addr: fd.get('addr').trim(),
      pin: fd.get('pin').trim(),
      land: fd.get('land').trim(),
      isDefault: fd.get('isDefault') === 'on'
    };
    if (!data.name || !data.phone || !data.addr || !data.pin) return statusBox(status, 'Please fill all required fields.', 'error');
    if (!PHONE_RE.test(data.phone.replace(/[\s-]/g, ''))) return statusBox(status, 'Please enter a valid 10-digit Indian mobile number.', 'error');

    setBusy(form, true);
    statusBox(status, '', null);
    const res = index === null ? await addAddress(user.uid, data) : await updateAddress(user.uid, index, data);
    setBusy(form, false);
    if (!res.ok) return statusBox(status, res.error, 'error');
    onSaved && onSaved();
  });
}

// =======================================================================
// MY ORDERS (Phase 2) — list + detail
// =======================================================================
function rupee(n) {
  return '₹' + Number(n || 0).toLocaleString('en-IN');
}
function fmtDate(ts) {
  if (!ts) return '—';
  return new Date(ts * 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
// Exact enum from firestore.rules (orders/update): new, confirmed, packed,
// shipped, delivered, invoiced, cancelled. The 5-step timeline below covers
// the shipment journey; 'invoiced' and 'cancelled' are shown as a plain
// badge/banner instead since they aren't a sequential shipment stage.
const ORDER_STATUS_STEPS = ['new', 'confirmed', 'packed', 'shipped', 'delivered'];
const ORDER_STATUS_LABEL = { new: 'New', confirmed: 'Confirmed', packed: 'Packed', shipped: 'Shipped', delivered: 'Delivered', invoiced: 'Invoiced', cancelled: 'Cancelled' };
function statusLabel(s) { return ORDER_STATUS_LABEL[s] || (s || 'New'); }

function statusBlockHTML(status) {
  if (status === 'cancelled') return `<p class="zj-ord-status zj-ord-status--cancelled">Cancelled</p>`;
  const idx = ORDER_STATUS_STEPS.indexOf(status);
  if (idx === -1) return `<p class="zj-ord-status">${esc(statusLabel(status))}</p>`;
  return `<div class="zj-ord-timeline">${ORDER_STATUS_STEPS.map((s, i) => `
    <div class="zj-ord-step${i <= idx ? ' zj-ord-step--done' : ''}"><span class="zj-ord-dot"></span><span class="zj-ord-steplabel">${esc(statusLabel(s))}</span></div>`).join('')}</div>`;
}

function orderCardHTML(o) {
  const payLine = (o.pay === 'COD' && o.balanceDue > 0)
    ? `Paid online ${rupee(o.onlinePaid)} · Pay ${rupee(o.balanceDue)} on delivery`
    : `Paid online ${rupee(o.onlinePaid)}`;
  return `
    <button type="button" class="zj-ord-card" data-oid="${esc(o.orderId)}">
      <div class="zj-ord-card-top">
        <span class="zj-ord-id">${esc(o.orderId)}</span>
        <span class="zj-ord-badge zj-ord-badge--${esc(o.status || 'new')}">${esc(statusLabel(o.status))}</span>
      </div>
      <p class="zj-ord-date">${esc(fmtDate(o.createdTs))}</p>
      <p class="zj-ord-pay">${esc(payLine)}${o.paymentStatus === 'refunded' ? ' <strong>· Refunded</strong>' : ''}</p>
      <p class="zj-ord-total">${rupee(o.total)}</p>
    </button>`;
}

export function renderMyOrders(container, payApi, { onOpenOrder, onShopNow, onBack } = {}) {
  container.innerHTML = `
    <div class="zj-acc-card">
      <h2 class="zj-acc-title">My Orders</h2>
      <div data-body><div class="zj-spin"><i></i><span>Loading your orders… the first time can take a few seconds. Please stay on this page.</span></div></div>
      <p class="zj-acc-switch"><a href="#" data-go="back">Back to My Account</a></p>
    </div>`;
  const body = container.querySelector('[data-body]');
  container.querySelector('[data-go="back"]').addEventListener('click', e => { e.preventDefault(); onBack && onBack(); });

  async function load() {
    const hit = cachedOrders();
    if (hit) paint(hit); else body.innerHTML = '<div class="zj-spin"><i></i><span>Loading your orders… the first time can take a few seconds. Please stay on this page.</span></div>';
    const res = await fetchMyOrders(payApi);
    if (!res.ok) {
      if (hit) return;
      if (res.error === 'login_required') {
        body.innerHTML = '<div class="zj-acc-status zj-acc-status--info">Please log in again.</div><div data-relogin></div>';
        renderLogin(body.querySelector('[data-relogin]'), { onSuccess: load });
        return;
      }
      body.innerHTML = `<div class="zj-acc-status zj-acc-status--error">${esc(res.message)}</div><button type="button" class="zj-acc-btn zj-acc-btn--outline" data-retry>Retry</button>`;
      body.querySelector('[data-retry]').addEventListener('click', load);
      return;
    }
    paint(res);
  }
  function paint(res) {
    const orders = res.orders || [];
    if (!orders.length) {
      body.innerHTML = '<p class="zj-acc-switch zj-acc-muted">No orders yet.</p><button type="button" class="zj-acc-btn" data-shop>Shop Now</button>';
      body.querySelector('[data-shop]').addEventListener('click', () => onShopNow && onShopNow());
      return;
    }
    body.innerHTML = orders.map(orderCardHTML).join('');
    body.querySelectorAll('[data-oid]').forEach(btn => btn.addEventListener('click', () => onOpenOrder && onOpenOrder(btn.dataset.oid)));
  }
  load();
}

export function renderOrderDetail(container, payApi, orderId, { onBack } = {}) {
  container.innerHTML = `
    <div class="zj-acc-card">
      <h2 class="zj-acc-title">Order Details</h2>
      <div data-body><div class="zj-spin"><i></i><span>Loading your order…</span></div></div>
      <p class="zj-acc-switch"><a href="#" data-go="back">Back to My Orders</a></p>
    </div>`;
  const body = container.querySelector('[data-body]');
  container.querySelector('[data-go="back"]').addEventListener('click', e => { e.preventDefault(); onBack && onBack(); });

  (async () => {
    const hit = cachedOrder(orderId);
    const res = hit || await fetchMyOrder(payApi, orderId);
    if (hit) fetchMyOrder(payApi, orderId).then(n => { if (n.ok && JSON.stringify(n.order) !== JSON.stringify(hit.order) && container.isConnected) renderOrderDetail(container, payApi, orderId, { onBack }); });
    if (!res.ok) {
      if (res.error === 'login_required') {
        body.innerHTML = '<div class="zj-acc-status zj-acc-status--info">Please log in again.</div><div data-relogin></div>';
        renderLogin(body.querySelector('[data-relogin]'), { onSuccess: () => renderOrderDetail(container, payApi, orderId, { onBack }) });
        return;
      }
      body.innerHTML = `<div class="zj-acc-status zj-acc-status--error">${esc(res.message)}</div>`;
      return;
    }
    const o = res.order, c = o.customer || {};
    body.innerHTML = `
      <div class="zj-ord-detail-top">
        <span class="zj-ord-id">${esc(o.orderId)}</span>
        ${o.paymentStatus === 'refunded' ? '<span class="zj-ord-badge zj-ord-badge--refunded">Refunded</span>' : ''}
      </div>
      ${statusBlockHTML(o.status)}
      <h3 class="zj-ord-subhead">Items</h3>
      <div class="zj-ord-items">
        ${(o.items || []).map(it => `
          <div class="zj-ord-item-row">
            <span>${esc(it.name)}${it.variant ? ' (' + esc(it.variant) + ')' : ''}<br><small>${esc(it.qty)} × ${rupee(it.price)}</small></span>
            <b>${rupee((it.price || 0) * (it.qty || 0))}</b>
          </div>`).join('')}
      </div>
      <h3 class="zj-ord-subhead">Payment Summary</h3>
      <div class="zj-ord-money">
        <p><span>Goods</span><b>${rupee(o.goodsTotal)}</b></p>
        ${o.discount ? `<p><span>Discount${o.coupon ? ' (' + esc(o.coupon) + ')' : ''}</span><b>−${rupee(o.discount)}</b></p>` : ''}
        <p><span>Delivery</span><b>${o.deliveryFree ? 'Free' : rupee(o.deliveryCharge)}</b></p>
        ${o.pay === 'COD' && o.codCharge ? `<p><span>COD booking charge</span><b>${rupee(o.codCharge)}</b></p>` : ''}
        <p class="zj-ord-money-total"><span>Total</span><b>${rupee(o.total)}</b></p>
        <p><span>Paid online</span><b>${rupee(o.onlinePaid)}</b></p>
        <p><span>Balance on delivery</span><b>${rupee(o.balanceDue)}</b></p>
      </div>
      <h3 class="zj-ord-subhead">Delivery Address</h3>
      <p class="zj-ord-addr">${esc(c.name)}<br>${esc(c.phone)}<br>${esc(c.addr)}<br>${c.land ? esc(c.land) + '<br>' : ''}Pincode ${esc(c.pin)}</p>
      ${o.status === 'delivered' ? replacementHTML(o) : ''}
    `;
  })();
}


// =======================================================================
// MY PAYMENTS
// =======================================================================
export function renderMyPayments(container, payApi, { onOpenOrder, onBack } = {}) {
  container.innerHTML = `
    <div class="zj-acc-card">
      <h2 class="zj-acc-title">My Payments</h2>
      <div class="zj-pay-tabs" role="tablist">
        <button type="button" class="on" data-t="all">All</button>
        <button type="button" data-t="success">Success</button>
        <button type="button" data-t="failed">Failed</button>
        <button type="button" data-t="pending">Pending</button>
      </div>
      <div data-body><div class="zj-spin"><i></i><span>Loading your payments… Please wait.</span></div></div>
      <p class="zj-acc-switch"><a href="#" data-go="back">Back to My Account</a></p>
    </div>`;
  const body = container.querySelector('[data-body]');
  let rows = [], tab = 'all';
  container.querySelector('[data-go="back"]').addEventListener('click', e => { e.preventDefault(); onBack && onBack(); });
  container.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => {
    tab = b.dataset.t;
    container.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b));
    paint();
  }));
  const open = (r) => {
    const w = 'https://wa.me/6282298431688?text=' + encodeURIComponent('Hello, I need help with my payment. Payment ID: ' + r.paymentId + (r.orderId ? ' / Order: ' + r.orderId : ''));
    const ov = document.createElement('div');
    ov.className = 'zj-pay-ov';
    ov.innerHTML = `<div class="zj-pay-sheet" role="dialog" aria-modal="true">
      <div class="zj-pay-top"><b>${rupee(r.amount)}</b><span class="zj-pay-pill zj-pay-pill--${esc(r.group)}">${esc(r.label)}</span></div>
      ${r.note ? `<p class="zj-pay-note">${esc(r.note)}</p>` : ''}
      <dl class="zj-pay-dl">
        <dt>Payment ID</dt><dd>${esc(r.paymentId)}</dd>
        ${r.orderId ? `<dt>Order ID</dt><dd>${esc(r.orderId)}</dd>` : ''}
        <dt>Type</dt><dd>${esc(r.pay === 'COD' ? 'COD booking charge' : 'Prepaid')}</dd>
        <dt>Started</dt><dd>${esc(fmtDate(r.createdTs))}</dd>
        ${r.paidTs ? `<dt>Paid</dt><dd>${esc(fmtDate(r.paidTs))}</dd>` : ''}
        ${r.utrLast4 ? `<dt>UTR</dt><dd>••••••••${esc(r.utrLast4)}</dd>` : ''}
      </dl>
      ${r.orderId && r.group === 'success' ? '<button type="button" class="zj-acc-btn" data-ord>View order</button>' : ''}
      <a class="zj-acc-btn zj-acc-btn--outline" style="text-align:center;text-decoration:none;display:block" href="${w}" target="_blank" rel="noopener">Contact support</a>
      <button type="button" class="zj-acc-btn zj-acc-btn--outline" data-close>Close</button>
    </div>`;
    document.body.appendChild(ov);
    const close = () => ov.remove();
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    ov.querySelector('[data-close]').addEventListener('click', close);
    const ob = ov.querySelector('[data-ord]');
    if (ob) ob.addEventListener('click', () => { close(); onOpenOrder && onOpenOrder(r.orderId); });
  };
  function paint() {
    const list = tab === 'all' ? rows : rows.filter(r => r.group === tab);
    if (!list.length) { body.innerHTML = '<p class="zj-acc-switch zj-acc-muted">No payments here yet.</p>'; return; }
    body.innerHTML = list.map((r, i) => `
      <button type="button" class="zj-ord-card" data-i="${i}">
        <div class="zj-ord-card-top"><span class="zj-ord-id">${rupee(r.amount)}</span><span class="zj-pay-pill zj-pay-pill--${esc(r.group)}">${esc(r.label)}</span></div>
        <p class="zj-ord-date">${esc(fmtDate(r.createdTs))}</p>
        <p class="zj-ord-pay">${esc(r.pay === 'COD' ? 'COD booking charge' : 'Prepaid')}${r.orderId ? ' · ' + esc(r.orderId) : ''}${r.utrLast4 ? ' · UTR ••' + esc(r.utrLast4) : ''}</p>
        ${r.note ? `<p class="zj-ord-pay">${esc(r.note)}</p>` : ''}
      </button>`).join('');
    body.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => open(list[+b.dataset.i])));
  }
  async function load() {
    body.innerHTML = '<div class="zj-spin"><i></i><span>Loading your payments… Please wait.</span></div>';
    const res = await fetchMyPayments(payApi);
    if (!res.ok) {
      body.innerHTML = `<div class="zj-acc-status zj-acc-status--error">${esc(res.message)}</div><button type="button" class="zj-acc-btn zj-acc-btn--outline" data-retry>Retry</button>`;
      body.querySelector('[data-retry]').addEventListener('click', load);
      return;
    }
    rows = res.payments || [];
    paint();
  }
  load();
}
