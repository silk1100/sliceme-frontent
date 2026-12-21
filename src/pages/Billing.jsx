import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import { SUPPORT_EMAIL, supportMailto } from '../lib/site';
import { getBillingOverview, startCheckout, openBillingPortal } from '../lib/api';
import './Billing.css';

// Subscriptions in these states are changed in Stripe's portal. The backend
// refuses a second checkout for them (HTTP 409).
const MANAGED_STATUSES = ['active', 'trialing', 'past_due', 'unpaid', 'paused'];

const PLAN_FEATURES = {
  free: ['Slice editor and ZIP export', 'No card needed'],
  pro: ['Slice editor and ZIP export', 'Cancel any time']
};

function formatDate(value) {
  return value
    ? new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
    : null;
}

function subscriptionNotice(current) {
  const endDate = formatDate(current.current_period_end);
  if (current.status === 'past_due' || current.status === 'unpaid') {
    return {
      warning: true,
      text: 'Your last payment failed, so you are on the Free limit for now. Update your card to restore your plan.'
    };
  }
  if (current.status === 'paused') {
    return { warning: true, text: 'Your subscription is paused, so you are on the Free limit for now.' };
  }
  if (current.is_paid && current.cancel_at_period_end) {
    return {
      warning: false,
      text: `Your plan is cancelled and stays active${endDate ? ` until ${endDate}` : ' until the end of this period'}.`
    };
  }
  return null;
}

export default function Billing() {
  const [overview, setOverview] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  // Plan key being bought, or 'portal', while waiting for the Stripe page.
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    try {
      setOverview(await getBillingOverview());
      setLoadError(null);
    } catch (error) {
      setLoadError(error.message || 'Could not load your plan');
    }
  }, []);

  useEffect(() => {
    load();
    // The browser's Back button can restore this page exactly as it was left,
    // with its buttons still disabled.
    const handlePageShow = event => {
      if (!event.persisted) return;
      setBusy(null);
      load();
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, [load]);

  const goToStripe = async (key, createPage) => {
    if (busy) return;
    setBusy(key);
    setActionError(null);
    try {
      const { url } = await createPage();
      window.location.assign(url);
    } catch (error) {
      setActionError(error.message || 'Could not open the payment page');
      setBusy(null);
      // 409: a subscription already exists, so this page is out of date.
      if (error.status === 409) load();
    }
  };

  const openPortal = () => goToStripe('portal', () => openBillingPortal('/billing'));

  if (!overview) {
    return (
      <div className="billing-page">
        <Sidebar />
        <main>
          {loadError ? (
            <div className="billing-notice warning" role="alert">
              <span>{loadError}</span>
              <button className="btn btn--quiet btn--sm" onClick={load}>Try again</button>
            </div>
          ) : (
            <div className="billing-dim">Loading…</div>
          )}
        </main>
      </div>
    );
  }

  const { plans, current, usage } = overview;
  const isManaged = current.plan_key !== 'free' && MANAGED_STATUSES.includes(current.status);
  const activePlanKey = usage?.plan_key ?? (current.is_paid ? current.plan_key : 'free');
  const activePlan = plans.find(plan => plan.key === activePlanKey);
  const notice = subscriptionNotice(current);
  const usedPercent = usage?.quota_total
    ? Math.min(100, Math.round((usage.quota_used / usage.quota_total) * 100))
    : 0;

  return (
    <div className="billing-page">
      <Sidebar />
      <main>
        <div className="billing-content">
          <h1 className="display display--h2">Plan and billing</h1>

          {notice && (
            <div className={`billing-notice ${notice.warning ? 'warning' : ''}`} role="status">
              {notice.text}
            </div>
          )}
          {(actionError || loadError) && (
            <div className="billing-notice warning" role="alert">{actionError || loadError}</div>
          )}

          <section className="billing-panel">
            <div className="billing-row">
              <div>
                <div className="billing-dim">Current plan</div>
                <div className="billing-plan-name">{activePlan?.label ?? activePlanKey}</div>
              </div>
              {overview.stripe_portal_available && (
                <button className="btn btn--quiet btn--sm" onClick={openPortal} disabled={busy !== null}>
                  {busy === 'portal' ? 'Opening…' : 'Manage billing'}
                </button>
              )}
            </div>

            {usage && (
              <>
                <div
                  className="billing-meter"
                  role="progressbar"
                  aria-label="Images used this period"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={usedPercent}
                >
                  <div
                    className={`billing-meter-fill ${usage.quota_remaining === 0 ? 'full' : ''}`}
                    style={{ width: `${usedPercent}%` }}
                  />
                </div>
                <div className="billing-row billing-dim">
                  <span>{usage.quota_used} of {usage.quota_total} images used</span>
                  <span>Resets {formatDate(usage.period_end)}</span>
                </div>
              </>
            )}
          </section>

          <div className="billing-plans">
            {plans.map(plan => {
              const isActive = plan.key === activePlanKey;
              const canBuy = plan.checkout_enabled && overview.billing_configured && !isManaged;
              return (
                <section key={plan.key} className={`billing-panel billing-plan ${isActive ? 'active' : ''}`}>
                  <h2 className="display display--h3">{plan.label}</h2>
                  <div className="billing-quota">
                    <strong>{plan.monthly_quota}</strong> images per month
                  </div>
                  <ul>
                    {(PLAN_FEATURES[plan.key] ?? []).map(feature => (
                      <li key={feature}>{feature}</li>
                    ))}
                  </ul>
                  {isActive ? (
                    <div className="billing-current">Your plan</div>
                  ) : canBuy ? (
                    <>
                      <button
                        className="btn btn--primary"
                        onClick={() => goToStripe(plan.key, () => startCheckout(plan.key))}
                        disabled={busy !== null}
                      >
                        {busy === plan.key ? 'Opening…' : `Upgrade to ${plan.label}`}
                      </button>
                      <p className="billing-renewal">
                        Renews automatically every month at the price shown at checkout until you cancel. Cancel any
                        time from this page (Manage billing). <Link to="/refunds">Refund Policy</Link>.
                      </p>
                    </>
                  ) : plan.key !== 'free' && !isManaged ? (
                    <div className="billing-dim">Not available yet</div>
                  ) : null}
                </section>
              );
            })}
          </div>
          <p className="billing-legal">
            Paid plans renew monthly until cancelled; cancel any time here. See the <Link to="/terms">Terms of Service</Link>,{' '}
            <Link to="/refunds">Refund Policy</Link> and <Link to="/privacy">Privacy Policy</Link>. Billing questions: <a href={supportMailto('Billing question')}>{SUPPORT_EMAIL}</a>.
          </p>
        </div>
      </main>
    </div>
  );
}
