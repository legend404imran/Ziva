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
export function renderRegister(container, { onSuccess, onGoToLogin } = {}) {
  container.innerHTML = `
    <div class="zj-acc-card">
      <h2 class="zj-acc-title">Create your Zayumi account</h2>
      <p class="zj-acc-sub">Optional — you can always checkout as a guest too.</p>
      <form class="zj-acc-form" data-f="register">
        <label>Full name
          <input type="text" name="name" autocomplete="name" maxlength="100" required>
        </label>
        <label>Email
          <input type="email" name="email" autocomplete="email" maxlength="150" required>
        </label>
        <label>Phone (optional)
          <input type="tel" name="phone" autocomplete="tel" maxlength="15">
        </label>
        <label>Password
          <input type="password" name="password" autocomplete="new-password" minlength="6" required>
        </label>
        <label>Confirm password
          <input type="password" name="confirm" autocomplete="new-password" minlength="6" required>
        </label>
        <div class="zj-acc-status" hidden></div>
        <button type="submit" class="zj-acc-btn">Create account</button>
      </form>
      <p class="zj-acc-switch">Already have an account? <a href="#" data-go="login">Log in</a></p>
    </div>`;

  const form = container.querySelector('[data-f="register"]');
  const status = form.querySelector('.zj-acc-status');

  container.querySelector('[data-go="login"]').addEventListener('click', e => {
    e.preventDefault();
    onGoToLogin && onGoToLogin();
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = fd.get('name').trim();
    const email = fd.get('email').trim();
    const phone = fd.get('phone').trim();
    const password = fd.get('password');
    const confirm = fd.get('confirm');

    if (!name) return statusBox(status, 'Please enter your name.', 'error');
    if (!EMAIL_RE.test(email)) return statusBox(status, 'Please enter a valid email address.', 'error');
    if (phone && !PHONE_RE.test(phone.replace(/[\s-]/g, ''))) return statusBox(status, 'Please enter a valid 10-digit Indian mobile number.', 'error');
    if (password.length < 6) return statusBox(status, 'Password should be at least 6 characters.', 'error');
    if (password !== confirm) return statusBox(status, 'Passwords do not match.', 'error');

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
export function renderAccountHome(container, user, { onLoggedOut, onContinue, onEditProfile, onManageAddresses } = {}) {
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
      <div class="zj-acc-quicklinks">
        <a href="#" data-go="profile">Edit Profile</a>
        <a href="#" data-go="addresses">Saved Addresses</a>
        <span class="zj-acc-quicklinks-disabled" title="Coming soon">My Orders <small>(Coming soon)</small></span>
      </div>
      <button type="button" class="zj-acc-btn" data-continue>Continue Shopping</button>
      <button type="button" class="zj-acc-btn zj-acc-btn--outline" data-logout>Log out</button>
    </div>`;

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
    if (user) {
      await ensureCustomerProfile(user); // no-op if the doc already exists
    }
    onChange && onChange(user);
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
  container.querySelector('[data-go="back"]').addEventListener('click', e => { e.preventDefault(); onBack && onBack(); });

  (async () => {
    const user = await getCurrentCustomer();
    if (!user) return;
    const res = await getCustomerProfile(user.uid);
    if (res.ok) {
      form.name.value = res.profile.name || '';
      form.phone.value = res.profile.phone || '';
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
