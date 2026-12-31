// Klaviyo install entry (/integrations/klaviyo): the "OAuth installation URL"
// on SLICE's Klaviyo app listing. Signed-in visitors go to Brands, which starts
// Klaviyo's sign-in at once; signed-out visitors log in or sign up first and
// are brought back here afterwards.

import { useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import { useAuth } from '../hooks/useAuth';
import { rememberReturnPath } from '../lib/pendingInvite';

export const KLAVIYO_INSTALL_PATH = '/integrations/klaviyo';

export default function KlaviyoInstall() {
  const { session, loading } = useAuth();

  useEffect(() => {
    if (!loading && !session) rememberReturnPath(KLAVIYO_INSTALL_PATH);
  }, [loading, session]);

  if (loading) {
    return <AuthLayout title="Connect Klaviyo"><div role="status">Loading…</div></AuthLayout>;
  }
  if (session) return <Navigate to="/brands?connect=klaviyo" replace />;

  return (
    <AuthLayout
      title="Connect Klaviyo to SLICE"
      intro="SLICE turns your email designs into Klaviyo drag-and-drop templates. Log in or create a free account, then choose the Klaviyo account to connect."
    >
      <div className="auth-form">
        <Link className="btn btn--primary" to="/login">Log in</Link>
        <Link className="btn btn--quiet" to="/register">Create a free account</Link>
      </div>
    </AuthLayout>
  );
}
