import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import './Login.css';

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
        navigate('/projects', { replace: true });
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
    <div className="login-page">
      <header><Link to="/" className="logo" aria-label="SLICE home">SLICE</Link></header>
      <main>
        {error ? (
          <div className="form-wrap">
            <div className="error-message">{error}</div>
            <div className="auth-links">
              <Link to="/login">Go to login</Link>
            </div>
          </div>
        ) : (
          <div>Confirming your email...</div>
        )}
      </main>
    </div>
  );
}
