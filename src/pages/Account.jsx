// Account (/account): who is signed in, plan and usage at a glance,
// password change, and sign-out.

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import { useAuth } from '../hooks/useAuth';
import { useSignOut } from '../hooks/useSignOut';
import { getMe } from '../lib/api';
import { SUPPORT_EMAIL, supportMailto } from '../lib/site';
import './Account.css';

const PLAN_NAMES = { free: 'Free', pro: 'Pro', growth: 'Growth', agency: 'Agency' };

function formatDate(value) {
  return value
    ? new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
    : '—';
}

export default function Account() {
  const { user, updatePassword } = useAuth();
  const { signOut, busy: signingOut, error: signOutError } = useSignOut();

  const [me, setMe] = useState(null);
  const [meError, setMeError] = useState(false);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMessage, setPwMessage] = useState(null); // { kind: 'ok' | 'error', text }

  useEffect(() => {
    let active = true;
    getMe()
      .then(data => { if (active) setMe(data); })
      .catch(error => {
        console.error('Failed to load account usage:', error);
        if (active) setMeError(true);
      });
    return () => { active = false; };
  }, []);

  const provider = user?.app_metadata?.provider || 'email';
  const usesPassword = provider === 'email';

  const handlePassword = async event => {
    event.preventDefault();
    setPwMessage(null);
    if (password.length < 8) {
      setPwMessage({ kind: 'error', text: 'Use at least 8 characters.' });
      return;
    }
    if (password !== confirm) {
      setPwMessage({ kind: 'error', text: 'The two passwords do not match.' });
      return;
    }
    setPwBusy(true);
    try {
      await updatePassword(password);
      setPassword('');
      setConfirm('');
      setPwMessage({ kind: 'ok', text: 'Password updated.' });
    } catch (error) {
      setPwMessage({ kind: 'error', text: error.message || 'Could not update your password.' });
    } finally {
      setPwBusy(false);
    }
  };

  const total = me?.monthly_quota_total ?? 0;
  const used = me?.monthly_quota_used ?? 0;
  const usedPercent = total ? Math.min(100, Math.round((used / total) * 100)) : 0;
  const planKey = me?.subscription_plan;

  return (
    <div className="account-page">
      <Sidebar />
      <main>
        <div className="account-content">
          <h1 className="display display--h2">Account</h1>

          <section className="account-panel">
            <h2 className="display display--h3">Profile</h2>
            <dl className="account-fields">
              <div>
                <dt>Email</dt>
                <dd>{user?.email || '—'}</dd>
              </div>
              <div>
                <dt>Member since</dt>
                <dd>{formatDate(user?.created_at)}</dd>
              </div>
              <div>
                <dt>Email confirmed</dt>
                <dd>{user?.email_confirmed_at ? 'Yes' : 'Not yet: check your inbox'}</dd>
              </div>
              <div>
                <dt>Sign-in method</dt>
                <dd>{usesPassword ? 'Email and password' : provider}</dd>
              </div>
            </dl>
          </section>

          <section className="account-panel">
            <div className="account-row">
              <h2 className="display display--h3">Plan and usage</h2>
              <Link to="/billing" className="btn btn--quiet btn--sm">Manage plan</Link>
            </div>
            {me ? (
              <>
                <div className="account-plan">{PLAN_NAMES[planKey] || planKey || 'Free'}</div>
                <div
                  className="account-meter"
                  role="progressbar"
                  aria-label="Emails used this period"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={usedPercent}
                >
                  <div className={`account-meter-fill ${used >= total && total > 0 ? 'full' : ''}`} style={{ width: `${usedPercent}%` }} />
                </div>
                <div className="account-row account-dim">
                  <span>{used} of {total} emails used</span>
                  {me.usage_period_end && <span>Resets {formatDate(me.usage_period_end)}</span>}
                </div>
              </>
            ) : (
              <div className="account-dim">{meError ? 'Could not load your usage right now.' : 'Loading…'}</div>
            )}
          </section>

          {usesPassword && (
            <section className="account-panel">
              <h2 className="display display--h3">Change password</h2>
              <form className="account-form" onSubmit={handlePassword}>
                <label>
                  <span>New password</span>
                  <input
                    className="brand-field"
                    id="account-new-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={password}
                    onChange={e => { setPassword(e.target.value); setPwMessage(null); }}
                  />
                </label>
                <label>
                  <span>Confirm new password</span>
                  <input
                    className="brand-field"
                    id="account-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={confirm}
                    onChange={e => { setConfirm(e.target.value); setPwMessage(null); }}
                  />
                </label>
                {pwMessage && (
                  <div className={pwMessage.kind === 'ok' ? 'account-ok' : 'account-error'} role="status">{pwMessage.text}</div>
                )}
                <div>
                  <button type="submit" className="btn btn--primary" disabled={pwBusy}>
                    {pwBusy ? 'Updating…' : 'Update password'}
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="account-panel">
            <div className="account-row">
              <div>
                <h2 className="display display--h3">Help</h2>
                <p className="account-dim">
                  Questions, a problem with a slice, or billing: email <a href={supportMailto('Help with SLICE')}>{SUPPORT_EMAIL}</a>.
                  {' '}To close your account and delete your data, email us from your account address.
                </p>
                <p className="account-dim account-links">
                  <Link to="/terms">Terms of Service</Link>
                  <Link to="/privacy">Privacy Policy</Link>
                  <Link to="/refunds">Refund Policy</Link>
                </p>
              </div>
              <a className="btn btn--quiet btn--sm" href={supportMailto('Help with SLICE')}>Email support</a>
            </div>
          </section>

          <section className="account-panel">
            <div className="account-row">
              <div>
                <h2 className="display display--h3">Sign out</h2>
                <p className="account-dim">This also removes your design images from this browser. Your projects stay in your account.</p>
              </div>
              <button type="button" className="btn btn--quiet btn--sm" onClick={signOut} disabled={signingOut}>
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </div>
            {signOutError && <div className="account-error" role="alert">{signOutError}</div>}
          </section>
        </div>
      </main>
    </div>
  );
}
