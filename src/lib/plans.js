// Plans as the public site shows them: the homepage picker, search-engine
// facts and llms.txt all read this list. Prices and allowances match the Plan
// page and the backend's plans (AGENTS.md, "Plans v2").
export const PLANS = [
  { key: 'free', name: 'Free', price: 0, emails: 10, note: 'No card needed' },
  { key: 'pro', name: 'Pro', price: 39, emails: 100, note: 'For a brand sending a few campaigns a week' },
  { key: 'growth', name: 'Growth', price: 99, emails: 400, note: 'For busy brands and small agencies' },
  { key: 'agency', name: 'Agency', price: 249, emails: 1500, note: 'For agencies running many brands' },
];
