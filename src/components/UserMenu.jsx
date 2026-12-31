// The account button at the bottom of the rail and its menu: who is signed in,
// then Profile, Team, Plan and Log out. The page you are on is ticked. Menu
// keyboard rules: Enter/Space/Down opens and focuses the first item, Up
// focuses the last, arrows and Home/End move, Escape or Tab closes, focus
// goes back to the button.

import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

const stroke = { stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' };

const ITEMS = [
  { to: '/account', label: 'Profile', match: path => path.startsWith('/account') },
  { to: '/team', label: 'Team', match: path => path.startsWith('/team') },
  { to: '/billing', label: 'Plan', match: path => path.startsWith('/billing') }
];

function displayName(user) {
  const meta = user?.user_metadata || {};
  const name = [meta.full_name, meta.name, meta.display_name].find(v => typeof v === 'string' && v.trim());
  return name ? name.trim() : null;
}

export default function UserMenu({ user, pathname, guard, onSignOut, signingOut, signOutError }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const focusOnOpen = useRef('first');
  const menuId = useId();

  const name = displayName(user);
  const email = user?.email || '';
  const firstName = name ? name.split(/\s+/)[0] : null;
  const active = ITEMS.some(item => item.match(pathname));

  const items = () => [...(menuRef.current?.querySelectorAll('[role="menuitem"]') || [])];

  const close = ({ returnFocus = true } = {}) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  };

  const openMenu = (where = 'first') => {
    focusOnOpen.current = where;
    setOpen(true);
  };

  // Focus an item when the menu opens.
  useEffect(() => {
    if (!open) return;
    const list = items();
    (focusOnOpen.current === 'last' ? list[list.length - 1] : list[0])?.focus();
  }, [open]);

  // Click or tap outside closes without stealing focus.
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = event => {
      if (!menuRef.current?.contains(event.target) && !buttonRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const onButtonKeyDown = event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); openMenu('first'); }
    if (event.key === 'ArrowUp') { event.preventDefault(); openMenu('last'); }
  };

  const onMenuKeyDown = event => {
    const list = items();
    const index = list.indexOf(document.activeElement);
    const move = next => { event.preventDefault(); list[(next + list.length) % list.length]?.focus(); };
    if (event.key === 'ArrowDown') move(index + 1);
    else if (event.key === 'ArrowUp') move(index - 1);
    else if (event.key === 'Home') move(0);
    else if (event.key === 'End') move(list.length - 1);
    else if (event.key === 'Escape') { event.preventDefault(); close(); }
    else if (event.key === 'Tab') close({ returnFocus: false });
  };

  return (
    <div className="user-menu">
      <button
        ref={buttonRef}
        type="button"
        className={`sidebar-item user-menu-button ${active ? 'active' : ''} ${open ? 'is-open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? close() : openMenu('first'))}
        onKeyDown={onButtonKeyDown}
        title={signOutError || email}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <circle cx="9" cy="6" r="3.25" {...stroke} />
          <path d="M2.75 16C3.5 12.75 6 11.25 9 11.25S14.5 12.75 15.25 16" {...stroke} />
        </svg>
        <span className="user-menu-button-label">{firstName || 'Account'}</span>
      </button>

      {signOutError && <span className="visually-hidden" role="alert">{signOutError}</span>}
      {open && (
        <div ref={menuRef} id={menuId} className="user-menu-popover" role="menu" aria-label="Account" onKeyDown={onMenuKeyDown}>
          <div className="user-menu-who" role="presentation">
            {name && <div className="user-menu-name">{name}</div>}
            <div className="user-menu-email">{email}</div>
          </div>
          {ITEMS.map(item => {
            const current = item.match(pathname);
            return (
              <Link
                key={item.to}
                to={item.to}
                role="menuitem"
                tabIndex={-1}
                className="user-menu-item"
                aria-current={current ? 'page' : undefined}
                onClick={event => { guard(event); if (!event.defaultPrevented) setOpen(false); }}
              >
                <span>{item.label}</span>
                {current && (
                  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                    <path d="M2.75 7.25L5.75 10.25L11.25 3.75" {...stroke} />
                  </svg>
                )}
              </Link>
            );
          })}
          <div className="user-menu-divider" role="separator" />
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="user-menu-item"
            onClick={() => { setOpen(false); onSignOut(); }}
            disabled={signingOut}
          >
            <span>{signingOut ? 'Logging out…' : 'Log out'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
