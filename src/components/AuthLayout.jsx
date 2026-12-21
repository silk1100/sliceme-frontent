// Shared frame for the sign-in pages (DESIGN.md): wordmark top left,
// one centred column with a visible title, the legal footer underneath.
import { useId } from 'react';
import { Link } from 'react-router-dom';
import SiteFooter from './SiteFooter';
import './AuthLayout.css';

export default function AuthLayout({ title, intro, children }) {
  return (
    <div className="auth-page brand-page">
      <header className="auth-header brand-container">
        <Link to="/" className="wordmark" aria-label="SLICE home">SLICE</Link>
      </header>
      <main className="auth-main">
        <div className="auth-column">
          <h1 className="display display--h2">{title}</h1>
          {intro && <p className="auth-intro">{intro}</p>}
          {children}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

// A labelled input. Every other prop goes to the <input>.
export function AuthField({ label, ...inputProps }) {
  const id = useId();
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="brand-field" {...inputProps} />
    </div>
  );
}

// Status messages: tone is 'error', 'ok' or 'info'.
export function AuthMessage({ tone = 'info', children }) {
  const role = tone === 'error' ? 'alert' : 'status';
  return <div className={`auth-msg auth-msg--${tone}`} role={role}>{children}</div>;
}
