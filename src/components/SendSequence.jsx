// Landing: what a send does, played once when it scrolls into view (under
// five seconds, with a replay button). The rows are the Fernhouse sample
// email's real slices and printed words. Without JavaScript or with reduced
// motion, every row is simply shown.
import { useEffect, useRef, useState } from 'react';
import './SendSequence.css';

const ROWS = [
  { name: 'Logo', format: 'PNG', alt: 'Fernhouse' },
  { name: 'Hero', format: 'JPG', alt: 'Slow growing, fast loved' },
  { name: 'Body', format: 'PNG', alt: 'Meet the low-light crew' },
  { name: 'Product, column 1', format: 'JPG', alt: 'Snake plant' },
  { name: 'Product, column 2', format: 'JPG', alt: 'Pilea, large' },
  { name: 'CTA', format: 'PNG', alt: 'Shop the drop' },
  { name: 'Footer', format: 'PNG', alt: 'Fernhouse' },
];

export default function SendSequence() {
  const ref = useRef(null);
  const [state, setState] = useState({ mode: 'shown', run: 0 }); // shown | waiting | playing

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const io = new IntersectionObserver(entries => {
      const entry = entries.at(-1);
      if (entry.isIntersecting) {
        setState(s => ({ mode: 'playing', run: s.run + 1 }));
        io.disconnect();
      } else if (entry.boundingClientRect.top > 0) {
        setState(s => ({ ...s, mode: 'waiting' }));
      }
    }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <figure ref={ref} className={`send-seq panel is-${state.mode}`} aria-label="Example: sending the Fernhouse sample email to Klaviyo">
      <div className="send-seq-bar">
        <span>Sending to Klaviyo</span>
        <span>Fernhouse</span>
      </div>
      <ol key={state.run} className="send-seq-rows">
        {ROWS.map((row, i) => (
          <li key={row.name} style={{ '--i': i }}>
            <svg className="send-seq-tick" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="send-seq-name">{row.name}</span>
            <span className="send-seq-format">{row.format}</span>
            <span className="send-seq-alt"><span className="visually-hidden">Alt text: </span>“{row.alt}”</span>
          </li>
        ))}
        <li className="send-seq-done" style={{ '--i': ROWS.length + 1 }}>
          <span className="send-seq-done-dot" aria-hidden="true" />
          Template ready in Klaviyo: 7 images, one row of 2 columns
        </li>
      </ol>
      <figcaption className="send-seq-foot">
        <span>Example from the Fernhouse sample email</span>
        <button type="button" className="btn btn--quiet btn--sm" onClick={() => setState(s => ({ mode: 'playing', run: s.run + 1 }))}>
          Replay
        </button>
      </figcaption>
    </figure>
  );
}
