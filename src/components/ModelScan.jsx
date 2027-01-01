// Landing: the model reading a sample email. Scrolling moves the blue cut
// line down the email; sections above the line are read (cut and named),
// the rest waits under a veil. The cuts are SLICE's real output on the
// sample emails (see sliceReelData.js). Motion is scroll-driven only; with
// reduced motion, or before JavaScript runs, every section shows as read.
import { useEffect, useRef, useState } from 'react';
import { REEL } from './sliceReelData';
import './ModelScan.css';

const TYPES = [
  { name: 'Logo', text: 'The brand bar, cut away from the hero' },
  { name: 'Hero', text: 'The lead image and headline, kept whole' },
  { name: 'Body', text: 'Copy blocks, cut in the quiet gaps between them' },
  { name: 'Product', text: 'Rows and grids, split into columns along their gutters' },
  { name: 'CTA', text: 'Buttons, set apart so each can carry its own link' },
  { name: 'Footer', text: 'Address and unsubscribe, kept out of the content' },
];

const READ_LINE = 0.58; // how far down the window the cut line sits

function label(slice) {
  return slice.cols.length ? `${slice.type}, ${slice.cols.length + 1} columns` : slice.type;
}

export default function ModelScan() {
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(100);
  const [pick, setPick] = useState(null);
  const emailRef = useRef(null);
  const design = REEL[index];

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const el = emailRef.current;
      if (!el) return;
      const box = el.getBoundingClientRect();
      const value = ((window.innerHeight * READ_LINE - box.top) / box.height) * 100;
      setProgress(Math.max(0, Math.min(100, Math.round(value * 10) / 10)));
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(measure); };
    queue();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => {
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const done = progress >= 100;
  const seen = slice => done || slice.top < progress;
  const current = done ? null : design.slices.find(s => s.top <= progress && progress < s.bottom);
  const found = design.slices.filter(seen);
  const status = done
    ? `${design.slices.length} sections found`
    : progress <= 0
      ? 'Scroll to watch it read'
      : `Reading: ${current ? label(current) : ''}`;

  return (
    <div className="scan">
      <div className="scan-side">
        <h2 id="model" className="display display--h2">A model trained to read email</h2>
        <p className="scan-lede">
          SLICE doesn’t look for gaps and hope. Its model was trained on email designs, so it knows what each
          part of your email is, and cuts where a designer would.
        </p>
        <ul className="scan-types">
          {TYPES.map(type => {
            const isFound = found.some(s => s.type === type.name);
            const isNow = current?.type === type.name;
            return (
              <li key={type.name}>
                <button
                  type="button"
                  className={`scan-type ${isFound ? 'is-found' : ''} ${isNow ? 'is-now' : ''}`}
                  aria-pressed={pick === type.name}
                  onMouseEnter={() => setPick(type.name)}
                  onMouseLeave={() => setPick(null)}
                  onFocus={() => setPick(type.name)}
                  onBlur={() => setPick(null)}
                  onClick={() => setPick(type.name)}
                >
                  <span className="scan-type-dot" aria-hidden="true" />
                  <span className="scan-type-name">{type.name}</span>
                  <span className="scan-type-text">{type.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="scan-picks" role="group" aria-label="Choose a sample email">
          {REEL.map((d, i) => (
            <button key={d.id} type="button" className="slice-reel-pick" aria-pressed={i === index} onClick={() => setIndex(i)}>
              {d.brand}
            </button>
          ))}
        </div>
      </div>

      <figure className="scan-figure" aria-label={`SLICE reading the ${design.brand} sample email: ${design.slices.map(label).join(', ')}`}>
        <div className="scan-status" aria-hidden="true">
          <span className={`scan-status-dot ${done ? 'is-done' : ''}`} />
          {status}
        </div>
        <div className="scan-email" ref={emailRef} aria-hidden="true">
          <img src={design.src} alt="" width="960" height={Math.round(960 / design.ratio)} loading="lazy" decoding="async" />
          {design.slices.map((slice, i) => (
            <div
              key={`${design.id}-${slice.top}`}
              className={`scan-slice ${seen(slice) ? 'is-seen' : ''} ${pick === slice.type ? 'is-pick' : ''}`}
              style={{ top: `${slice.top}%`, height: `${slice.bottom - slice.top}%` }}
            >
              {i > 0 && <span className="scan-cut" />}
              {slice.cols.map(col => <span key={col} className="scan-col" style={{ left: `${col}%` }} />)}
              <span className="scan-tag">{label(slice)}</span>
            </div>
          ))}
          <div className="scan-veil" style={{ transform: `translateY(${progress}%)` }} />
          <div className={`scan-line ${progress > 0 && !done ? 'is-on' : ''}`} style={{ transform: `translateY(${progress}%)` }}>
            <span />
          </div>
        </div>
      </figure>
    </div>
  );
}
