import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './useAuth';
import { clearUserSession } from '../lib/sessionStore';

// Signs out and clears this user's designs from this browser, so the next
// person on a shared computer can't open them.
export function useSignOut() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = async () => {
    if (busy || !user) return;
    setBusy(true);
    setError(null);
    try {
      await clearUserSession(user.id);
      await signOut();
      navigate('/login?reason=signed-out', { replace: true });
    } catch (err) {
      setError(err.message || 'Sign-out failed');
      setBusy(false);
    }
  };

  return { signOut: run, busy, error };
}
