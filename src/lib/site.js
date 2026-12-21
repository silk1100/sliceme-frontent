// Site-wide names and contacts. Change them here, not in the pages.
export const PRODUCT = 'SLICE';
export const COMPANY = 'SLICE LLC';
export const SUPPORT_EMAIL = 'support@sliceme.io';
export const SITE_URL = 'https://sliceme.io';
export const LEGAL_UPDATED = 'December 20, 2026';

export const supportMailto = (subject = 'SLICE support') =>
  `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;
