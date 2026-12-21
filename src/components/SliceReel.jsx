// Landing reel: sample emails, each shown with the cuts SLICE made on it.
// Each email fades in, its cuts draw in, then it scrolls past and hands over
// to the next. The cycle is driven by the CSS animation ending, so Pause
// (and the reduced-motion setting) simply stops it. WCAG 2.2.2: auto-moving
// content can be paused.
import { useEffect, useState } from 'react';
import { REEL } from './sliceReelData';
import './SliceReel.css';

const REDUCED = '(prefers-reduced-motion: reduce)';

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(REDUCED).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(REDUCED);
    if (!mq) return undefined;
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

function label(slice) {
  return slice.cols.length ? `${slice.type}, ${slice.cols.length + 1} columns` : slice.type;
}

export default function SliceReel() {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const still = reduced || paused;
  const design = REEL[index];

  // Fetch the next email early so the hand-over never shows a blank frame.
  useEffect(() => {
    const next = new Image();
    next.src = REEL[(index + 1) % REEL.length].src;
  }, [index]);

  const next = event => {
    if (event.target === event.currentTarget) setIndex(i => (i + 1) % REEL.length);
  };

  return (
    <figure
      className={`slice-reel ${still ? 'is-still' : ''} ${paused ? 'is-paused' : ''}`}
      aria-label="Examples of SLICE cutting sample email designs into sections"
    >
      <div className="slice-reel-frame">
        <div className="slice-reel-bar">
          <span className="slice-reel-file">{design.file}</span>
          <span>{design.slices.length} slices</span>
        </div>
        <div className="slice-reel-view">
          <div
            key={design.id}
            className="slice-reel-stage"
            onAnimationEnd={reduced ? undefined : next}
            aria-hidden="true"
          >
            <img src={design.src} alt="" width="960" height={Math.round(960 / design.ratio)} decoding="async" />
            {design.slices.map((slice, i) => (
              <div
                key={slice.top}
                className="reel-slice"
                style={{ top: `${slice.top}%`, height: `${slice.bottom - slice.top}%`, '--i': i }}
              >
                {i > 0 && <span className="reel-cut" />}
                {slice.cols.map(col => <span key={col} className="reel-col" style={{ left: `${col}%` }} />)}
                <span className="reel-tag">{label(slice)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <figcaption className="slice-reel-controls">
        <span className="visually-hidden">
          Showing {design.brand}: {design.slices.map(label).join(', ')}.
        </span>
        <div className="slice-reel-picks" role="group" aria-label="Choose an example">
          {REEL.map((d, i) => (
            <button
              key={d.id}
              type="button"
              className="slice-reel-pick"
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
            >
              {d.brand}
            </button>
          ))}
        </div>
        {!reduced && (
          <button
            type="button"
            className="slice-reel-pause"
            onClick={() => setPaused(p => !p)}
            aria-label={paused ? 'Play the examples' : 'Pause the examples'}
          >
            {paused ? (
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M4 2.5v9l7.5-4.5z" fill="currentColor" /></svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M4 2.5v9M10 2.5v9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            )}
          </button>
        )}
      </figcaption>
    </figure>
  );
}
