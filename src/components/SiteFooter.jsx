// Small footer for public pages: legal links, contact, copyright.
import { Link } from 'react-router-dom';
import { COMPANY, COMPANY_LOCATION, SUPPORT_EMAIL, supportMailto } from '../lib/site';
import { openSettings } from '../lib/recording';
import './SiteFooter.css';

export default function SiteFooter() {
  return (
    <footer className="site-footer brand-container" aria-label="Site links, legal and contact">
      <nav className="site-footer-links" aria-label="Site and legal">
        <Link to="/how-it-works">Try the editor</Link>
        <Link to="/guides/klaviyo">Klaviyo guide</Link>
        <Link to="/terms">Terms</Link>
        <Link to="/privacy">Privacy</Link>
        <Link to="/cookies">Cookies</Link>
        <Link to="/refunds">Refunds</Link>
        <button type="button" onClick={openSettings}>Cookie settings</button>
        <a href={supportMailto()}>{SUPPORT_EMAIL}</a>
      </nav>
      <p className="site-footer-legal">© {new Date().getFullYear()} {COMPANY}, {COMPANY_LOCATION}</p>
    </footer>
  );
}
