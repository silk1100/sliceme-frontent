import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import AuthLayout, { AuthMessage } from '../components/AuthLayout';
import { afterSignInPath } from '../lib/pendingInvite';

export default function AuthCallback() {
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    async function completeConfirmation() {
      const { data, error } = await supabase.auth.getSession();
      if (!active) return;

      if (error) {
        setError(error.message || 'Unable to confirm your email');
        return;
      }
      if (data.session) {
        navigate(afterSignInPath(), { replace: true });
        return;
      }
      setError('Email confirmation did not create a session. Please log in.');
    }

    completeConfirmation();
    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <AuthLayout title={error ? 'We could not confirm your email' : 'Confirming your email'}>
      {error ? (
        <>
          <AuthMessage tone="error">{error}</AuthMessage>
          <div className="auth-alt auth-alt--center">
            <Link to="/login" className="text-link">Go to log in</Link>
          </div>
        </>
      ) : (
        <AuthMessage tone="info">One moment while we sign you in…</AuthMessage>
      )}
    </AuthLayout>
  );
}
