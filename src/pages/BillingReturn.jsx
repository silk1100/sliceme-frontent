import { useState, useEffect } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import { getBillingOverview } from '../lib/api';
import { trackEvent } from '../lib/analytics';
import { SUPPORT_EMAIL } from '../lib/site';
import './Billing.css';

const POLL_INTERVAL_MS = 2000;
const POLL_TIMEOUT_MS = 40000;

/**
 * Stripe sends people here after Checkout. The address alone does not prove a
 * payment, so wait until the backend reports the paid plan.
 */
export default function BillingReturn() {
  const [searchParams] = useSearchParams();
  const result = searchParams.get('status');
  const [phase, setPhase] = useState('waiting'); // waiting | active | delayed

  useEffect(() => {
    if (result !== 'success') return undefined;
    const controller = new AbortController();
    const deadline = Date.now() + POLL_TIMEOUT_MS;
    let timer = null;

    const poll = async () => {
      try {
        const overview = await getBillingOverview({ signal: controller.signal });
        if (controller.signal.aborted) return;
        if (overview.current.is_paid) {
          setPhase('active');
          trackEvent('subscribed', { plan: overview.current.plan_key });
          return;
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Failed to check the subscription:', error);
      }
      if (Date.now() >= deadline) {
        setPhase('delayed');
        return;
      }
      timer = setTimeout(poll, POLL_INTERVAL_MS);
    };
    poll();

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [result]);

  if (result !== 'success' && result !== 'cancelled') {
    return <Navigate to="/billing" replace />;
  }

  const messages = {
    cancelled: ['Checkout cancelled', 'Your plan has not changed and you have not been charged.'],
    waiting: ['Confirming your plan…', 'This usually takes a few seconds.'],
    active: ['Your plan is active', 'Your new email limit is ready to use.'],
    delayed: [
      'Still confirming your plan',
      `This is taking longer than usual. Check your plan again in a few minutes. You do not need to pay again. If it still hasn't updated, email ${SUPPORT_EMAIL}.`
    ]
  };
  const state = result === 'cancelled' ? 'cancelled' : phase;
  const [title, text] = messages[state];

  return (
    <div className="billing-page">
      <Sidebar />
      <main>
        <div className="billing-content billing-result" role="status">
          <h1 className="display display--h2">{title}</h1>
          <p>{text}</p>
          {state !== 'waiting' && (
            <div className="billing-actions">
              {state === 'active' && <Link to="/projects" className="btn btn--primary">Go to your projects</Link>}
              <Link to="/billing" className="btn btn--quiet btn--sm">View your plan</Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
