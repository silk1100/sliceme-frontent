// Landing pricing: move the slider to the number of emails you send a month
// and the plan that fits lights up. Prices and allowances match the Plan page.
import { useState } from 'react';
import './PlanPicker.css';

const PLANS = [
  { key: 'free', name: 'Free', price: 0, emails: 10, note: 'No card needed' },
  { key: 'pro', name: 'Pro', price: 39, emails: 100, note: 'For a brand sending a few campaigns a week' },
  { key: 'growth', name: 'Growth', price: 99, emails: 400, note: 'For busy brands and small agencies' },
  { key: 'agency', name: 'Agency', price: 249, emails: 1500, note: 'For agencies running many brands' },
];

const STOPS = [10, 25, 50, 100, 150, 200, 300, 400, 600, 800, 1000, 1250, 1500, 2000];

export default function PlanPicker() {
  const [stop, setStop] = useState(5);
  const emails = STOPS.at(stop);
  const fit = PLANS.find(plan => emails <= plan.emails) || null;
  const more = stop === STOPS.length - 1;

  let summary;
  if (!fit) summary = 'That’s Enterprise: more emails, and a model trained on your own designs.';
  else if (fit.price === 0) summary = 'Free covers it. No card needed.';
  else summary = `${fit.name} fits: $${fit.price} a month, about $${(fit.price / fit.emails).toFixed(2)} an email when you use all ${fit.emails.toLocaleString('en-US')}.`;

  return (
    <div className="plan-picker">
      <div className="plan-picker-ask">
        <label htmlFor="plan-emails">How many emails do you build a month?</label>
        <output htmlFor="plan-emails" className="plan-picker-n">{emails.toLocaleString('en-US')}{more ? '+' : ''}</output>
        <input
          id="plan-emails"
          type="range"
          min="0"
          max={STOPS.length - 1}
          step="1"
          value={stop}
          aria-valuetext={`${emails}${more ? ' or more' : ''} emails a month`}
          onChange={event => setStop(Number(event.target.value))}
        />
        <p className="plan-picker-summary" aria-live="polite">{summary}</p>
      </div>
      <ul className="plan-picker-plans">
        {PLANS.map(plan => (
          <li key={plan.key} className={`panel plan-picker-plan ${fit?.key === plan.key ? 'is-fit' : ''}`}>
            <h3 className="display display--h3">{plan.name}</h3>
            <p className="plan-picker-price"><span>${plan.price}</span> a month</p>
            <p className="plan-picker-emails">{plan.emails.toLocaleString('en-US')} emails a month</p>
            <p className="plan-picker-note">{plan.note}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
