import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import AuthLayout, { AuthField, AuthMessage } from '../components/AuthLayout';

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
    <AuthLayout title="Reset your password" intro="Enter your email and we will send you a recovery link.">
      <form className="auth-form" onSubmit={handleSubmit}>
        <AuthField
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={event => setEmail(event.target.value)}
        />
        {error && <AuthMessage tone="error">{error}</AuthMessage>}
        {success && <AuthMessage tone="ok">If the account exists, a recovery link has been sent.</AuthMessage>}
        <button className="btn btn--primary btn--lg" type="submit" disabled={loading}>
          {loading ? 'Sending…' : 'Send recovery link'}
        </button>
      </form>
      <div className="auth-alt auth-alt--center">
        <Link to="/login" className="text-link">Back to log in</Link>
      </div>
    </AuthLayout>
  );
}
