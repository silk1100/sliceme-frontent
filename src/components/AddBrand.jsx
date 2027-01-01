// Brands page: add a brand. Pick the platform first; Klaviyo signs in,
// Braze and Mailchimp take an API key (checked with the platform before it's
// saved, then stored encrypted). KeyForm is also used to replace a key.
import { useId, useState } from 'react';
import { addKeyBrand, replaceBrandKey } from '../lib/api';
import { PLATFORMS } from '../lib/platforms';

const KEY_HELP = {
  braze: 'In Braze: Settings > APIs and Identifiers. Create a REST API key with only the media library permission (media_library.create), and copy the REST endpoint shown on the same page.',
  mailchimp: 'In Mailchimp: Profile > Extras > API keys. Create a key for SLICE. It ends in your data center, like -us21.'
};

export function KeyForm({ provider, brandId = null, restEndpoint = '', onSaved, onCancel }) {
  const id = useId();
  const [name, setName] = useState('');
  const [endpoint, setEndpoint] = useState(restEndpoint);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const label = PLATFORMS[provider].label;

  const submit = async event => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = { api_key: key.trim(), ...(provider === 'braze' ? { rest_endpoint: endpoint.trim() } : {}) };
      if (brandId) await replaceBrandKey(brandId, body);
      else await addKeyBrand({ provider, name: name.trim() || undefined, ...body });
      setKey('');
      await onSaved();
    } catch (err) {
      setError(err.message || `${label} didn’t accept that. Check it and try again.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="add-brand-form" onSubmit={submit}>
      <p className="team-dim">{KEY_HELP[provider]}</p>
      {!brandId && (
        <label className="team-field" htmlFor={`${id}-name`}>
          Brand name{provider === 'mailchimp' ? ' (optional: uses the Mailchimp account name)' : ''}
          <input id={`${id}-name`} className="brand-field" value={name} maxLength={120} onChange={e => setName(e.target.value)} required={provider === 'braze'} />
        </label>
      )}
      {provider === 'braze' && (
        <label className="team-field" htmlFor={`${id}-endpoint`}>
          REST endpoint
          <input id={`${id}-endpoint`} className="brand-field" value={endpoint} placeholder="https://rest.iad-01.braze.com" inputMode="url" onChange={e => setEndpoint(e.target.value)} required />
        </label>
      )}
      <label className="team-field" htmlFor={`${id}-key`}>
        {brandId ? `New ${label} API key` : `${label} API key`}
        <input id={`${id}-key`} className="brand-field" type="password" autoComplete="off" spellCheck={false} value={key} onChange={e => setKey(e.target.value)} required minLength={16} />
      </label>
      <p className="team-dim">SLICE checks the key with {label} before saving it, stores it encrypted, and never shows it again.</p>
      {error && <div className="team-notice warning" role="alert">{error}</div>}
      <div className="add-brand-actions">
        <button className="btn btn--primary btn--sm" disabled={busy}>{busy ? `Checking with ${label}…` : brandId ? 'Save new key' : `Add ${label} brand`}</button>
        <button type="button" className="btn btn--quiet btn--sm" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
}

export default function AddBrand({ platforms = ['klaviyo'], klaviyoAvailable, connecting, onKlaviyo, onAdded, onCancel }) {
  const [provider, setProvider] = useState('klaviyo');
  const group = useId();

  return (
    <div className="add-brand">
      <fieldset className="add-brand-platforms" style={{ '--platform-cols': Math.min(3, platforms.length) }}>
        <legend className="team-field">Platform</legend>
        {Object.entries(PLATFORMS).filter(([key]) => platforms.includes(key)).map(([key, platform]) => (
          <label key={key} className={`add-brand-choice ${provider === key ? 'is-on' : ''}`}>
            <input type="radio" name={group} value={key} checked={provider === key} onChange={() => setProvider(key)} />
            <span className="add-brand-choice-name">{platform.label}</span>
            <span className="team-dim">{platform.summary}</span>
          </label>
        ))}
      </fieldset>
      <p className="team-dim">On Attentive or another platform? Download the slices as a ZIP from the editor.</p>

      {provider === 'klaviyo' ? (
        <div className="add-brand-form">
          <p className="team-dim">You’ll sign in to Klaviyo and choose the account to connect. SLICE can only read your account name and templates, and create templates and images.</p>
          {!klaviyoAvailable && <p className="team-dim">Klaviyo connections are being set up. Check back soon.</p>}
          <div className="add-brand-actions">
            <button className="btn btn--primary btn--sm" onClick={onKlaviyo} disabled={!klaviyoAvailable || connecting}>{connecting ? 'Opening Klaviyo…' : 'Continue to Klaviyo'}</button>
            <button type="button" className="btn btn--quiet btn--sm" onClick={onCancel}>Cancel</button>
          </div>
        </div>
      ) : (
        <KeyForm key={provider} provider={provider} onSaved={onAdded} onCancel={onCancel} />
      )}
    </div>
  );
}
