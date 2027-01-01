// Used only at build time by tools/prerender.mjs: turns a public page into HTML.
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AppRoutes } from './App';

export { PUBLIC_PAGES, canonicalUrl } from './lib/pages';
export { COMPANY, PRODUCT, SITE_URL, SUPPORT_EMAIL } from './lib/site';
export { LANDING_FAQ } from './lib/landingFaq';

export const render = path => renderToString(
  <StaticRouter location={path}>
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  </StaticRouter>
);
