// Editor: "Send to email platform". Sends the slices to a connected brand (Klaviyo today) as a drag-and-drop
// template (one Image block per slice, columns kept side by side). Uses the
// same images as the ZIP: excluded slices left out, the chosen formats.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getBrands, sendToKlaviyo } from '../lib/api';
import { buildKlaviyoSend } from '../features/slicer/klaviyoExport';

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
      setBrands({ list: usable, all: data.brands.length, available: data.klaviyo_available });
      setBrandId(current => (usable.some(b => String(b.id) === current) ? current : usable[0] ? String(usable[0].id) : ''));
    } catch (err) {
      setState({ phase: 'error', text: err.message || 'Couldn’t load your brands.' });
    }
  };

  const brand = brands?.list.find(b => String(b.id) === brandId);

  const send = async () => {
    if (!brand) return;
    setState({ phase: 'sending', text: 'Preparing slices…' });
    try {
      const { form, images } = await buildKlaviyoSend(exportArgs);
      setState({ phase: 'sending', text: `Sending ${images} image${images === 1 ? '' : 's'} to Klaviyo…` });
      const result = await sendToKlaviyo(brand.id, form);
      setState({ phase: 'done', result, brandName: brand.name });
    } catch (err) {
      setState({ phase: 'error', text: err.message || 'Couldn’t send to Klaviyo. Try again.' });
    }
  };

  const sending = state.phase === 'sending';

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
          {brands && brands.list.length > 0 && state.phase !== 'done' && (
            <>
              <label className="klaviyo-send-label" htmlFor="klaviyo-brand">Brand</label>
              <select id="klaviyo-brand" className="klaviyo-send-select" value={brandId} onChange={e => setBrandId(e.target.value)} disabled={sending}>
                {brands.list.map(b => <option key={b.id} value={b.id}>{b.name} · Klaviyo</option>)}
              </select>
              <p className="autosave-note">
                {brand?.base_template_name
                  ? `Starts from “${brand.base_template_name}”.`
                  : 'Slices only, no header or footer.'}
                {' '}
                {brand?.default_link
                  ? `Slices link to ${brand.default_link.replace(/^https?:\/\//, '')}.`
                  : 'No default link set for this brand.'}
              </p>
              <button type="button" className="btn btn--primary" onClick={send} disabled={sending || !brand}>
                {sending ? state.text : 'Create template'}
              </button>
            </>
          )}
          {state.phase === 'done' && (
            <div role="status" className="klaviyo-send-done">
              <p>Sent to {state.brandName} as “{state.result.name}”.</p>
              {state.result.uploaded != null && state.result.uploaded < state.result.images && (
                <p className="autosave-note">
                  {state.result.images - state.result.uploaded} of {state.result.images} images were already in this brand’s Klaviyo library and were reused.
                </p>
              )}
              {state.result.base_used && !state.result.marker_found && (
                <p className="autosave-note">No SLICE block in the base template, so the slices went above the footer.</p>
              )}
              {state.result.universal_kept === false && (
                <p className="autosave-note">The header and footer came in as regular blocks, not universal ones, so later edits to them won’t update this template.</p>
              )}
              <a className="btn btn--quiet" href={state.result.url} target="_blank" rel="noreferrer">Open template in Klaviyo</a>
            </div>
          )}
          {state.phase === 'error' && <div className="save-error" role="alert">{state.text}</div>}
        </div>
      )}
    </div>
  );
}
