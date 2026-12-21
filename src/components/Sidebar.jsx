// App navigation rail, shown on every signed-in page.
//
// confirmLeave (optional): called before any navigation from the rail; return
// false to stay on the page, or a promise to finish work first (the editor
// uses it to save pending slices).

import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useSignOut } from '../hooks/useSignOut';
import { SUPPORT_EMAIL, supportMailto } from '../lib/site';
import './Sidebar.css';

const stroke = { stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' };

const NAV = [
  {
    to: '/projects',
    label: 'Projects',
    match: path => path.startsWith('/projects') || path.startsWith('/editor'),
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <rect x="2" y="2" width="6" height="6" rx="1" {...stroke} />
        <rect x="10" y="2" width="6" height="6" rx="1" {...stroke} />
        <rect x="2" y="10" width="6" height="6" rx="1" {...stroke} />
        <rect x="10" y="10" width="6" height="6" rx="1" {...stroke} />
      </svg>
    )
  },
  {
    to: '/billing',
    label: 'Plan',
    match: path => path.startsWith('/billing'),
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <rect x="1.75" y="3.75" width="14.5" height="10.5" rx="1" {...stroke} />
        <path d="M2 7.25H16" {...stroke} />
        <path d="M4.5 11H7.5" {...stroke} />
      </svg>
    )
  },
  {
    to: '/account',
    label: 'Account',
    match: path => path.startsWith('/account'),
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="6" r="3.25" {...stroke} />
        <path d="M2.75 16C3.5 12.75 6 11.25 9 11.25S14.5 12.75 15.25 16" {...stroke} />
      </svg>
    )
  }
];

export default function Sidebar({ confirmLeave }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { signOut, busy, error } = useSignOut();

  // confirmLeave may return a promise (the editor saving on the way out):
  // links go ahead at once, sign out waits for it.
  const guard = event => {
    if (confirmLeave && confirmLeave() === false) event.preventDefault();
  };

  const handleSignOut = async () => {
    if (confirmLeave && !(await confirmLeave())) return;
    signOut();
  };

  return (
    <aside className="sidebar" aria-label="App navigation">
      <Link to="/projects" className="sidebar-logo" onClick={guard} aria-label="SLICE: go to projects">
        <span className="sidebar-wordmark" aria-hidden="true">SLICE</span>
      </Link>

      <nav className="sidebar-nav" aria-label="Main">
        {NAV.map(item => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={guard}
              className={`sidebar-item ${active ? 'active' : ''}`}
              aria-current={active ? 'page' : undefined}
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <a
        className="sidebar-item sidebar-help"
        href={supportMailto('Help with SLICE')}
        title={`Email ${SUPPORT_EMAIL}`}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <circle cx="9" cy="9" r="7.25" {...stroke} />
          <path d="M6.9 7C7.1 5.9 8 5.25 9.05 5.25C10.25 5.25 11.1 6.05 11.1 7.1C11.1 8.6 9 8.7 9 10.4" {...stroke} />
          <circle cx="9" cy="12.9" r="0.6" fill="currentColor" />
        </svg>
        <span>Help</span>
      </a>

      {user && (
        <button
          type="button"
          className="sidebar-item sidebar-signout"
          onClick={handleSignOut}
          disabled={busy}
          title={error || 'Sign out'}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M7 2.75H3.75V15.25H7" {...stroke} />
            <path d="M11.5 5.5L15 9L11.5 12.5M15 9H6.5" {...stroke} />
          </svg>
          <span>{busy ? 'Signing out' : 'Sign out'}</span>
        </button>
      )}
    </aside>
  );
}
