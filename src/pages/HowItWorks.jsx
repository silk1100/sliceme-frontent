// How it works: a guided tour of the real editor canvas (SliceCanvas) on a
// sample email. Each step watches the cuts and slice types the canvas reports
// and ticks itself off when the visitor has done the thing. Nothing is
// uploaded: a visitor's own design stays in their browser.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import MarketingHeader from '../components/MarketingHeader';
import CheckIcon from '../components/CheckIcon';
import SiteFooter from '../components/SiteFooter';
import { REEL } from '../components/sliceReelData';
import SliceCanvas from '../features/slicer/SliceCanvas';
import { CLASSES, DEFAULT_CLASS_ID, onlyLastFooter } from '../features/slicer/classes';
import { evenColumnCuts, proposeSlices } from '../features/slicer/geometry';
import { downloadSlicesZip } from '../features/slicer/exportZip';
import { trackEvent } from '../lib/analytics';
import { stopRecording } from '../lib/recording';
import './HowItWorks.css';

const SLICING = { tol: 20, minRun: 23 }; // same settings as the editor
const SAMPLE = REEL[0];

const clsId = name => CLASSES.find(c => c.name === name)?.id ?? DEFAULT_CLASS_ID;
const sameCuts = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const typesOf = meta => meta.map(m => m.cls).join(',');
const columnsOf = meta => meta.map(m => m.xCuts.length).join(',');

const STEPS = [
  {
    id: 'start',
    title: 'Pick a design',
    text: 'We loaded a sample email. You can also try one of your own: it stays in this browser and is not uploaded.',
    done: ({ chosen }) => chosen
  },
  {
    id: 'detect',
    title: 'See the sections SLICE found',
    text: 'Each blue line is a cut, placed where the design changes. Every slice is named: Logo, Hero, Body, Product, CTA or Footer.',
    done: () => true
  },
  {
    id: 'move',
    title: 'Move a cut',
    text: 'Drag a blue tab up or down. A magnifier shows the exact pixel.',
    keys: 'Keyboard: Tab to a tab, then use the arrow keys. Shift moves 10 pixels.',
    done: ({ cuts, base }) => cuts.length === base.cuts.length && !sameCuts(cuts, base.cuts)
  },
  {
    id: 'add',
    title: 'Add a cut',
    text: 'Double-click anywhere on the design to cut it there.',
    keys: 'Keyboard: Tab to “Split this slice” and press Enter.',
    done: ({ cuts, base }) => cuts.length > base.cuts.length
  },
  {
    id: 'remove',
    title: 'Remove a cut',
    text: 'Press × on a blue tab. That slice joins the one above it.',
    keys: 'Keyboard: focus a tab and press Delete.',
    done: ({ cuts, base }) => cuts.length < base.cuts.length
  },
  {
    id: 'type',
    title: 'Set a slice type',
    text: 'Change a type with the menu at the top left of a slice. Types name your exported files. Only the last slice can be the Footer.',
    done: ({ meta, base }) => typesOf(meta) !== typesOf(base.meta)
  },
  {
    id: 'columns',
    title: 'Split a row into columns',
    text: 'Products often sit side by side. Press the columns button on a slice to cut it into 2, 3 or 4 equal columns.',
    done: ({ meta, base }) => columnsOf(meta) !== columnsOf(base.meta)
  },
  {
    id: 'zoom',
    title: 'Zoom in',
    text: 'Fit all shows the whole email, 100% shows real pixels, and the slider goes anywhere between. Hold Space and drag to move around.',
    keys: 'Trackpad: pinch. Mouse: ⌘ or Ctrl and scroll. Keys: Shift+1 fit width, Shift+2 fit all, Shift+0 100%.',
    done: ({ zoomed }) => zoomed
  },
  {
    id: 'export',
    title: 'Export the slices',
    text: 'Download every slice as a PNG, numbered and named by type, with a manifest file. In the app you also save your cuts to the project.',
    done: ({ exported }) => exported
  }
];

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('That file could not be opened as an image.'));
    el.src = src;
  });
}

