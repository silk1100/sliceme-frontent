import { useState } from 'react';
import SiteFooter from '../components/SiteFooter';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import './Login.css';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const { requestPasswordReset } = useAuth();

  const handleSubmit = async event => {
    event.preventDefault();
    setLoading(true);
    setError('');
    setSuccess(false);

    try {
      await requestPasswordReset(email);
      setSuccess(true);
    } catch (err) {
      setError(err.message || 'Unable to request a password reset');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <header><Link to="/" className="logo" aria-label="SLICE home">SLICE</Link></header>
      <main>
        <form className="form-wrap" onSubmit={handleSubmit}>
          <h1>Reset password</h1>
          <p>Enter your email and we will send you a recovery link.</p>
          <input
            className="field"
            type="email"
            placeholder="Email"
            aria-label="Email"
            autoComplete="email"
            required
            value={email}
            onChange={event => setEmail(event.target.value)}
          />
          {error && <div className="error-message" role="alert">{error}</div>}
          {success && (
            <div className="success-message" role="status">
              If the account exists, a recovery link has been sent.
            </div>
          )}
          <button className="btn-login" type="submit" disabled={loading}>
            {loading ? 'Sending...' : 'Send recovery link'}
          </button>
          <div className="auth-links">
            <Link to="/login">Back to login</Link>
          </div>
        </form>
      </main>
      <SiteFooter />
    </div>
  );
}
