import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import './Login.css';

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
      <div className="login-page">
        <header><Link to="/" className="logo" aria-label="SLICE home">SLICE</Link></header>
        <main>
          <div className="form-wrap">
            <div className="error-message" role="alert">This recovery link is invalid or has expired. Request a new one.</div>
            <div className="auth-links">
              <Link to="/forgot-password">Request a new recovery link</Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="login-page">
        <header><Link to="/" className="logo" aria-label="SLICE home">SLICE</Link></header>
        <main>
          <div className="form-wrap">
            <div>Verifying your recovery link...</div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="login-page">
      <header><Link to="/" className="logo" aria-label="SLICE home">SLICE</Link></header>
      <main>
        <form className="form-wrap" onSubmit={handleSubmit}>
          <h1>Choose a new password</h1>
          <input
            className="field"
            type="password"
            placeholder="New password"
            aria-label="New password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={event => setPassword(event.target.value)}
          />
          <input
            className="field"
            type="password"
            placeholder="Confirm new password"
            aria-label="Confirm new password"
            autoComplete="new-password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={event => setConfirmPassword(event.target.value)}
          />
          {error && <div className="error-message" role="alert">{error}</div>}
          {success && (
            <div className="success-message" role="status">
              Password updated. <Link to="/login">Return to login</Link>.
            </div>
          )}
          <button
            className="btn-login"
            type="submit"
            disabled={loading || success || !ready}
          >
            {loading ? 'Updating...' : 'Update password'}
          </button>
          <div className="auth-links">
            <Link to="/forgot-password">Request a new recovery link</Link>
          </div>
        </form>
      </main>
    </div>
  );
}
