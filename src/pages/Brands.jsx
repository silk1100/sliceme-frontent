// Brands (/brands): the workspace's connected email platform accounts.
// Klaviyo connects by signing in; Braze and Mailchimp with an API key. Everyone
// in the workspace can send to them; owners and admins add, edit (name,
// default link, key, base template on Klaviyo) and remove.

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import BaseTemplatePicker from '../components/BaseTemplatePicker';
import Sidebar from '../components/Sidebar';
import AddBrand, { KeyForm } from '../components/AddBrand';
import { connectKlaviyo, getBrands, removeBrand, updateBrand } from '../lib/api';
import { platformOf, sendsImages } from '../lib/platforms';
import './Team.css';

const RETURN_TEXT = {
  connected: { tone: 'ok', text: 'Klaviyo connected.' },
  cancelled: { tone: 'info', text: 'Klaviyo wasn’t connected: the sign-in was cancelled.' },
  error: { tone: 'warning', text: 'Klaviyo couldn’t be connected. Try again, and make sure you allow access.' }
};

export default function Brands() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [editing, setEditing] = useState(null); // { id, name, link }
  const [picking, setPicking] = useState(null); // brand id choosing a base template
  const [adding, setAdding] = useState(false);
  const [rekey, setRekey] = useState(null); // brand id getting a new key
  const [returned] = useState(() => RETURN_TEXT[searchParams.get('klaviyo')] ?? null);
  // Arrived from Klaviyo's app listing (/integrations/klaviyo): start connecting once.
  const autoConnect = useRef(searchParams.get('connect') === 'klaviyo');

  useEffect(() => {
    // Drop ?klaviyo=… so a reload doesn't show the message again.
    if (searchParams.get('klaviyo') || searchParams.get('connect')) setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const reload = useCallback(async () => {
    const next = await getBrands();
    setData(next);
  }, []);

  useEffect(() => {
    let active = true;
    getBrands()
      .then(next => { if (active) setData(next); })
      .catch(err => { if (active) setLoadError(err.message || 'Could not load your brands'); });
    return () => { active = false; };
  }, []);

  const run = async (key, action) => {
    if (busy) return;
    setBusy(key);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err.message || 'Something went wrong. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const connect = () => run('connect', async () => {
    const { url } = await connectKlaviyo();
    window.location.assign(url);
  });

  const saveEdit = event => {
    event.preventDefault();
    run(`edit:${editing.id}`, async () => {
      await updateBrand(editing.id, editing.images ? { name: editing.name } : { name: editing.name, default_link: editing.link.trim() });
      setEditing(null);
      await reload();
    });
  };

  useEffect(() => {
    if (!autoConnect.current || !data) return;
    autoConnect.current = false;
    if (!data.klaviyo_available) return;
    const start = data.can_manage
      ? connectKlaviyo().then(({ url }) => window.location.assign(url))
      : Promise.reject(new Error('Only your workspace owner or an admin can connect Klaviyo. Ask them to connect it from this page.'));
    start.catch(err => setError(err.message || 'Couldn’t start connecting Klaviyo. Try the button below.'));
  }, [data]);

  if (!data) {
    return (
      <div className="team-page">
        <Sidebar />
        <main>
          {loadError
            ? <div className="team-notice warning" role="alert">{loadError}</div>
            : <div className="team-dim">Loading…</div>}
        </main>
      </div>
    );
  }

  const { brands, can_manage: canManage, klaviyo_available: available } = data;
  // Older backends don't list platforms: they connect Klaviyo only.
  const platforms = data.platforms ?? ['klaviyo'];

  return (
    <div className="team-page">
      <Sidebar />
      <main>
        <div className="team-content">
          <h1 className="display display--h2">Brands</h1>
          <p className="team-intro">
            Connect each brand’s email platform once. Everyone in your workspace can then send slices to it: a ready template on Klaviyo, or the images in order on Braze and Mailchimp.
          </p>

          {returned && (
            <div className={`team-notice ${returned.tone === 'warning' ? 'warning' : ''}`} role="status">{returned.text}</div>
          )}
          {error && <div className="team-notice warning" role="alert">{error}</div>}

          <section className="team-panel">
            <div className="team-row">
              <h2 className="display display--h3">Your brands</h2>
              {canManage && !adding && (
                <button className="btn btn--primary btn--sm" onClick={() => setAdding(true)} disabled={busy !== null}>
                  Add a brand
                </button>
              )}
            </div>
            {adding && (
              <AddBrand
                platforms={platforms}
                klaviyoAvailable={available}
                connecting={busy === 'connect'}
                onKlaviyo={connect}
                onCancel={() => setAdding(false)}
                onAdded={async () => { setAdding(false); await reload(); }}
              />
            )}
            {!canManage && brands.length === 0 && (
              <p className="team-dim">Ask your workspace owner or an admin to connect your brands.</p>
            )}
            {canManage && brands.length === 0 && !adding && (
              <p className="team-dim">Add your first brand{platforms.length > 1 ? ': Klaviyo, Braze or Mailchimp' : ''}. On another platform? Download the slices as a ZIP from the editor.</p>
            )}

            {brands.length > 0 && (
              <ul className="team-members">
                {brands.map(brand => (
                  <li key={brand.id} className="team-row team-member">
                    {editing?.id === brand.id ? (
                      <form className="team-inline-form" onSubmit={saveEdit}>
                        <label className="team-field" htmlFor={`brand-${brand.id}`}>
                          Name
                          <input
                            id={`brand-${brand.id}`}
                            className="brand-field"
                            value={editing.name}
                            maxLength={120}
                            autoFocus
                            onChange={event => setEditing({ ...editing, name: event.target.value })}
                          />
                        </label>
                        {!sendsImages(brand) && (
                        <label className="team-field" htmlFor={`brand-link-${brand.id}`}>
                          Default link
                          <input
                            id={`brand-link-${brand.id}`}
                            className="brand-field"
                            type="text"
                            inputMode="url"
                            placeholder="https://brand.com"
                            value={editing.link}
                            maxLength={2000}
                            onChange={event => setEditing({ ...editing, link: event.target.value })}
                          />
                        </label>
                        )}
                        <button className="btn btn--primary btn--sm" disabled={busy !== null || !editing.name.trim()}>Save</button>
                        <button type="button" className="btn btn--quiet btn--sm" onClick={() => setEditing(null)}>Cancel</button>
                      </form>
                    ) : (
                      <>
                        <div>
                          <div className="brand-name-row">
                            <span>{brand.name}</span>
                            <span className={`brand-platform brand-platform--${brand.provider || 'klaviyo'}`}>{platformOf(brand).label}</span>
                            {brand.status === 'reconnect' && <span className="brand-warn">Needs {sendsImages(brand) ? 'a new key' : 'reconnecting'}</span>}
                          </div>
                          {sendsImages(brand) ? (
                            <div className="team-dim">
                              Key ending {brand.key_hint || '····'}
                              {brand.provider === 'braze' && brand.api_host ? ` · ${brand.api_host.replace(/^https:\/\//, '')}` : ''}
                              {` · sends go to the ${platformOf(brand).library}`}
                            </div>
                          ) : (
                            <div className="team-dim">Klaviyo account {brand.klaviyo_account_id}</div>
                          )}
                          {!sendsImages(brand) && (
                            <div className="team-dim">
                              {brand.default_link
                                ? <>Slices link to {brand.default_link.replace(/^https?:\/\//, '')}</>
                                : 'No default link: slices without their own link aren’t clickable'}
                            </div>
                          )}
                          {!sendsImages(brand) && (
                            <div className="team-dim">
                              {brand.base_template_name
                                ? <>Starts from “{brand.base_template_name}”</>
                                : 'No base template: sends contain only the slices'}
                            </div>
                          )}
                        </div>
                        {canManage && (
                          <div className="team-member-actions">
                            {brand.status === 'reconnect' && !sendsImages(brand) && (
                              <button className="btn btn--primary btn--sm" onClick={connect} disabled={busy !== null}>Reconnect</button>
                            )}
                            {sendsImages(brand) && (
                              <button className={`btn btn--sm ${brand.status === 'reconnect' ? 'btn--primary' : 'btn--quiet'}`} onClick={() => setRekey(rekey === brand.id ? null : brand.id)} disabled={busy !== null}>
                                Replace key
                              </button>
                            )}
                            {brand.status === 'connected' && !sendsImages(brand) && (
                              <button className="btn btn--quiet btn--sm" onClick={() => setPicking(picking === brand.id ? null : brand.id)} disabled={busy !== null}>
                                {brand.base_template_id ? 'Change base template' : 'Choose base template'}
                              </button>
                            )}
                            <button className="btn btn--quiet btn--sm" onClick={() => setEditing({ id: brand.id, name: brand.name, link: brand.default_link || '', images: sendsImages(brand) })} disabled={busy !== null}>
                              Edit
                            </button>
                            <button
                              className="btn btn--quiet btn--sm"
                              disabled={busy !== null}
                              onClick={() => {
                                if (window.confirm(sendsImages(brand)
                                  ? `Disconnect ${brand.name}? SLICE deletes its copy of the key. To revoke the key itself, delete it in ${platformOf(brand).label} too. Images already sent stay there.`
                                  : `Disconnect ${brand.name}? SLICE loses access to this Klaviyo account. Templates already sent stay in Klaviyo.`)) {
                                  run(`remove:${brand.id}`, async () => { await removeBrand(brand.id); await reload(); });
                                }
                              }}
                            >
                              {busy === `remove:${brand.id}` ? 'Disconnecting…' : 'Disconnect'}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                    {rekey === brand.id && canManage && (
                      <KeyForm
                        provider={brand.provider}
                        brandId={brand.id}
                        restEndpoint={brand.api_host || ''}
                        onCancel={() => setRekey(null)}
                        onSaved={async () => { setRekey(null); await reload(); }}
                      />
                    )}
                    {picking === brand.id && canManage && (
                      <BaseTemplatePicker
                        brand={brand}
                        onClose={() => setPicking(null)}
                        onSaved={async () => { setPicking(null); await reload(); }}
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
