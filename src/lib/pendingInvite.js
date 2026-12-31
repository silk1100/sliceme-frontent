// An invite link opened while signed out is remembered here, so the person
// lands back on it after logging in or confirming a new account.
const KEY = 'slice.pendingInvite';

export function rememberInvite(token) {
  try { localStorage.setItem(KEY, token); } catch { /* storage unavailable */ }
}

export function forgetInvite() {
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}

// Any other page that needs an account first (e.g. installing SLICE from
// Klaviyo's app listing) is remembered the same way. Only paths inside the app.
const RETURN_KEY = 'slice.afterSignIn';

export function rememberReturnPath(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return;
  try { localStorage.setItem(RETURN_KEY, path); } catch { /* storage unavailable */ }
}

// Where to go after signing in: the pending invite, else a remembered page
// (used once), else Projects.
export function afterSignInPath() {
  try {
    const token = localStorage.getItem(KEY);
    if (token && /^[\w-]{20,100}$/.test(token)) return `/invite/${token}`;
    const path = localStorage.getItem(RETURN_KEY);
    if (path) {
      localStorage.removeItem(RETURN_KEY);
      if (path.startsWith('/') && !path.startsWith('//')) return path;
    }
  } catch { /* storage unavailable */ }
  return '/projects';
}
