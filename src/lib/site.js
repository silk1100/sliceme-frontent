// Site-wide names and contacts. Change them here, not in the pages.
export const PRODUCT = 'SLICE';
export const COMPANY = 'SLICE LLC';
export const COMPANY_LOCATION = 'California, USA'; // add a business address here if you have one
export const SUPPORT_EMAIL = 'support@sliceme.io';
export const SITE_URL = 'https://sliceme.io';
export const UMAMI_WEBSITE_ID = '8085114c-f14e-485b-af4e-2008045bab49'; // public, not a secret; '' turns statistics off
export const CLARITY_PROJECT_ID = '100dn4wrej3'; // public too; '' turns recordings off (lib/recording.js)
export const LEGAL_UPDATED = 'December 28, 2026';

export const supportMailto = (subject = 'SLICE support') =>
  `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;
