// Brands page: choose the Klaviyo template a brand's sends start from. Its
// header and footer wrap the slices; a text block reading SLICE marks where
// they go. Only drag-and-drop templates can take slices.

import { useEffect, useState } from 'react';
import { getBrandTemplates, setBaseTemplate } from '../lib/api';

export default function BaseTemplatePicker({ brand, onSaved, onClose }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      getBrandTemplates(brand.id, query.trim(), { signal: controller.signal })
        .then(data => { setResults(data.templates); setError(null); })
        .catch(err => { if (err.name !== 'AbortError') setError(err.message || 'Couldn’t load templates from Klaviyo.'); });
    }, query ? 300 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [brand.id, query]);

  const choose = async templateId => {
    setSaving(templateId ?? 'none');
    setError(null);
    try {
      onSaved(await setBaseTemplate(brand.id, templateId));
    } catch (err) {
      setError(err.message || 'Couldn’t save the base template.');
      setSaving(null);
    }
  };

  return (
    <div className="base-picker">
      <p className="team-dim">
        Pick a drag-and-drop template with {brand.name}’s header and footer. Each send copies it and puts the slices
        where a text block says <strong>SLICE</strong>, or above the footer if there isn’t one.
      </p>
      <label className="visually-hidden" htmlFor={`template-search-${brand.id}`}>Search templates</label>
      <input
        id={`template-search-${brand.id}`}
        className="brand-field base-picker-search"
        placeholder="Search templates by name"
        value={query}
        autoFocus
        onChange={event => setQuery(event.target.value)}
      />
      {error && <div className="team-notice warning" role="alert">{error}</div>}
      {!results && !error && <p className="team-dim">Loading templates…</p>}
      {results && (
        <ul className="base-picker-list">
          {results.length === 0 && <li className="team-dim">No templates found.</li>}
          {results.map(t => (
            <li key={t.id} className="team-row">
              <div>
                <div>{t.name}</div>
                <div className="team-dim">
                  {t.drag_and_drop ? 'Drag-and-drop' : 'HTML or hybrid, can’t take slices'}
                  {t.updated && ` · edited ${new Date(t.updated).toLocaleDateString()}`}
                </div>
              </div>
              {t.id === brand.base_template_id
                ? <span className="team-dim">Current</span>
                : (
                  <button
                    className="btn btn--quiet btn--sm"
                    disabled={!t.drag_and_drop || saving !== null}
                    onClick={() => choose(t.id)}
                  >
                    {saving === t.id ? 'Saving…' : 'Use this'}
                  </button>
                )}
            </li>
          ))}
        </ul>
      )}
      <div className="team-member-actions">
        {brand.base_template_id && (
          <button className="btn btn--quiet btn--sm" disabled={saving !== null} onClick={() => choose(null)}>
            {saving === 'none' ? 'Saving…' : 'Send slices only'}
          </button>
        )}
        <button className="btn btn--quiet btn--sm" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
