// App navigation rail, shown on every signed-in page: the main destinations at
// the top, Help and the account menu (profile, plan, sign out) at the bottom.
//
// confirmLeave (optional): called before any navigation from the rail; return
// false to stay on the page, or a promise to finish work first (the editor
// uses it to save pending slices).

import { Link, useLocation } from 'react-router-dom';
import UserMenu from './UserMenu';
import GettingStarted from './GettingStarted';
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
    to: '/brands',
    label: 'Brands',
    match: path => path.startsWith('/brands'),
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <path d="M3 3h5.5L15 9.5 9.5 15 3 8.5z" {...stroke} />
        <circle cx="6.2" cy="6.2" r="1.2" {...stroke} />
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
    <>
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
        <UserMenu
          user={user}
          pathname={pathname}
          guard={guard}
          onSignOut={handleSignOut}
          signingOut={busy}
          signOutError={error}
        />
      )}
    </aside>
    {user && <GettingStarted />}
    </>
  );
}
