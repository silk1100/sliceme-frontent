// 404: any address the app doesn't know.
import { Link, useLocation } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { useAuth } from '../hooks/useAuth';
import { PRODUCT, supportMailto } from '../lib/site';
import './Legal.css';

export default function NotFound() {
  const { session } = useAuth();
  const { pathname } = useLocation();
  return (
    <div className="legal-page brand-page">
      <header className="legal-header brand-container">
        <Link to="/" className="wordmark" aria-label={`${PRODUCT} home`}>{PRODUCT}</Link>
      </header>
      <main className="notfound-main brand-container">
        <h1 className="display display--h1">Page not found</h1>
        <p className="lede">There’s nothing at <code>{pathname}</code>. The link may be old or mistyped.</p>
        <div className="notfound-links">
          {session
            ? <Link to="/projects" className="btn btn--primary btn--lg">Go to your projects</Link>
            : <Link to="/" className="btn btn--primary btn--lg">Go to the home page</Link>}
          <a href={supportMailto('Broken link on SLICE')} className="text-link">Report a broken link</a>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
