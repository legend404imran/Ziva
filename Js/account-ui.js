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
  getCurrentCustomer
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
export function renderAccountHome(container, user, { onLoggedOut, onContinue } = {}) {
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
      <button type="button" class="zj-acc-btn" data-continue>Continue Shopping</button>
      <button type="button" class="zj-acc-btn zj-acc-btn--outline" data-logout>Log out</button>
    </div>`;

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
