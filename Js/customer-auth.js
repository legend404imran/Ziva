// js/customer-auth.js
// Phase 1 — Customer registration / login / logout / verification / reset.
// NEW FILE. Does not modify js/app.js, js/admin.js, js/firebase.js or
// firestore.rules (rules are a separate file, reviewed/published by you).
//
// Verified against the REAL js/firebase.js:
//   fire()  -> Promise<{ ...firebase-firestore.js exports, db }>
//   authx() -> Promise<{ ...firebase-auth.js exports, auth }>
// i.e. both helpers already hand back every named SDK function (doc,
// setDoc, getDoc, serverTimestamp, createUserWithEmailAndPassword,
// signInWithEmailAndPassword, signOut, sendEmailVerification,
// sendPasswordResetEmail, onAuthStateChanged, updateProfile, ...) alongside
// the ready-to-use `db`/`auth` instance. No separate SDK import needed here.

import { authx, fire } from './firebase.js';

// ---- Errors: map raw Firebase codes to short, customer-facing English ----
function normEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function friendlyError(err) {
  const code = (err && err.code) || '';
  const MAP = {
    'auth/email-already-in-use': 'An account with this email already exists. Try logging in instead.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/weak-password': 'Password should be at least 6 characters.',
    'auth/user-not-found': 'No account found with this email.',
    'auth/wrong-password': 'Incorrect password. Please try again.',
    'auth/invalid-credential': 'Incorrect email or password.',
    'auth/account-exists-with-different-credential': 'This email already has an account. Please log in with your email and password.',
    'auth/unauthorized-domain': 'Google login is not available on this address.',
    'auth/popup-blocked': 'Your browser blocked the Google window. Please allow pop-ups and try again.',
    'auth/too-many-requests': 'Too many attempts. Please wait a bit and try again.',
    'auth/network-request-failed': 'Network error. Please check your connection and try again.'
  };
  return MAP[code] || 'Something went wrong. Please try again.';
}

// ---- Registration -------------------------------------------------------
// Step 1 (account creation) is the ONLY step that can fail the whole call —
// once the Auth account exists, everything after is "best effort" and is
// reported back as separate flags instead of a blanket ok:true, so the UI
// never claims something succeeded when it did not, and never leaves the
// customer stuck because of a partial failure.
export async function registerCustomer({ name, email, phone, password }) {
  email = normEmail(email);
  let user;
  try {
    const a = await authx();
    const cred = await a.createUserWithEmailAndPassword(a.auth, email, password);
    user = cred.user;
  } catch (err) {
    return { ok: false, step: 'account', error: friendlyError(err) };
  }

  // From here on the account exists — never report total failure.
  let verificationEmailSent = false;
  try {
    const a = await authx();
    await a.sendEmailVerification(user);
    verificationEmailSent = true;
  } catch (_) {
    verificationEmailSent = false; // explicitly false — never assumed sent
  }

  if (name) {
    try {
      const a = await authx();
      await a.updateProfile(user, { displayName: name });
    } catch (_) { /* non-fatal, display name is cosmetic */ }
  }

  const profileResult = await ensureCustomerProfile(user, { name, email, phone });

  const warnings = [];
  if (!verificationEmailSent) {
    warnings.push('Verification email could not be sent. Use "Resend verification email" after logging in.');
  }
  if (!profileResult.ok) {
    warnings.push('Your profile could not be saved yet. It will be created automatically next time you log in, or you can retry from your Account page.');
  }

  return {
    ok: true,
    user,
    verificationEmailSent,
    profileCreated: profileResult.ok,
    warnings
  };
}

// Creates customers/{uid} if it does not already exist. Safe to call again
// on every login — this is how a profile that failed to save during
// registration (network blip, etc.) quietly heals itself later, without
// ever overwriting data the customer may have already edited.
export async function ensureCustomerProfile(user, fallback = {}) {
  if (!user) return { ok: false, error: 'You are not logged in.' };
  try {
    const { db, doc, getDoc, setDoc, serverTimestamp } = await fire();
    const ref = doc(db, 'customers', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) return { ok: true, created: false };
    await setDoc(ref, {
      uid: user.uid,
      name: fallback.name || user.displayName || '',
      email: user.email || fallback.email || '',
      phone: fallback.phone || '',
      addresses: [],
      createdAt: serverTimestamp()
    });
    return { ok: true, created: true };
  } catch (err) {
    return { ok: false, error: friendlyError(err) };
  }
}

