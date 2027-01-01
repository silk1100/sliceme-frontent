// Titles and descriptions for search engines, one entry per public page.
// Used twice: tools/prerender.mjs writes them into each page's HTML at build
// time, and RouteEffects keeps them right while people click around.
// Every page listed here is prerendered; those with `sitemap` are in sitemap.xml.
import { SITE_URL } from './site';

export const PUBLIC_PAGES = {
  '/': {
    title: 'Email slicing tool for Klaviyo templates | SLICE',
    description:
      'Upload an email design. SLICE cuts it into sections, builds a Klaviyo drag-and-drop template or sends the slices to Braze or Mailchimp. Free for 10 emails a month.',
    // Link previews keep the brand line instead of the search title.
    shareTitle: 'SLICE · Email designs, cut clean',
    shareDescription: 'Upload an email design. SLICE finds every section and builds the template in Klaviyo.',
    sitemap: true
  },
  '/how-it-works': {
    title: 'Try the email slicing editor, no account needed | SLICE',
    description:
      'Slice a sample email in your browser: move cuts, split product rows into columns, name each section and download the slices as a ZIP. No account needed.',
    sitemap: true
  },
  '/guides/klaviyo': {
    title: 'Send email designs to Klaviyo as templates: setup guide | SLICE',
    description:
      'Connect Klaviyo, choose a base template, upload an email design and send it to Klaviyo as a drag-and-drop template. Setup, permissions and troubleshooting.',
    sitemap: true
  },
  '/terms': { title: 'Terms of Service | SLICE', description: 'The terms for using SLICE, the email design slicing tool.' },
  '/privacy': { title: 'Privacy Policy | SLICE', description: 'What SLICE collects, why, who it is shared with and how to have it deleted.' },
  '/cookies': { title: 'Cookie Policy | SLICE', description: 'What SLICE stores in your browser and why.' },
  '/refunds': { title: 'Refund Policy | SLICE', description: 'How to cancel a SLICE plan and when payments are refunded.' }
};

// Sign-in and app pages: kept out of search results.
const APP_TITLES = {
  '/login': 'Log in | SLICE',
  '/register': 'Create your account | SLICE',
  '/projects': 'Projects | SLICE',
  '/billing': 'Plan and billing | SLICE',
  '/account': 'Account | SLICE'
};

export const canonicalUrl = path => `${SITE_URL}${path}`;

export function pageMeta(pathname) {
  const path = pathname.replace(/\/+$/, '') || '/';
  const page = PUBLIC_PAGES[path];
  return page
    ? { ...page, canonical: canonicalUrl(path) }
    : { title: APP_TITLES[path] ?? 'SLICE', description: null, canonical: null };
}
