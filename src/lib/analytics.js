// Visitor statistics with Umami (no cookies, nothing stored in the browser).
// Off unless VITE_UMAMI_WEBSITE_ID is set, and only on the live domain, so
// local work and Netlify previews are not counted.
//
// Addresses are cleaned before sending: sign-in links carry one-time codes and
// editor links carry project IDs, and neither may leave the site. For the same
// reason Umami's automatic tracking is off. Never send emails, file names or
// account IDs from here; the Privacy Policy says we don't.
import { SITE_URL } from './site';

const WEBSITE_ID = import.meta.env.VITE_UMAMI_WEBSITE_ID;
const SCRIPT_URL = 'https://cloud.umami.is/script.js';
const CAMPAIGN_PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

const enabled = Boolean(WEBSITE_ID)
  && typeof window !== 'undefined'
  && window.location.hostname === new URL(SITE_URL).hostname;

let queue = [];
let started = false;
let firstView = true;

function start() {
  started = true;
  const script = document.createElement('script');
  script.async = true;
  script.src = SCRIPT_URL;
  script.dataset.websiteId = WEBSITE_ID;
  script.dataset.autoTrack = 'false';
  script.onload = () => {
    const waiting = queue;
    queue = null; // loaded: send directly from now on
    waiting.forEach(deliver);
  };
  script.onerror = () => { queue = []; }; // blocked by the visitor: carry on without
  document.head.appendChild(script);
}

function deliver(fields) {
  try {
    window.umami?.track(props => ({ ...props, ...fields }));
  } catch {
    /* statistics must never break the app */
  }
}

function send(fields) {
  if (!enabled) return;
  if (!started) start();
  if (queue) queue.push(fields);
  else deliver(fields);
}

const cleanPath = pathname => pathname.replace(/^\/editor\/.+/, '/editor/project');

function campaignQuery() {
  const all = new URLSearchParams(window.location.search);
  const kept = new URLSearchParams();
  CAMPAIGN_PARAMS.forEach(key => { if (all.get(key)) kept.set(key, all.get(key)); });
  const query = kept.toString();
  return query ? `?${query}` : '';
}

// Where the visitor came from: the site only, and only for their first page.
function externalReferrer() {
  try {
    const { origin } = new URL(document.referrer);
    return origin === window.location.origin ? '' : origin;
  } catch {
    return '';
  }
}

export function trackPageview(pathname) {
  if (!enabled) return;
  send({
    url: cleanPath(pathname) + campaignQuery(),
    referrer: firstView ? externalReferrer() : '',
    title: document.title
  });
  firstView = false;
}

// name: 'signup', 'upload', 'export', 'demo_export', 'checkout_started', 'subscribed'
export function trackEvent(name, data) {
  if (!enabled) return;
  send({
    url: cleanPath(window.location.pathname),
    referrer: '',
    title: document.title,
    name,
    ...(data ? { data } : {})
  });
}
