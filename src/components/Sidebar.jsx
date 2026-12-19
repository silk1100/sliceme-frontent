import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { clearUserSession } from '../lib/sessionStore';
import './Sidebar.css';

export default function Sidebar({
  showTrash = false,
  trashEnabled = false,
  onTrashClick = null,
  showBack = false,
  onBackClick = null
}) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const handleLogout = async () => {
    if (busy || !user) return;
    setBusy(true);
    setError(null);
    try {
      await clearUserSession(user.id);
      await signOut();
      navigate('/login?reason=signed-out', { replace: true });
    } catch (err) {
      setError(err.message || 'Sign-out failed');
      setBusy(false);
    }
  };

  return (
    <aside className="sidebar">
      <div className="logo-mark">
        <span></span>
      </div>

      {showBack ? (
        <button className="sidebar-btn" onClick={onBackClick} title="Back to library">
          <svg width="14" height="12" viewBox="0 0 14 12" fill="none">
            <path d="M6 1L1 6L6 11M1 6H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
      ) : (
        <Link to="/upload" className="sidebar-btn" title="Upload new">
          <div className="icon-upload"></div>
        </Link>
      )}

      {showTrash && (
        <button
          className={`sidebar-btn trash-btn ${trashEnabled ? 'enabled' : ''}`}
          onClick={trashEnabled ? onTrashClick : null}
          title="Delete selected"
          disabled={!trashEnabled}
        >
          <div className="icon-trash"></div>
        </button>
      )}

      {user && (
        <Link
          to="/billing"
          className={`sidebar-btn billing-link ${pathname.startsWith('/billing') ? 'active' : ''}`}
          title="Plan and billing"
          aria-label="Plan and billing"
        >
          <svg width="16" height="12" viewBox="0 0 16 12" fill="none" aria-hidden="true">
            <rect x="0.75" y="0.75" width="14.5" height="10.5" rx="1" stroke="currentColor" strokeWidth="1.5" />
            <path d="M1 4.25H15" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </Link>
      )}

      {user && (
        <button
          className="sidebar-btn logout-btn"
          onClick={handleLogout}
          disabled={busy}
          title={error || 'Logout'}
        >
          <div className="icon-logout"></div>
        </button>
      )}
    </aside>
  );
}
