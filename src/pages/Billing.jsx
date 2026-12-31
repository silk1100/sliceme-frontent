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

// Plans differ only by emails per month, so every paid tier lists the same things.
// Brands and teammates are not limited on any plan.
const PAID_FEATURES = ['Slice editor and ZIP export', 'Unlimited brands and teammates', 'Cancel or change plan any time'];
const PLAN_FEATURES = {
  free: ['Slice editor and ZIP export', 'Unlimited brands and teammates', 'No card needed'],
  pro: PAID_FEATURES,
  growth: PAID_FEATURES,
  agency: PAID_FEATURES
};

// What each paid tier costs, shown on its card. Prices exclude tax, which
// Stripe adds at checkout from the customer's address. Keep in step with the
// prices in Stripe (lookup keys <plan>_monthly_v2 / <plan>_yearly_v2) and the
// backend catalogue. The backend says what can be bought (checkout_enabled,
// yearly_checkout_enabled).
const PLAN_PRICING = {
  pro: { monthly: 39, yearlyTotal: 390, note: 'For a brand sending a few campaigns a week.' },
  growth: { monthly: 99, yearlyTotal: 990, note: 'For busy brands and small agencies.' },
  agency: { monthly: 249, yearlyTotal: 2490, note: 'For agencies running many brands.' }
};

// Shown on every tier past Free, until these ship.
const COMING_SOON = [
  'ESP connectors (Braze, Klaviyo and more), coming soon'
];

const usd = amount => `$${amount.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 })}`;
const perMonthYearly = ({ yearlyTotal }) => usd(Math.round((yearlyTotal / 12) * 100) / 100);

