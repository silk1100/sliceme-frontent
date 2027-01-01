// Fades a block up into place the first time it scrolls into view. Without
// JavaScript, with reduced motion, or when it starts on screen, it is simply
// visible.
import { useEffect, useRef, useState } from 'react';
import './Reveal.css';

export default function Reveal({ as: Tag = 'div', delay = 0, className = '', children, ...rest }) {
  const ref = useRef(null);
  const [state, setState] = useState('shown'); // shown | waiting | in

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    let first = true;
    const io = new IntersectionObserver(entries => {
      const entry = entries.at(-1);
      if (entry.isIntersecting) {
        setState(first ? 'shown' : 'in');
        io.disconnect();
      } else if (first && entry.boundingClientRect.top > 0) {
        setState('waiting');
      }
      first = false;
    }, { rootMargin: '0px 0px -12% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      className={`reveal ${state === 'waiting' ? 'is-waiting' : ''} ${className}`}
      style={delay ? { '--reveal-delay': `${delay}ms` } : undefined}
      {...rest}
    >
      {children}
    </Tag>
  );
}
