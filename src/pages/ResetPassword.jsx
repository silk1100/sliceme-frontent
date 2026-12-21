import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import AuthLayout, { AuthField, AuthMessage } from '../components/AuthLayout';

const RECOVERY_TIMEOUT_MS = 5000;

export default function ResetPassword() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [ready, setReady] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const { updatePassword } = useAuth();

  useEffect(() => {
    let active = true;
    let resolved = false;

    const markReady = () => {
      if (!active || resolved) return;
      resolved = true;
      setReady(true);
    };
    const markInvalid = () => {
      if (!active || resolved) return;
      resolved = true;
      setInvalid(true);
    };

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY' && session) {
        markReady();
      } else if (event === 'SIGNED_IN' && session && session.user?.recovery_email_sent_at) {
        markReady();
      }
    });

    supabase.auth.getSession().then(({ data: sessionData, error: sessionError }) => {
      if (!active || resolved) return;
      if (sessionError) {
        setError(sessionError.message);
        markInvalid();
        return;
      }
      if (sessionData.session) {
        markReady();
      }
    });

    const fallback = setTimeout(() => {
      if (!active || resolved) return;
      supabase.auth.getSession().then(({ data: sessionData }) => {
        if (!active || resolved) return;
        if (sessionData.session) {
          markReady();
        } else {
          markInvalid();
        }
      });
    }, RECOVERY_TIMEOUT_MS);

    return () => {
      active = false;
      clearTimeout(fallback);
      data.subscription?.unsubscribe();
    };
  }, []);

  const handleSubmit = async event => {
    event.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      await updatePassword(password);
      setSuccess(true);
      setPassword('');
      setConfirmPassword('');
      setTimeout(async () => {
        await supabase.auth.signOut();
      }, 500);
    } catch (err) {
      setError(err.message || 'Unable to update your password');
    } finally {
      setLoading(false);
    }
  };

  if (invalid) {
    return (
      <AuthLayout title="This link has expired">
        <AuthMessage tone="error">This recovery link is invalid or has expired. Request a new one.</AuthMessage>
        <div className="auth-alt auth-alt--center">
          <Link to="/forgot-password" className="text-link">Request a new recovery link</Link>
        </div>
      </AuthLayout>
    );
  }

  if (!ready) {
    return (
      <AuthLayout title="Choose a new password">
        <AuthMessage tone="info">Checking your recovery link…</AuthMessage>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Choose a new password">
      <form className="auth-form" onSubmit={handleSubmit}>
        <AuthField
          label="New password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={password}
          onChange={event => setPassword(event.target.value)}
        />
        <AuthField
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={confirmPassword}
          onChange={event => setConfirmPassword(event.target.value)}
        />
        {error && <AuthMessage tone="error">{error}</AuthMessage>}
        {success && (
          <AuthMessage tone="ok">
            Password updated. <Link to="/login">Log in</Link> with your new password.
          </AuthMessage>
        )}
        <button className="btn btn--primary btn--lg" type="submit" disabled={loading || success || !ready}>
          {loading ? 'Updating…' : 'Update password'}
        </button>
      </form>
      <div className="auth-alt auth-alt--center">
        <Link to="/forgot-password" className="text-link">Request a new recovery link</Link>
      </div>
    </AuthLayout>
  );
}
