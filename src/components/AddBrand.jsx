// Brands page: add a brand. Pick the platform first; Klaviyo signs in,
// Braze and Mailchimp take an API key (checked with the platform before it's
// saved, then stored encrypted). KeyForm is also used to replace a key.
import { useId, useState } from 'react';
import { addKeyBrand, replaceBrandKey } from '../lib/api';
import { PLATFORMS } from '../lib/platforms';

// Listed in the platform menu, not selectable yet.
const COMING_SOON = ['Attentive', 'Omnisend', 'Iterable', 'Customer.io', 'HubSpot'];

// Step-by-step help for each platform, shown under the choice and open by
// default the first time. Kept to what the person does in that platform.
const GUIDES = {
  klaviyo: {
    title: 'How connecting Klaviyo works',
    steps: [
      'Click Continue to Klaviyo. Klaviyo’s sign-in opens in this tab.',
      'Sign in with a user who can manage the brand’s account. If you have access to several accounts, pick this brand’s account in Klaviyo first.',
      'Review what SLICE asks for (read the account name and templates, create templates and images) and click Allow.',
      'You come back here and the brand appears in the list. Repeat for each brand.'
    ],
    note: 'SLICE never sees your Klaviyo password. You can disconnect a brand here at any time.'
  },
  braze: {
    title: 'How to get your Braze key',
    steps: [
      'In Braze, open the workspace for this brand and go to Settings > APIs and Identifiers.',
      'Under API Keys, click Create API key and name it “SLICE”.',
      'Give it only one permission: media library, create (media_library.create). Save the key.',
      'Copy the key, and copy the REST endpoint shown on the same page (it looks like https://rest.iad-01.braze.com).',
      'Paste both below. Each Braze workspace is a separate brand in SLICE.'
    ],
    note: 'A key made only for SLICE, with one permission, can be deleted in Braze without affecting anything else.'
  },
  mailchimp: {
    title: 'How to get your Mailchimp key',
    steps: [
      'In Mailchimp, click your profile picture and go to Profile > Extras > API keys.',
      'Click Create A Key and name it “SLICE”.',
      'Copy the key straight away: Mailchimp shows it only once. It ends in your data center, like -us21.',
      'Paste it below. The brand takes the Mailchimp account’s name unless you type another.'
    ],
    note: 'Mailchimp keys can’t be limited to certain permissions, so use a key made only for SLICE. To cut SLICE off, delete that key in Mailchimp.'
  }
};

function Guide({ provider }) {
  const guide = GUIDES[provider];
  return (
    <details className="add-brand-guide" open>
      <summary>{guide.title}</summary>
      <ol>
        {guide.steps.map(step => <li key={step}>{step}</li>)}
      </ol>
      <p className="team-dim">{guide.note}</p>
    </details>
  );
}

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
      {!brandId && <Guide provider={provider} />}
      {brandId && (
        <p className="team-dim">
          {provider === 'braze'
            ? 'Create a new key in Braze (Settings > APIs and Identifiers) with the media library create permission, then paste it here. Delete the old key in Braze afterwards.'
            : 'Create a new key in Mailchimp (Profile > Extras > API keys), paste it here, then delete the old key in Mailchimp.'}
        </p>
      )}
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
      <label className="team-field add-brand-platform" htmlFor={`${group}-platform`}>
        Platform
        <select id={`${group}-platform`} className="brand-field" value={provider} onChange={e => setProvider(e.target.value)}>
          {Object.entries(PLATFORMS).filter(([key]) => platforms.includes(key)).map(([key, platform]) => (
            <option key={key} value={key}>{platform.label}</option>
          ))}
          <optgroup label="Coming soon">
            {COMING_SOON.map(name => <option key={name} value={name} disabled>{name}</option>)}
          </optgroup>
        </select>
      </label>
      <p className="team-dim">{PLATFORMS[provider].summary}.</p>
      <p className="team-dim">Platform not listed yet? Download the slices as a ZIP from the editor and upload them anywhere.</p>

      {provider === 'klaviyo' ? (
        <div className="add-brand-form">
          <Guide provider="klaviyo" />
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
