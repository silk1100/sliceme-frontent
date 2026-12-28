import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import { SUPPORT_EMAIL, supportMailto } from '../lib/site';
import { getBillingOverview, startCheckout, openBillingPortal } from '../lib/api';
import { trackEvent } from '../lib/analytics';
import './Billing.css';

// Subscriptions in these states are changed in Stripe's portal. The backend
// refuses a second checkout for them (HTTP 409).
const MANAGED_STATUSES = ['active', 'trialing', 'past_due', 'unpaid', 'paused'];

const PLAN_FEATURES = {
  free: ['Slice editor and ZIP export', 'No card needed'],
  pro: ['Slice editor and ZIP export', 'Cancel any time']
};

// What each paid tier costs, shown on its card. Prices exclude tax, which
// Stripe adds at checkout from the customer's address. Keep in step with the
// prices in Stripe (lookup keys pro_monthly / pro_yearly).
const PLAN_PRICING = {
  pro: { monthly: 19, yearlyPerMonth: 15, unit: 'per seat / month', note: 'Each seat is one person. Team billing on one invoice is coming soon.' }
};

// Shown on every tier past Free.
const ESP_COMING_SOON = 'ESP connectors (Braze, Klaviyo and more), coming soon';

// Tiers that can't be bought in the app yet: the button opens an email to us.
const CONTACT_TIERS = [
  {
    key: 'agency',
    label: 'Agency',
    price: '$99',
    unit: 'per month',
    summary: '3 seats and 5 client workspaces',
    features: ['Everything in Pro', 'A workspace for each client brand', 'Extra seats and client workspaces as add-ons'],
    action: 'Join the waitlist',
    subject: 'Agency plan waitlist',
    body: 'Hi SLICE team,\n\nPlease add me to the Agency waitlist.\n\nAgency name:\nNumber of people:\nNumber of client brands:\nEmail platforms we use:\n'
  },
  {
    key: 'enterprise',
    label: 'Enterprise',
    price: 'Custom',
    unit: '',
    summary: 'For larger brands and teams',
    features: ['A slicing model trained on your designs', 'Unlimited seats and workspaces', 'SSO, security review and a data processing agreement'],
    action: 'Contact us',
    subject: 'Enterprise enquiry',
    body: 'Hi SLICE team,\n\nWe would like to talk about Enterprise.\n\nCompany:\nTeam size:\nEmail platforms we use:\nWhat we need:\n'
  }
];

const contactHref = (subject, body) => `${supportMailto(subject)}&body=${encodeURIComponent(body)}`;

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
      if (key !== 'portal') trackEvent('checkout_started', { plan: key });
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
                  aria-label="Emails used this period"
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
                  <span>{usage.quota_used} of {usage.quota_total} emails used</span>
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
                  {PLAN_PRICING[plan.key] ? (
                    <div className="billing-price">
                      <strong>${PLAN_PRICING[plan.key].monthly}</strong> {PLAN_PRICING[plan.key].unit}
                      <span className="billing-price-tax">plus applicable tax</span>
                      <span className="billing-price-alt">
                        or ${PLAN_PRICING[plan.key].yearlyPerMonth}/month billed yearly (coming soon)
                      </span>
                    </div>
                  ) : (
                    <div className="billing-price"><strong>$0</strong> forever</div>
                  )}
                  <div className="billing-quota-line">{plan.monthly_quota} emails per month</div>
                  {PLAN_PRICING[plan.key]?.note && <p className="billing-plan-note">{PLAN_PRICING[plan.key].note}</p>}
                  <ul>
                    {(PLAN_FEATURES[plan.key] ?? []).map(feature => (
                      <li key={feature}>{feature}</li>
                    ))}
                    {plan.key !== 'free' && <li className="billing-soon">{ESP_COMING_SOON}</li>}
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
                        Renews automatically every month at the price shown at checkout, plus applicable tax, until you
                        cancel. Cancel any time from this page (Manage billing). <Link to="/refunds">Refund Policy</Link>.
                      </p>
                    </>
                  ) : plan.key !== 'free' && !isManaged ? (
                    <div className="billing-dim">Not available yet</div>
                  ) : null}
                </section>
              );
            })}

            {CONTACT_TIERS.map(tier => (
              <section key={tier.key} className="billing-panel billing-plan">
                <h2 className="display display--h3">{tier.label}</h2>
                <div className="billing-price">
                  <strong>{tier.price}</strong> {tier.unit}
                  {tier.unit && <span className="billing-price-tax">plus applicable tax</span>}
                </div>
                <div className="billing-quota-line">{tier.summary}</div>
                <ul>
                  {tier.features.map(feature => <li key={feature}>{feature}</li>)}
                  <li className="billing-soon">{ESP_COMING_SOON}</li>
                </ul>
                <a className="btn btn--quiet" href={contactHref(tier.subject, tier.body)}>{tier.action}</a>
              </section>
            ))}
          </div>
          <p className="billing-legal">
            Prices are in US dollars and exclude applicable tax, which is shown before you pay.
            Paid plans renew monthly until cancelled; cancel any time here. See the <Link to="/terms">Terms of Service</Link>,{' '}
            <Link to="/refunds">Refund Policy</Link> and <Link to="/privacy">Privacy Policy</Link>. Billing questions: <a href={supportMailto('Billing question')}>{SUPPORT_EMAIL}</a>.
          </p>
        </div>
      </main>
    </div>
  );
}
