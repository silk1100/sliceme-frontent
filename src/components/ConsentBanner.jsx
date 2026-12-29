// Asks before visit recordings start (lib/recording.js). Shown on the pages we
// would record until the visitor answers, and from "Cookie settings" in the
// footer. Accept and Decline look the same on purpose.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { choose, getChoice, isRecordedPage, isSettingsOpen, subscribe } from '../lib/recording';
import './ConsentBanner.css';

export default function ConsentBanner() {
  const { pathname } = useLocation();
  const { session, loading } = useAuth();
  const choice = useSyncExternalStore(subscribe, getChoice);
  const open = useSyncExternalStore(subscribe, isSettingsOpen);
  const headingRef = useRef(null);

  useEffect(() => {
    if (open) headingRef.current?.focus();
  }, [open]);

  const ask = choice === null && !loading && !session && isRecordedPage(pathname);
  if (!open && !ask) return null;

  return (
    <section className="consent panel" aria-labelledby="consent-title">
      <h2 id="consent-title" className="display display--h3" tabIndex={-1} ref={headingRef}>
        Can we record your visit?
      </h2>
      <p>
        Microsoft Clarity would record clicks, scrolling and mouse movement on our home page and editor demo, so we can
        fix what’s confusing. It uses cookies. Designs you open are not recorded. <Link to="/cookies" className="text-link">Cookie Policy</Link>
      </p>
      {open && choice && (
        <p className="consent-current">Your current choice: {choice === 'yes' ? 'accepted' : 'declined'}</p>
      )}
      <div className="consent-actions">
        <button type="button" className="btn btn--quiet btn--sm" onClick={() => choose('no')}>Decline</button>
        <button type="button" className="btn btn--quiet btn--sm" onClick={() => choose('yes')}>Accept</button>
      </div>
    </section>
  );
}
