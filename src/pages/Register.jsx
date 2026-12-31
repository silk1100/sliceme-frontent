import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { trackEvent } from '../lib/analytics';
import AuthLayout, { AuthField, AuthMessage } from '../components/AuthLayout';
import { afterSignInPath } from '../lib/pendingInvite';

export default function Register() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const { signUp, authError, clearAuthError } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    clearAuthError();
  }, [clearAuthError]);

  const handleSubmit = async event => {
    event.preventDefault();
    setError('');
    setSuccess(false);

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setLoading(true);
    try {
      const data = await signUp(email, password);
      const hasSession = Boolean(data?.session);
      setSuccess(true);
      trackEvent('signup');
      if (hasSession) {
        navigate(afterSignInPath(), { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Create your account" intro="The free plan covers 10 designs a month. No card needed.">
      <form className="auth-form" onSubmit={handleSubmit}>
        {authError && <AuthMessage tone="error">{authError}</AuthMessage>}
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
          autoComplete="new-password"
          minLength={8}
          value={password}
          onChange={event => {
            setPassword(event.target.value);
            setError('');
          }}
          required
        />
        <AuthField
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          value={confirmPassword}
          onChange={event => {
            setConfirmPassword(event.target.value);
            setError('');
          }}
          required
        />
        {error && <AuthMessage tone="error">{error}</AuthMessage>}
        {success && (
          <AuthMessage tone="ok">
            Account created. Check your email to confirm, then <Link to="/login">log in</Link>.
          </AuthMessage>
        )}
        {/* Agreement notice directly above the button: creating an account = agreeing. */}
        <p className="auth-consent" id="signup-terms">
          By creating an account, you agree to the <Link to="/terms">Terms of Service</Link> and{' '}
          <Link to="/privacy">Privacy Policy</Link>.
        </p>
        <button className="btn btn--primary btn--lg" type="submit" disabled={loading} aria-describedby="signup-terms">
          {loading ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <div className="auth-alt auth-alt--center">
        <Link to="/login" className="text-link">Already have an account? Log in</Link>
      </div>
    </AuthLayout>
  );
}