function toCanvas(el) {
  const canvas = document.createElement('canvas');
  canvas.width = el.naturalWidth;
  canvas.height = el.naturalHeight;
  canvas.getContext('2d').drawImage(el, 0, 0);
  return canvas;
}

// Load an image and propose its slices (the sample's come from SLICE's saved
// output; a visitor's own design is cut from gaps, as without an account).
async function prepare({ src, filename, slices }) {
  const el = await loadImage(src);
  const canvas = toCanvas(el);
  const W = canvas.width;
  const H = canvas.height;
  const next = slices ? slices(W, H) : proposeSlices(canvas, null, SLICING);
  return { design: { src, width: W, height: H, filename, canvas }, cuts: next.cuts, meta: next.meta };
}

// The sample's slices are stored as percentages; turn them into pixels.
function sampleSlices(W, H) {
  const cuts = SAMPLE.slices.slice(1).map(s => Math.round((s.top / 100) * H));
  const meta = SAMPLE.slices.map(s => ({ cls: clsId(s.type), xCuts: evenColumnCuts(s.cols.length + 1, W) }));
  return { cuts, meta: onlyLastFooter(meta) };
}

export default function HowItWorks() {
  const [design, setDesign] = useState(null); // { src, width, height, filename, canvas }
  const [cuts, setCuts] = useState([]);
  const [meta, setMeta] = useState([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [base, setBase] = useState({ cuts: [], meta: [] });
  const [flags, setFlags] = useState({ chosen: false, zoomed: false, exported: false });
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const headingRef = useRef(null);

  const apply = useCallback(loaded => {
    setDesign(loaded.design);
    setCuts(loaded.cuts);
    setMeta(loaded.meta);
    setBase({ cuts: loaded.cuts, meta: loaded.meta });
  }, []);

  useEffect(() => {
    let active = true;
    prepare({ src: SAMPLE.src, filename: SAMPLE.file, slices: sampleSlices })
      .then(loaded => { if (active) apply(loaded); })
      .catch(err => { if (active) setLoadError(err.message); });
    return () => { active = false; };
  }, [apply]);

  const step = STEPS[stepIndex];
  const done = step.done({ cuts, meta, base, ...flags });
  const last = stepIndex === STEPS.length - 1;

  const goTo = i => {
    setStepIndex(i);
    setBase({ cuts, meta }); // each step is judged from where the visitor starts it
    headingRef.current?.focus();
  };

  const openOwnFile = async file => {
    if (!file) return;
    stopRecording(); // before the visitor's design reaches the page
    setLoadError('');
    try {
      const src = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('That file could not be read.'));
        reader.readAsDataURL(file);
      });
      apply(await prepare({ src, filename: file.name }));
      setFlags(f => ({ ...f, chosen: true }));
    } catch (err) {
      setLoadError(err.message);
    }
  };

  const exportZip = async () => {
    if (!design) return;
    setBusy(true);
    try {
      await downloadSlicesZip({ source: design.canvas, width: design.width, height: design.height, cuts, meta, filename: design.filename });
      setFlags(f => ({ ...f, exported: true }));
      trackEvent('demo_export');
    } catch {
      setLoadError('The ZIP could not be created.');
    } finally {
      setBusy(false);
    }
  };

  // Zoom happens inside the canvas, so notice it from the controls used.
  const noticeZoom = event => {
    const inToolbar = event.target.closest?.('.slicer-toolbar');
    const pinch = event.type === 'wheel' && (event.ctrlKey || event.metaKey);
    if ((inToolbar || pinch) && !flags.zoomed) setFlags(f => ({ ...f, zoomed: true }));
  };

  return (
    <div className="how-page brand-page">
      <MarketingHeader />

      <main className="how-main brand-container">
        <div className="how-intro">
          <h1 className="display display--h1">Try the editor</h1>
          <p className="lede">This is the real SLICE editor. Follow the steps, or just play with it.</p>
        </div>

        <div className="how-tour">
          <aside className="how-steps" aria-label="Tutorial steps">
            <p className="how-progress">Step {stepIndex + 1} of {STEPS.length}</p>
            <ol>
              {STEPS.map((s, i) => (
                <li key={s.id} className={i === stepIndex ? 'is-current' : ''}>
                  <button type="button" className="how-step-name" onClick={() => goTo(i)} aria-current={i === stepIndex ? 'step' : undefined}>
                    <span className="how-step-n" aria-hidden="true">{i + 1}</span>
                    {s.title}
                  </button>
                </li>
              ))}
            </ol>
          </aside>

          <section className="how-card panel" aria-labelledby="how-step-title">
            <h2 id="how-step-title" className="display display--h3" tabIndex={-1} ref={headingRef}>{step.title}</h2>
            <p>{step.text}</p>
            {step.keys && <p className="how-keys">{step.keys}</p>}

            {step.id === 'start' && (
              <div className="how-actions">
                <button type="button" className="btn btn--quiet btn--sm" onClick={() => { setFlags(f => ({ ...f, chosen: true })); goTo(1); }}>
                  Use the sample
                </button>
                <button type="button" className="btn btn--quiet btn--sm" onClick={() => fileRef.current?.click()}>
                  Try your own design
                </button>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg" hidden onChange={e => { openOwnFile(e.target.files?.[0]); e.target.value = ''; }} />
              </div>
            )}
            {step.id === 'start' && design && flags.chosen && design.filename !== SAMPLE.file && (
              <p className="how-note">Without an account, SLICE finds cuts from gaps in the design. With one, a trained model also names each section.</p>
            )}

            {step.id === 'export' && (
              <div className="how-actions">
                <button type="button" className="btn btn--primary" onClick={exportZip} disabled={busy || !design}>
                  {busy ? 'Creating ZIP…' : 'Download ZIP'}
                </button>
              </div>
            )}

            {loadError && <p className="how-error" role="alert">{loadError}</p>}

            <p key={`${step.id}-${done}`} className={`how-status ${done ? 'is-done is-confirmed' : ''}`} role="status">
              {done ? (
                <>
                  <CheckIcon />
                  {last ? 'That’s the whole tool' : 'Done'}
                </>
              ) : (
                'Try it on the design'
              )}
            </p>

            <div className="how-nav">
              <button type="button" className="btn btn--quiet btn--sm" onClick={() => goTo(stepIndex - 1)} disabled={stepIndex === 0}>
                Back
              </button>
              {last ? (
                <Link to="/register" className={`btn btn--sm ${done ? 'btn--primary' : 'btn--quiet'}`}>Slice your own designs</Link>
              ) : (
                <button type="button" className={`btn btn--sm ${done ? 'btn--primary' : 'btn--quiet'}`} onClick={() => goTo(stepIndex + 1)}>
                  {done ? 'Next' : 'Skip'}
                </button>
              )}
            </div>
          </section>

          <div
            className="how-canvas"
            data-focus={step.id}
            data-clarity-mask={design && design.filename !== SAMPLE.file ? 'true' : undefined}
            onClickCapture={noticeZoom}
            onInputCapture={noticeZoom}
            onWheelCapture={noticeZoom}
          >
            {design ? (
              <SliceCanvas
                image={{ src: design.src, width: design.width, height: design.height }}
                sourceCanvas={design.canvas}
                cuts={cuts}
                meta={meta}
                onCutsChange={setCuts}
                onMetaChange={next => setMeta(onlyLastFooter(next))}
              />
            ) : (
              <p className="how-loading" role="status">{loadError || 'Loading the sample…'}</p>
            )}
          </div>
        </div>

        <section className="how-cta">
          <h2 className="display display--h2">Ready for your own emails?</h2>
          <p className="lede">The free plan covers 10 designs a month. No card needed.</p>
          <Link to="/register" className="btn btn--primary btn--lg">Start free</Link>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
