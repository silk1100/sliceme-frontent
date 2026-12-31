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
const PLAN_NAMES = { pro: 'Pro', growth: 'Growth', agency: 'Agency' };

function formatDate(value) {
  return value
    ? new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
    : null;
}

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

  const join = async ({ cancelOwnPlan = false } = {}) => {
    setJoining(true);
    setError(null);
    try {
      await acceptInvite(token, { cancelOwnPlan });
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
        {preview.own_plan && (
          <AuthMessage tone="info">
            You pay for {PLAN_NAMES[preview.own_plan] ?? preview.own_plan} yourself. Joining stops it renewing: it stays
            active{formatDate(preview.own_plan_ends) ? ` until ${formatDate(preview.own_plan_ends)}` : ' until the end of the period you paid for'}, and
            from now on your uploads use the team’s emails. Refunds follow our <Link to="/refunds">Refund Policy</Link>.
          </AuthMessage>
        )}
        {error && <AuthMessage tone="error">{error}</AuthMessage>}
        <button
          className="btn btn--primary"
          onClick={() => join({ cancelOwnPlan: Boolean(preview.own_plan) })}
          disabled={joining}
        >
          {joining
            ? 'Joining…'
            : preview.own_plan
              ? `Stop my plan renewing and join ${preview.workspace_name}`
              : `Join ${preview.workspace_name}`}
        </button>
        <Link className="btn btn--quiet" to="/projects">Not now</Link>
      </div>
    </AuthLayout>
  );
}
