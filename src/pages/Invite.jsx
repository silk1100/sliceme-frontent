// Invite (/invite/:token): join a workspace from an invite link. Signed-out
// visitors are asked to log in or sign up first; the link is remembered so
// they come back here afterwards.

import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AuthLayout, { AuthMessage } from '../components/AuthLayout';
import { useAuth } from '../hooks/useAuth';
import { acceptInvite, previewInvite } from '../lib/api';
import { forgetInvite, rememberInvite } from '../lib/pendingInvite';

const ROLE_TEXT = { admin: 'an admin', member: 'a member' };

export default function Invite() {
  const { token } = useParams();
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (loading) return undefined;
    if (!session) {
      rememberInvite(token);
      return undefined;
    }
    let active = true;
    previewInvite(token)
      .then(data => { if (active) setPreview(data); })
      .catch(err => {
        if (!active) return;
        forgetInvite();
        setError(err.message || 'This invite link isn’t valid.');
      });
    return () => { active = false; };
  }, [loading, session, token]);

  const join = async () => {
    setJoining(true);
    setError(null);
    try {
      await acceptInvite(token);
      forgetInvite();
      navigate('/team', { replace: true });
    } catch (err) {
      setError(err.message || 'Could not join. Try again.');
      setJoining(false);
    }
  };

  if (loading) {
    return <AuthLayout title="Join a team"><div role="status">Loading…</div></AuthLayout>;
  }

  if (!session) {
    return (
      <AuthLayout title="Join a team" intro="You’ve been invited to a SLICE workspace. Log in or create an account to join it.">
        <div className="auth-form">
          <Link className="btn btn--primary" to="/login">Log in</Link>
          <Link className="btn btn--quiet" to="/register">Create an account</Link>
        </div>
      </AuthLayout>
    );
  }

  if (error && !preview) {
    return (
      <AuthLayout title="Join a team">
        <AuthMessage tone="error">{error}</AuthMessage>
        <Link className="btn btn--quiet" to="/projects">Go to your projects</Link>
      </AuthLayout>
    );
  }

  if (!preview) {
    return <AuthLayout title="Join a team"><div role="status">Checking your invite…</div></AuthLayout>;
  }

  return (
    <AuthLayout
      title={`Join ${preview.workspace_name}`}
      intro={`${preview.invited_by ? `${preview.invited_by} invited you` : 'You’re invited'} to join as ${ROLE_TEXT[preview.role] ?? preview.role}.`}
    >
      <div className="auth-form">
        <p className="auth-intro">
          You’ll share the workspace’s plan and its monthly emails. Your projects stay private to you.
          If you’re in another workspace now, you’ll leave it.
        </p>
        {error && <AuthMessage tone="error">{error}</AuthMessage>}
        <button className="btn btn--primary" onClick={join} disabled={joining}>
          {joining ? 'Joining…' : `Join ${preview.workspace_name}`}
        </button>
        <Link className="btn btn--quiet" to="/projects">Not now</Link>
      </div>
    </AuthLayout>
  );
}