// Tiers that can't be bought in the app yet: the button opens an email to us.
const CONTACT_TIERS = [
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

const monthsFree = ({ monthly, yearlyTotal }) => Math.round(12 - yearlyTotal / monthly);

const contactHref = (subject, body) => `${supportMailto(subject)}&body=${encodeURIComponent(body)}`;

function formatDate(value) {
  return value
    ? new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
    : null;
}

// The renewal terms, right above the button they apply to. Clicking the button
// is the agreement: SLICE is sold to businesses (see AGENTS.md in the backend),
// and the exact text shown is sent and stored with the purchase.
function RenewalTerms({ terms, action }) {
  return (
    <p className="billing-terms">
      <span>
        <strong>By clicking {action}, you agree:</strong> {terms}{' '}
        <Link to="/refunds">Refund Policy</Link>
      </span>
    </p>
  );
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
  // Plan key being bought, or 'portal', 'cancel' or 'switch', while waiting for the Stripe page.
  const [busy, setBusy] = useState(null);
  const [interval, setPlanInterval] = useState('monthly'); // how a new plan is billed
  const [switchOpen, setSwitchOpen] = useState(false);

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
      if (!['portal', 'cancel', 'switch'].includes(key) && !key.startsWith('change:')) trackEvent('checkout_started', { plan: key });
      window.location.assign(url);
    } catch (error) {
      setActionError(error.message || 'Could not open the payment page');
      setBusy(null);
      // 409: a subscription already exists, so this page is out of date.
      if (error.status === 409) load();
    }
  };

  const openPortal = () => goToStripe('portal', () => openBillingPortal('/billing'));
  const openCancel = () => goToStripe('cancel', () => openBillingPortal('/billing', { flow: 'cancel' }));
  const openSwitch = terms => goToStripe('switch', () => openBillingPortal('/billing', { flow: 'switch_yearly', agreedTerms: terms }));
  const openChangePlan = planKey => goToStripe(`change:${planKey}`, () => openBillingPortal('/billing', { flow: 'change_plan' }));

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
  // Only the workspace owner buys, changes or cancels the plan (Teams).
  const canManageBilling = overview.can_manage_billing !== false;
  const activePlanKey = usage?.plan_key ?? (current.is_paid ? current.plan_key : 'free');
  const activePlan = plans.find(plan => plan.key === activePlanKey);
  const notice = subscriptionNotice(current);
  const switchTerms = activePlan?.renewal_terms?.switch_yearly;
  const canSwitchToYearly = canManageBilling && current.is_paid && current.status === 'active' && !current.cancel_at_period_end
    && current.billing_interval === 'monthly' && Boolean(switchTerms);
  // Someone on an older, cheaper price would not save this much.
  const switchMonthsFree = PLAN_PRICING[activePlanKey] && current.price_id === activePlan?.price_id
    ? monthsFree(PLAN_PRICING[activePlanKey])
    : null;
  const canChooseInterval = canManageBilling && !isManaged && plans.some(plan => plan.yearly_checkout_enabled);
  const yearlyMonthsFree = monthsFree(PLAN_PRICING.pro);
  const freePlan = plans.find(plan => plan.key === 'free');
  const paidPlans = plans.filter(plan => plan.key !== 'free');
  // One renewal notice below the plans; clicking Upgrade agrees to it. Older
  // backends without it get each plan's own terms instead.
  const pageNotice = overview.renewal_notice || null;
  const showNotice = canManageBilling && Boolean(pageNotice) && !isManaged && overview.billing_configured;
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
          {!canManageBilling && (
            <div className="billing-notice" role="status">
              Your workspace’s plan is managed by its owner. Ask them if you need more emails. <Link to="/team">See your team</Link>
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
                {current.is_paid && !current.cancel_at_period_end && current.current_period_end && (
                  <div className="billing-dim">
                    Billed {current.billing_interval === 'yearly' ? 'yearly' : 'monthly'}, renews {formatDate(current.current_period_end)}
                  </div>
                )}
                {canSwitchToYearly && (
                  <button
                    type="button"
                    className="billing-switch"
                    onClick={() => setSwitchOpen(open => !open)}
                    aria-expanded={switchOpen}
                    disabled={busy !== null}
                  >
                    {`Switch to yearly${switchMonthsFree ? `, ${switchMonthsFree} months free` : ''}`}
                  </button>
                )}
              </div>
              {overview.stripe_portal_available && (
                <div className="billing-manage">
                  <button className="btn btn--quiet btn--sm" onClick={openPortal} disabled={busy !== null}>
                    {busy === 'portal' ? 'Opening…' : 'Manage billing'}
                  </button>
                  {/* Must stay a direct, visible way to cancel online. */}
                  {isManaged && !current.cancel_at_period_end && (
                    <button className="btn btn--quiet btn--sm" onClick={openCancel} disabled={busy !== null}>
                      {busy === 'cancel' ? 'Opening…' : 'Cancel plan'}
                    </button>
                  )}
                </div>
              )}
            </div>

            {canSwitchToYearly && switchOpen && (
              <>
                <RenewalTerms terms={switchTerms} action="Continue to switch" />
                <button
                  className="btn btn--primary btn--sm"
                  onClick={() => openSwitch(switchTerms)}
                  disabled={busy !== null}
                >
                  {busy === 'switch' ? 'Opening…' : 'Continue to switch'}
                </button>
              </>
            )}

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

          <p className="billing-intro">
            Every plan includes the full slicer, unlimited brands and unlimited teammates, who share the plan’s emails.
            Plans differ only in how many emails you slice each month.
          </p>

          {canChooseInterval && (
            <fieldset className="billing-interval">
              <legend>Billing period</legend>
              {['monthly', 'yearly'].map(value => (
                <label key={value}>
                  <input
                    type="radio"
                    name="billing-interval"
                    value={value}
                    checked={interval === value}
                    onChange={() => setPlanInterval(value)}
                    disabled={busy !== null}
                  />
                  <span>{value === 'monthly' ? 'Monthly' : `Yearly, ${yearlyMonthsFree} months free`}</span>
                </label>
              ))}
            </fieldset>
          )}

          {freePlan && (
            <section className={`billing-panel billing-bar ${activePlanKey === 'free' ? 'active' : ''}`}>
              <div className="billing-bar-main">
                <h2 className="billing-bar-label">Free</h2>
                <span><strong>$0</strong> forever</span>
                <span>{freePlan.monthly_quota.toLocaleString('en-US')} emails per month</span>
                {PLAN_FEATURES.free.map(feature => <span key={feature} className="billing-bar-dim">{feature}</span>)}
              </div>
              {activePlanKey === 'free' && <span className="billing-current">Your plan</span>}
            </section>
          )}

          <div className="billing-plans">
            {paidPlans.map(plan => {
              const isActive = plan.key === activePlanKey;
              const pricing = PLAN_PRICING[plan.key];
              const canChooseYearly = Boolean(plan.yearly_checkout_enabled) && !isManaged;
              const yearly = canChooseYearly && interval === 'yearly';
              const terms = plan.renewal_terms?.[yearly ? 'yearly' : 'monthly'];
              const canBuy = canManageBilling && (yearly || plan.checkout_enabled) && Boolean(terms) && overview.billing_configured && !isManaged;
              // A paying customer moves between paid plans in Stripe's plan picker.
              const canChange = canManageBilling && isManaged && current.is_paid && plan.key !== 'free' && plan.checkout_enabled;
              return (
                <section key={plan.key} className={`billing-panel billing-plan ${isActive ? 'active' : ''}`}>
                  <h2 className="display display--h3">{plan.label}</h2>
                  {pricing ? (
                    <div className="billing-price">
                      <strong>{usd(yearly ? pricing.yearlyTotal : pricing.monthly)}</strong>{' '}
                      {yearly ? 'per year' : 'per month'}
                      <span className="billing-price-tax">
                        {yearly ? `plus applicable tax; works out at ${perMonthYearly(pricing)}/month` : 'plus applicable tax'}
                      </span>
                      {!yearly && plan.yearly_checkout_enabled && (
                        <span className="billing-price-alt">or {perMonthYearly(pricing)}/month billed yearly</span>
                      )}
                    </div>
                  ) : (
                    <div className="billing-price"><strong>$0</strong> forever</div>
                  )}
                  <div className="billing-quota-line">{plan.monthly_quota.toLocaleString('en-US')} emails per month</div>
                  {pricing?.note && <p className="billing-plan-note">{pricing.note}</p>}
                  <ul>
                    {(PLAN_FEATURES[plan.key] ?? []).map(feature => (
                      <li key={feature}>{feature}</li>
                    ))}
                    {plan.key !== 'free' && COMING_SOON.map(line => <li key={line} className="billing-soon">{line}</li>)}
                  </ul>
                  {isActive ? (
                    <div className="billing-current">Your plan</div>
                  ) : canBuy ? (
                    <>
                      {!pageNotice && <RenewalTerms terms={terms} action={`Upgrade to ${plan.label}`} />}
                      <button
                        className="btn btn--primary"
                        onClick={() => goToStripe(plan.key, () => startCheckout(plan.key, yearly ? 'yearly' : 'monthly', pageNotice || terms))}
                        disabled={busy !== null}
                      >
                        {busy === plan.key ? 'Opening…' : `Upgrade to ${plan.label}`}
                      </button>
                    </>
                  ) : canChange ? (
                    <button
                      className="btn btn--quiet"
                      onClick={() => openChangePlan(plan.key)}
                      disabled={busy !== null}
                    >
                      {busy === `change:${plan.key}` ? 'Opening…' : `Switch to ${plan.label}`}
                    </button>
                  ) : plan.key !== 'free' && !isManaged && canManageBilling ? (
                    <div className="billing-dim">Not available yet</div>
                  ) : null}
                </section>
              );
            })}

          </div>

          {showNotice && (
            <p className="billing-terms billing-terms--page">
              <span>{pageNotice} <Link to="/terms">Terms of Service</Link> · <Link to="/refunds">Refund Policy</Link></span>
            </p>
          )}

          {CONTACT_TIERS.map(tier => (
            <section key={tier.key} className="billing-panel billing-bar">
              <div className="billing-bar-main">
                <h2 className="billing-bar-label">{tier.label}</h2>
                <span><strong>{tier.price}</strong> {tier.unit}</span>
                <span>{tier.summary}</span>
                {tier.features.map(feature => <span key={feature} className="billing-bar-dim">{feature}</span>)}
              </div>
              <a className="btn btn--quiet btn--sm" href={contactHref(tier.subject, tier.body)}>{tier.action}</a>
            </section>
          ))}
          <p className="billing-legal">
            Prices are in US dollars and exclude applicable tax, which is shown before you pay.
            Paid plans renew automatically until cancelled; cancel any time here. See the <Link to="/terms">Terms of Service</Link>,{' '}
            <Link to="/refunds">Refund Policy</Link> and <Link to="/privacy">Privacy Policy</Link>. Payments are sold through Link, Stripe’s checkout, which sends your receipts. Billing questions: <a href={supportMailto('Billing question')}>{SUPPORT_EMAIL}</a>.
          </p>
        </div>
      </main>
    </div>
  );
}