// ---- Login / Logout -------------------------------------------------------
// Login now also ensures a customers/{uid} profile doc exists (self-heals
// any profile that failed to save during registration, and covers the
// edge case of an Auth user that somehow never got one). This NEVER blocks
// or fails the login itself — a profile hiccup is reported back as a flag,
// not as a login failure, since the customer is correctly authenticated
// either way.
export async function loginCustomer({ email, password }) {
  email = normEmail(email);
  try {
    const a = await authx();
    const cred = await a.signInWithEmailAndPassword(a.auth, email, password);
    const profile = await ensureCustomerProfile(cred.user);
    return {
      ok: true,
      user: cred.user,
      profileReady: profile.ok,
      profileSelfHealed: !!profile.created
    };
  } catch (err) {
    return { ok: false, error: friendlyError(err) };
  }
}

// One-tap Google login. A Google account always has a verified email, so there is no
// verification step. Same profile self-heal as email login.
export async function loginWithGoogle() {
  try {
    const a = await authx();
    const provider = new a.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    let cred;
    try {
      cred = await a.signInWithPopup(a.auth, provider);
    } catch (e) {
      if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) {
        await a.signInWithRedirect(a.auth, provider);   // page leaves; the session is picked up on return
        return { ok: true, redirecting: true };
      }
      throw e;
    }
    await ensureCustomerProfile(cred.user);
    return { ok: true, user: cred.user };
  } catch (err) {
    const c = err && err.code;
    if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return { ok: false, cancelled: true, error: '' };
    return { ok: false, error: friendlyError(err) };
  }
}

export async function logoutCustomer() {
  try {
    const a = await authx();
    await a.signOut(a.auth);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: friendlyError(err) };
  }
}

// ---- Email verification ----------------------------------------------
export async function resendVerificationEmail() {
  try {
    const a = await authx();
    if (!a.auth.currentUser) return { ok: false, error: 'You are not logged in.' };
    await a.sendEmailVerification(a.auth.currentUser);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: friendlyError(err) };
  }
}

// ---- Password reset -----------------------------------------------------
export async function sendPasswordReset({ email }) {
  try {
    const a = await authx();
    await a.sendPasswordResetEmail(a.auth, normEmail(email));
  } catch (err) {
    // Deliberately swallow auth/user-not-found (and invalid-email) so the
    // response never reveals whether an account exists for this address.
    const code = (err && err.code) || '';
    if (code !== 'auth/user-not-found') {
      return { ok: false, error: friendlyError(err) };
    }
  }
  return { ok: true };
}

// ---- Profile read/update (Phase 3) -------------------------------------
export async function getCustomerProfile(uid) {
  try {
    const { db, doc, getDoc } = await fire();
    const snap = await getDoc(doc(db, 'customers', uid));
    if (!snap.exists()) return { ok: false, error: 'Profile not found.' };
    return { ok: true, profile: snap.data() };
  } catch (err) {
    return { ok: false, error: friendlyError(err) };
  }
}

export async function updateCustomerProfile(uid, { name, phone }) {
  try {
    const { db, doc, updateDoc } = await fire();
    const patch = {};
    if (name !== undefined) patch.name = name;
    if (phone !== undefined) patch.phone = phone;
    await updateDoc(doc(db, 'customers', uid), patch);

    // Also keep Firebase Auth's displayName in sync — the account
    // dashboard reads user.displayName (from Auth), while this function
    // writes to the Firestore profile. Without this, a saved name never
    // showed up on "My Account" until a fresh login.
    if (name !== undefined) {
      try {
        const a = await authx();
        if (a.auth.currentUser && a.auth.currentUser.uid === uid) {
          await a.updateProfile(a.auth.currentUser, { displayName: name });
        }
      } catch (_) { /* non-fatal — Firestore save already succeeded */ }
    }

    return { ok: true };
  } catch (err) {
    return { ok: false, error: friendlyError(err) };
  }
}

// ---- Saved address book (Phase 3) --------------------------------------
// Addresses live as a plain array on the same customers/{uid} doc (matches
// the firestore.rules validAddresses() shape: label, name, phone, addr,
// pin, land, isDefault). Max 10, enforced both here and in the rules.
const MAX_ADDRESSES = 10;

