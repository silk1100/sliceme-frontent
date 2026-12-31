// An invite link opened while signed out is remembered here, so the person
// lands back on it after logging in or confirming a new account.
const KEY = 'slice.pendingInvite';

export function rememberInvite(token) {
  try { localStorage.setItem(KEY, token); } catch { /* storage unavailable */ }
}

export function forgetInvite() {
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}

// Where to go after signing in: the pending invite, if any, else Projects.
export function afterSignInPath() {
  try {
    const token = localStorage.getItem(KEY);
    if (token && /^[\w-]{20,100}$/.test(token)) return `/invite/${token}`;
  } catch { /* storage unavailable */ }
  return '/projects';
}
