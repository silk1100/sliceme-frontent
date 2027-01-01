// Editor: "Send to email platform". The action follows the chosen brand's
// platform (src/lib/platforms.js): Klaviyo gets a drag-and-drop template (one
// Image block per slice, columns kept side by side); Braze and Mailchimp get
// the slices in their image library, with alt text and links to copy. Uses
// the same images as the ZIP: excluded slices left out, the chosen formats.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getBrands, sendImages, sendToKlaviyo } from '../lib/api';
import { buildKlaviyoSend } from '../features/slicer/klaviyoExport';
import { platformOf, sendsImages } from '../lib/platforms';
import SentImages from './SentImages';

export default function SendToKlaviyo({ exportArgs, disabled }) {
  const [open, setOpen] = useState(false);
  const [brands, setBrands] = useState(null);
  const [brandId, setBrandId] = useState('');
  const [state, setState] = useState({ phase: 'idle' }); // idle | sending | done | error

  const toggle = async () => {
    if (open) { setOpen(false); return; }
    setOpen(true);
    setState({ phase: 'idle' });
    try {
      const data = await getBrands();
      const usable = data.brands.filter(b => b.status === 'connected');
      setBrands({ list: usable, all: data.brands.length });
      setBrandId(current => (usable.some(b => String(b.id) === current) ? current : usable[0] ? String(usable[0].id) : ''));
    } catch (err) {
      setState({ phase: 'error', text: err.message || 'Couldn’t load your brands.' });
    }
  };

  const brand = brands?.list.find(b => String(b.id) === brandId);
  const platform = platformOf(brand);
  const images = sendsImages(brand);

  const send = async () => {
    if (!brand) return;
    setState({ phase: 'sending', text: 'Preparing slices…' });
    try {
      const { form, images: count } = await buildKlaviyoSend(exportArgs);
      setState({ phase: 'sending', text: `${platform.sending}: ${count} image${count === 1 ? '' : 's'}…` });
      const result = images ? await sendImages(brand.id, form) : await sendToKlaviyo(brand.id, form);
      setState({ phase: 'done', result, brand });
    } catch (err) {
      setState({ phase: 'error', text: err.message || `Couldn’t send to ${platform.label}. Try again.` });
    }
  };

  const sending = state.phase === 'sending';
  const link = brand?.default_link ? brand.default_link.replace(/^https?:\/\//, '') : null;
  const done = state.phase === 'done' ? state : null;
  const reused = done && done.result.uploaded != null && done.result.uploaded < done.result.images
    ? done.result.images - done.result.uploaded
    : 0;

  return (
    <div className="klaviyo-send">
      <button type="button" className={`btn ${open ? 'btn--quiet' : 'btn--primary'}`} onClick={toggle} disabled={disabled || sending} aria-expanded={open}>
        Send to email platform
      </button>
      {open && (
        <div className="klaviyo-send-panel">
          {!brands && state.phase !== 'error' && <p className="autosave-note">Loading brands…</p>}
          {brands && brands.list.length === 0 && (
            <p className="autosave-note">
              {brands.all ? 'Your brands need reconnecting. ' : 'No brands connected yet. '}
              <Link to="/brands">Go to Brands</Link>
            </p>
          )}
          {brands && brands.list.length > 0 && !done && (
            <>
              <label className="klaviyo-send-label" htmlFor="klaviyo-brand">Brand</label>
              <select id="klaviyo-brand" className="klaviyo-send-select" value={brandId} onChange={e => { setBrandId(e.target.value); setState({ phase: 'idle' }); }} disabled={sending}>
                {brands.list.map(b => <option key={b.id} value={b.id}>{b.name} · {platformOf(b).label}</option>)}
              </select>
              <p className="autosave-note">
                {images
                  ? `${platform.summary}. Alt text is written for each slice, ready to copy.`
                  : brand?.base_template_name ? `Starts from “${brand.base_template_name}”.` : 'Slices only, no header or footer.'}
                {' '}
                {link ? `Slices link to ${link}.` : 'No default link set for this brand.'}
              </p>
              <button type="button" className="btn btn--primary" onClick={send} disabled={sending || !brand}>
                {sending ? state.text : platform.action}
              </button>
            </>
          )}
          {done && sendsImages(done.brand) && (
            <div role="status" className="klaviyo-send-done">
              <p>
                Added {done.result.images} image{done.result.images === 1 ? '' : 's'} to {done.brand.name}’s {platformOf(done.brand).label} {platformOf(done.brand).library}
                {done.result.folder ? `, in the folder “${done.result.folder}”` : ''}.
              </p>
              {reused > 0 && <p className="autosave-note">{reused === 1 ? '1 was' : `${reused} were`} already there and {reused === 1 ? 'was' : 'were'} reused.</p>}
              <p className="autosave-note">Drop them into your email in order. Alt text and links for each:</p>
              <SentImages assets={done.result.assets} />
              <button type="button" className="btn btn--quiet" onClick={() => setState({ phase: 'idle' })}>Send again</button>
            </div>
          )}
          {done && !sendsImages(done.brand) && (
            <div role="status" className="klaviyo-send-done">
              <p>Sent to {done.brand.name} as “{done.result.name}”.</p>
              {reused > 0 && (
                <p className="autosave-note">{reused} of {done.result.images} images were already in this brand’s Klaviyo library and were reused.</p>
              )}
              {done.result.base_used && !done.result.marker_found && (
                <p className="autosave-note">No SLICE block in the base template, so the slices went above the footer.</p>
              )}
              {done.result.universal_kept === false && (
                <p className="autosave-note">The header and footer came in as regular blocks, not universal ones, so later edits to them won’t update this template.</p>
              )}
              <a className="btn btn--quiet" href={done.result.url} target="_blank" rel="noreferrer">Open template in Klaviyo</a>
            </div>
          )}
          {state.phase === 'error' && <div className="save-error" role="alert">{state.text}</div>}
        </div>
      )}
    </div>
  );
}
