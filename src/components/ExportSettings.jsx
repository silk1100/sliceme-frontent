// Editor "Advanced" export settings: size (1x / 2x) and format (PNG / JPG).
// Collapsed by default; the summary line says what the next export will be.
import { useId } from 'react';
import './ExportSettings.css';

const SIZES = [
  { value: 1, label: '1x' },
  { value: 2, label: '2x' }
];
const FORMATS = [
  { value: 'png', label: 'PNG' },
  { value: 'jpg', label: 'JPG' }
];

function Choice({ legend, name, options, value, onChange, hint }) {
  return (
    <fieldset className="export-choice">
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
        <span className="export-summary">{scale}x, {format.toUpperCase()}</span>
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
          hint={format === 'jpg' ? 'Smaller files. Transparent areas become white.' : 'Keeps transparency.'}
        />
      </div>
    </details>
  );
}
