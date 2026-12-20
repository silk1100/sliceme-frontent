import { createContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setAuthError(error.message || 'Unable to read auth session');
      } else {
        setSession(data.session);
        setUser(data.session?.user ?? null);
      }
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED') {
        setAuthError(null);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email, password) => {
    setAuthError(null);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setAuthError(error.message || 'Sign-in failed');
      throw error;
    }
    return data;
  }, []);

  const signUp = useCallback(async (email, password) => {
    setAuthError(null);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`
      }
    });
    if (error) {
      setAuthError(error.message || 'Sign-up failed');
      throw error;
    }
    return data;
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    const { error } = await supabase.auth.signOut();
    if (error) {
      setAuthError(error.message || 'Sign-out failed');
      throw error;
    }
  }, []);

  const requestPasswordReset = useCallback(async email => {
    setAuthError(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`
    });
    if (error) {
      setAuthError(error.message || 'Could not send recovery email');
      throw error;
    }
  }, []);

  const updatePassword = useCallback(async newPassword => {
    setAuthError(null);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      setAuthError(error.message || 'Could not update password');
      throw error;
    }
  }, []);

  // Saves small per-user settings in the account (Supabase user_metadata), so
  // they follow the user to every device. Keys are merged, not replaced.
  const updateUserData = useCallback(async data => {
    const { data: result, error } = await supabase.auth.updateUser({ data });
    if (error) throw error;
    if (result?.user) setUser(result.user);
    return result?.user ?? null;
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const value = {
    session,
    user,
    loading,
    authError,
    clearAuthError,
    signIn,
    signUp,
    signOut,
    requestPasswordReset,
    updatePassword,
    updateUserData
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
