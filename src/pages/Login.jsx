import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import AuthLayout, { AuthField, AuthMessage } from '../components/AuthLayout';
import { afterSignInPath } from '../lib/pendingInvite';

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
      navigate(afterSignInPath(), { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Log in">
      <form className="auth-form" onSubmit={handleSubmit}>
        {banner && <AuthMessage tone="info">{banner}</AuthMessage>}
        {authError && !banner && <AuthMessage tone="error">{authError}</AuthMessage>}
        <AuthField
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={event => {
            setEmail(event.target.value);
            setError('');
          }}
          required
        />
        <AuthField
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={event => {
            setPassword(event.target.value);
            setError('');
          }}
          required
        />
        {error && <AuthMessage tone="error">{error}</AuthMessage>}
        <button className="btn btn--primary btn--lg" type="submit" disabled={loading}>
          {loading ? 'Logging in…' : 'Log in'}
        </button>
      </form>
      <div className="auth-alt">
        <Link to="/forgot-password" className="text-link">Forgot password?</Link>
        <Link to="/register" className="text-link">Create an account</Link>
      </div>
    </AuthLayout>
  );
}