const ADDR_PHONE_RE = /^(\+?91)?[6-9]\d{9}$/;
const ADDR_PIN_RE = /^\d{6}$/;

function cleanAddress(a) {
  return {
    label: a.label || '',
    name: a.name,
    phone: a.phone,
    addr: a.addr,
    pin: a.pin,
    land: a.land || '',
    isDefault: !!a.isDefault
  };
}

// Returns an error string, or null if the address is valid. Checked here
// (not only in the form) so addAddress/updateAddress never save bad data
// even if called from somewhere other than the Phase 3 UI form.
function validateAddressInput(a) {
  if (!a.name || !String(a.name).trim()) return 'Please enter a name for this address.';
  if (!a.addr || !String(a.addr).trim()) return 'Please enter the address.';
  if (!a.phone || !ADDR_PHONE_RE.test(String(a.phone).replace(/[\s-]/g, ''))) return 'Please enter a valid 10-digit Indian mobile number.';
  if (!a.pin || !ADDR_PIN_RE.test(String(a.pin).trim())) return 'Please enter a valid 6-digit pincode.';
  return null;
}
function enforceSingleDefault(list, defaultIdx) {
  return list.map((a, i) => (i === defaultIdx ? a : { ...a, isDefault: false }));
}

export async function addAddress(uid, address) {
  const invalid = validateAddressInput(address);
  if (invalid) return { ok: false, error: invalid };
  try {
    const { db, doc, getDoc, updateDoc } = await fire();
    const ref = doc(db, 'customers', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { ok: false, error: 'Profile not found.' };
    const addresses = snap.data().addresses || [];
    if (addresses.length >= MAX_ADDRESSES) return { ok: false, error: `You can save up to ${MAX_ADDRESSES} addresses.` };
    let next = [...addresses, cleanAddress(address)];
    if (address.isDefault) next = enforceSingleDefault(next, next.length - 1);
    await updateDoc(ref, { addresses: next });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: friendlyError(err) };
  }
}

export async function updateAddress(uid, index, address) {
  const invalid = validateAddressInput(address);
  if (invalid) return { ok: false, error: invalid };
  try {
    const { db, doc, getDoc, updateDoc } = await fire();
    const ref = doc(db, 'customers', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { ok: false, error: 'Profile not found.' };
    const addresses = snap.data().addresses || [];
    if (index < 0 || index >= addresses.length) return { ok: false, error: 'Address not found.' };
    let next = addresses.slice();
    next[index] = cleanAddress(address);
    if (address.isDefault) next = enforceSingleDefault(next, index);
    await updateDoc(ref, { addresses: next });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: friendlyError(err) };
  }
}

export async function deleteAddress(uid, index) {
  try {
    const { db, doc, getDoc, updateDoc } = await fire();
    const ref = doc(db, 'customers', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { ok: false, error: 'Profile not found.' };
    const addresses = snap.data().addresses || [];
    if (index < 0 || index >= addresses.length) return { ok: false, error: 'Address not found.' };
    const next = addresses.slice();
    next.splice(index, 1);
    await updateDoc(ref, { addresses: next });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: friendlyError(err) };
  }
}

export async function setDefaultAddress(uid, index) {
  try {
    const { db, doc, getDoc, updateDoc } = await fire();
    const ref = doc(db, 'customers', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { ok: false, error: 'Profile not found.' };
    const addresses = snap.data().addresses || [];
    if (index < 0 || index >= addresses.length) return { ok: false, error: 'Address not found.' };
    const next = enforceSingleDefault(addresses, index);
    await updateDoc(ref, { addresses: next });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: friendlyError(err) };
  }
}

// ---- Session / state --------------------------------------------------
export async function onCustomerAuthChange(callback) {
  const a = await authx();
  return a.onAuthStateChanged(a.auth, callback);
}

let _ready = null;
export async function getCurrentCustomer() {
  const a = await authx();
  if (a.auth.currentUser) return a.auth.currentUser;
  // Wait once for Firebase to restore the saved session (avoids a fake
  // "logged out" flash on reload / back navigation).
  if (!_ready) {
    _ready = (a.auth.authStateReady
      ? a.auth.authStateReady()
      : new Promise(res => { const un = a.onAuthStateChanged(a.auth, () => { un(); res(); }); })
    ).catch(() => {});
  }
  await Promise.race([_ready, new Promise(r => setTimeout(r, 4000))]);
  return a.auth.currentUser || null;
}
