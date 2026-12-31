// Editor "Advanced" export settings: file format (PNG / JPG / Auto /
// Per slice) and the export's total size. Slices always export at the design's own size.
// Collapsed by default; the summary line says what the next export will be.
import { useId } from 'react';
import './ExportSettings.css';

const FORMATS = [
  { value: 'png', label: 'PNG' },
  { value: 'jpg', label: 'JPG' },
  { value: 'auto', label: 'Auto' },
  { value: 'per-slice', label: 'Per slice' }
];
const FORMAT_LABEL = { png: 'PNG', jpg: 'JPG', auto: 'Auto', 'per-slice': 'Per slice' };
const FORMAT_HINT = {
  png: 'Keeps transparency.',
  jpg: 'Smaller files. Transparent areas become white.',
  auto: 'SLICE picks for each slice: JPG for photos, PNG for graphics, text and transparency.',
  'per-slice': 'Choose PNG or JPG on each slice in the list. Each starts from the Auto pick.'
};

function Choice({ legend, name, options, value, onChange, hint, compact = false }) {
  return (
    <fieldset className={`export-choice ${compact ? 'is-compact' : ''}`}>
      <legend>{legend}</legend>
      <div className="export-segments">
        {options.map(o => (
          <label key={o.value} className="export-segment">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {hint && <p className="export-hint">{hint}</p>}
    </fieldset>
  );
}

export default function ExportSettings({ width, settings, onChange, sizeNote = null }) {
  const id = useId();
  const { format } = settings;
  return (
    <details className="export-advanced">
      <summary>
        <span>Advanced</span>
        <span className="export-summary">{FORMAT_LABEL[format] || 'PNG'}</span>
      </summary>
      <div className="export-body">
        <Choice
          legend="Format"
          name={`${id}-format`}
          options={FORMATS}
          value={format}
          onChange={v => onChange({ ...settings, format: v })}
          hint={FORMAT_HINT[format]}
          compact
        />
        {sizeNote && <p className="export-hint size-note" aria-live="polite">{sizeNote}</p>}
        {width ? (
          <p className="export-hint export-size-note">
            Slices export at {width}px wide, the size of your design.{width < 1000 ? ' For sharp images on phones, export your design at 2x (1200px wide for a 600px email).' : ''}
          </p>
        ) : null}
      </div>
    </details>
  );
}
