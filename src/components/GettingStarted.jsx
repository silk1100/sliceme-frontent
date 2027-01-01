// Getting started: a small checklist in the corner for new workspace owners
// (GET /onboarding decides who sees it). Steps tick from what really happened
// in the workspace: a project exists, a Klaviyo brand is connected (or the
// owner said they don't use Klaviyo), a teammate joined or was invited.
// Closing it hides it for good.

import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { getOnboarding, updateOnboarding } from '../lib/api';
import { KLAVIYO_INSTALL_PATH } from '../pages/KlaviyoInstall';
import './GettingStarted.css';

const SHOWN_ON = ['/projects', '/brands', '/team'];
const OPENED_KEY = 'slice.gettingStartedOpened';
export const UPLOAD_EVENT = 'slice:open-upload';

const STEPS = [
  { key: 'sliced', title: 'Slice your first email' },
  { key: 'klaviyo', title: 'Connect Klaviyo' },
  { key: 'team', title: 'Invite your team' }
];

export default function GettingStarted() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [status, setStatus] = useState(null);
  const [open, setOpen] = useState(() => {
    try { return !sessionStorage.getItem(OPENED_KEY); } catch { return true; }
  });
  const [busy, setBusy] = useState(false);
  const visible = SHOWN_ON.includes(pathname);

  const refresh = useCallback(() => {
    getOnboarding().then(setStatus).catch(() => {});
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [visible, refresh]);

  useEffect(() => {
    if (open) { try { sessionStorage.setItem(OPENED_KEY, '1'); } catch { /* storage unavailable */ } }
  }, [open]);

  if (!visible || !status?.show) return null;

  const { steps } = status;
  const done = STEPS.filter(s => steps[s.key]).length;
  const next = STEPS.find(s => !steps[s.key])?.key;

  const save = async body => {
    setBusy(true);
    try { setStatus(await updateOnboarding(body)); } catch { /* keep the current view */ } finally { setBusy(false); }
  };

  const upload = () => {
    if (pathname === '/projects') window.dispatchEvent(new Event(UPLOAD_EVENT));
    else navigate('/projects');
  };

  const body = {
    sliced: (
      <>
        <p>Upload an email design and SLICE cuts it into ready-to-use slices in seconds.</p>
        <button type="button" className="btn btn--primary btn--sm" onClick={upload}>Upload an email</button>
      </>
    ),
    klaviyo: (
      <>
        <p>Using Klaviyo? Connect it once and send slices straight in as drag-and-drop templates.</p>
        <div className="gs-actions">
          <button type="button" className="btn btn--primary btn--sm" onClick={() => navigate(KLAVIYO_INSTALL_PATH)}>Connect Klaviyo</button>
          <button type="button" className="gs-link" onClick={() => save({ skip_klaviyo: true })} disabled={busy}>I don’t use Klaviyo</button>
        </div>
      </>
    ),
    team: (
      <>
        <p>Teammates are free on every plan. They share your projects, brands and monthly emails.</p>
        <Link className="btn btn--primary btn--sm" to="/team">Invite teammates</Link>
      </>
    )
  };

  return (
    <div className="gs" aria-live="polite">
      {open && (
        <section className="gs-panel" aria-label="Get started">
          <div className="gs-head">
            <div>
              <h2>{status.complete ? 'You’re set up' : 'Get started'}</h2>
              <p className="gs-count">{done} of {STEPS.length} done</p>
            </div>
            <div className="gs-head-actions">
              <button type="button" className="gs-icon" onClick={() => setOpen(false)} aria-label="Minimise">
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
              <button type="button" className="gs-icon" onClick={() => save({ close: true })} aria-label="Close for good" disabled={busy}>
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
              </button>
            </div>
          </div>
          <div className="gs-cuts" aria-hidden="true">
            {STEPS.map(s => <span key={s.key} className={steps[s.key] ? 'is-done' : ''} />)}
          </div>
          {status.complete ? (
            <div className="gs-done">
              <p>Every step is done. Close this whenever you like.</p>
              <button type="button" className="btn btn--quiet btn--sm" onClick={() => save({ close: true })} disabled={busy}>Close</button>
            </div>
          ) : (
            <ol className="gs-steps">
              {STEPS.map(s => {
                const isDone = steps[s.key];
                const skipped = s.key === 'klaviyo' && status.klaviyo_skipped;
                return (
                  <li key={s.key} className={`gs-step ${isDone ? 'is-done' : ''} ${s.key === next ? 'is-next' : ''}`}>
                    <span className="gs-tick" aria-hidden="true">
                      {isDone && <svg width="12" height="12" viewBox="0 0 12 12"><path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                    </span>
                    <div className="gs-step-main">
                      <div className="gs-step-title">
                        {s.title}
                        <span className="visually-hidden">{isDone ? (skipped ? ', skipped' : ', done') : ''}</span>
                        {skipped && (
                          <button type="button" className="gs-link gs-undo" onClick={() => save({ skip_klaviyo: false })} disabled={busy}>Undo skip</button>
                        )}
                      </div>
                      {s.key === next && <div className="gs-step-body">{body[s.key]}</div>}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}
      {!open && (
        <button type="button" className="gs-pill" onClick={() => setOpen(true)} aria-expanded="false">
          <span className="gs-pill-dot" aria-hidden="true" />
          {status.complete ? 'You’re set up' : 'Get started'}
          <span className="gs-pill-count">{done}/{STEPS.length}</span>
        </button>
      )}
    </div>
  );
}
