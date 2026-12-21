import { useEffect, useState } from 'react';
import SiteFooter from '../components/SiteFooter';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import './Login.css';

const REASON_TEXT = {
  'session-expired': 'Your session expired. Please sign in again.',
  'signed-out': 'You have been signed out.',
  'recovery': 'Choose a new password to finish resetting your account.'
};

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { signIn, authError, clearAuthError } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const reason = searchParams.get('reason');
  const banner = reason && REASON_TEXT[reason];

  useEffect(() => {
    clearAuthError();
  }, [clearAuthError]);

  const handleSubmit = async event => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      await signIn(email, password);
      navigate('/projects', { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <header><Link to="/" className="logo" aria-label="SLICE home">SLICE</Link></header>

      <main>
        <h1 className="visually-hidden">Sign in to SLICE</h1>
        <form className="form-wrap" onSubmit={handleSubmit}>
          {banner && <div className="banner-message">{banner}</div>}
          {authError && !banner && <div className="error-message" role="alert">{authError}</div>}
          <input
            className="field"
            type="email"
            placeholder="Email"
            aria-label="Email"
            autoComplete="email"
            value={email}
            onChange={event => {
              setEmail(event.target.value);
              setError('');
            }}
            required
          />
          <input
            className="field"
            type="password"
            placeholder="Password"
            aria-label="Password"
            autoComplete="current-password"
            value={password}
            onChange={event => {
              setPassword(event.target.value);
              setError('');
            }}
            required
          />
          {error && <div className="error-message" role="alert">{error}</div>}
          <button className="btn-login" type="submit" disabled={loading}>
            {loading ? 'Logging in...' : 'Login'}
          </button>
          <div className="auth-links">
            <Link to="/forgot-password">Forgot password?</Link>
            <span aria-hidden="true">|</span>
            <Link to="/register">Create an account</Link>
          </div>
        </form>
      </main>
      <SiteFooter />
    </div>
  );
}
