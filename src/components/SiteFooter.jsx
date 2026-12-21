// Small footer for public pages: legal links, contact, copyright.
import { Link } from 'react-router-dom';
import { COMPANY, COMPANY_LOCATION, SUPPORT_EMAIL, supportMailto } from '../lib/site';
import './SiteFooter.css';

export default function SiteFooter({ tone = 'dark' }) {
  return (
    <footer className={`site-footer site-footer--${tone}`} aria-label="Legal and contact">
      <Link to="/terms">Terms</Link>
      <span aria-hidden="true">·</span>
      <Link to="/privacy">Privacy</Link>
      <span aria-hidden="true">·</span>
      <Link to="/cookies">Cookies</Link>
      <span aria-hidden="true">·</span>
      <Link to="/refunds">Refunds</Link>
      <span aria-hidden="true">·</span>
      <a href={supportMailto()}>{SUPPORT_EMAIL}</a>
      <span aria-hidden="true">·</span>
      <span>© {new Date().getFullYear()} {COMPANY}, {COMPANY_LOCATION}</span>
    </footer>
  );
}
