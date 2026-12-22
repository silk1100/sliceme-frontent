// Editor "Advanced" export settings: size (1x / 2x) and format
// (PNG / JPG / Auto / Per slice).
// Collapsed by default; the summary line says what the next export will be.
import { useId } from 'react';
import './ExportSettings.css';

const SIZES = [
  { value: 1, label: '1x' },
  { value: 2, label: '2x' }
];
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

export default function ExportSettings({ width, settings, onChange }) {
  const id = useId();
  const { scale, format } = settings;
  return (
    <details className="export-advanced">
      <summary>
        <span>Advanced</span>
        <span className="export-summary">{scale}x, {FORMAT_LABEL[format] || 'PNG'}</span>
      </summary>
      <div className="export-body">
        <Choice
          legend="Size"
          name={`${id}-scale`}
          options={SIZES}
          value={scale}
          onChange={v => onChange({ ...settings, scale: v })}
          hint={width ? `Slices export at ${width * scale}px wide.` : null}
        />
        <Choice
          legend="Format"
          name={`${id}-format`}
          options={FORMATS}
          value={format}
          onChange={v => onChange({ ...settings, format: v })}
          hint={FORMAT_HINT[format]}
          compact
        />
      </div>
    </details>
  );
}
