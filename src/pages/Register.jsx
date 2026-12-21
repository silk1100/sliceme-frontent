import { useEffect, useState } from 'react';
import SiteFooter from '../components/SiteFooter';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import './Register.css';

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
      if (hasSession) {
        navigate('/projects', { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="register-page">
      <Link to="/" className="logo" aria-label="SLICE home">SLICE</Link>

      <main>
        <form className="form-wrap" onSubmit={handleSubmit}>
          {authError && <div className="error-message">{authError}</div>}
          <input
            className="field"
            type="email"
            placeholder="Email"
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
            autoComplete="new-password"
            minLength={8}
            value={password}
            onChange={event => {
              setPassword(event.target.value);
              setError('');
            }}
            required
          />
          <input
            className="field"
            type="password"
            placeholder="Confirm Password"
            autoComplete="new-password"
            minLength={8}
            value={confirmPassword}
            onChange={event => {
              setConfirmPassword(event.target.value);
              setError('');
            }}
            required
          />
          {error && <div className="error-message">{error}</div>}
          {success && (
            <div className="success-message">
              Account created. Check your email to confirm, then <Link to="/login">sign in</Link>.
            </div>
          )}
          <button className="btn-register" type="submit" disabled={loading}>
            {loading ? 'Creating account...' : 'Create Account'}
          </button>
          <p className="auth-terms">
            By creating an account you agree to the <Link to="/terms">Terms of Service</Link> and{' '}
            <Link to="/privacy">Privacy Policy</Link>.
          </p>
          <div className="auth-links">
            <Link to="/login">Already have an account?</Link>
          </div>
        </form>
      </main>
      <SiteFooter />
    </div>
  );
}
