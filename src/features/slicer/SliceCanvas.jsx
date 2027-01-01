// Interactive slice overlay: drag/add/remove horizontal cuts, per-slice class,
// column splits with draggable dividers, and a 4x loupe while dragging.
// Interaction model ported from new-dashboard/src/EmailSliceStudio.jsx;
// styling follows the app theme (see Slicer.css).

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CLASSES, FOOTER_ID, MAX_COLUMNS, OUTLOOK_LIMIT, classOf, onlyLastFooter } from './classes';
import { evenColumnCuts } from './geometry';
import './Slicer.css';

const LOUPE_SIZE = 150;
const LOUPE_ZOOM = 4;
const MIN_GAP = 10; // px between neighbouring cuts while dragging
const EDGE_GUARD = 14; // no cuts closer than this to the image edges
const COLUMN_SNAP = 0.02; // a dragged column divider snaps to the even position within 2% of the width

// Zoom: 1 = actual pixels. `null` zoom means "fit to width" (follows resizes).
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 4;
// Below this zoom the slice labels would cover the design, so only cuts show.
const OVERVIEW_SCALE = 0.35;
const ZOOM_STEPS = [0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3, 4];
const clampZoom = (z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
const stepZoom = (z, dir) => (dir > 0
  ? ZOOM_STEPS.find(s => s > z + 1e-3) ?? MAX_ZOOM
  : [...ZOOM_STEPS].reverse().find(s => s < z - 1e-3) ?? MIN_ZOOM);
const isTypingTarget = (t) => !!t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable);

export default function SliceCanvas({ image, sourceCanvas, cuts, meta, onCutsChange, onMetaChange, marks = null }) {
  const viewportRef = useRef(null);
  const wrapRef = useRef(null);
  const loupeRef = useRef(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [containerHeight, setContainerHeight] = useState(0);
  const [dragIdx, setDragIdx] = useState(null);
  const [dragV, setDragV] = useState(null);
  const [loupe, setLoupe] = useState(null);
  const [zoom, setZoom] = useState(null); // null = fit width, 'all' = whole design in view, or a number
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [panning, setPanning] = useState(false);
  const scaleRef = useRef(1);
  const fitScaleRef = useRef(1);
  const fitAllRef = useRef(1);
  const pendingAnchor = useRef(null); // keeps the point under the cursor fixed while zooming
  const panRef = useRef(null);

  const W = image.width;
  const H = image.height;

  // Fit the image to the available width (never upscale).
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return undefined;
    const update = () => { setContainerWidth(el.clientWidth); setContainerHeight(el.clientHeight); };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const available = Math.max(280, containerWidth - 40);
  const fitScale = Math.min(1, available / W);
  // Fit all: the whole design in view (emails are tall, so this is usually
  // much smaller than fit width).
  const fitAllScale = Math.max(MIN_ZOOM, Math.min(fitScale, Math.max(120, containerHeight - 40) / H));
  const scale = zoom === null ? fitScale : zoom === 'all' ? fitAllScale : zoom;
  const boundaries = [0, ...cuts, H];

  // ---- zoom ----
  // next: a zoom level, null for "fit width" or 'all' for "fit all". anchor: client point to keep fixed
  // (defaults to the centre of the viewport).
  const zoomTo = useCallback((next, anchor) => {
    const wrap = wrapRef.current;
    const vp = viewportRef.current;
    if (!wrap || !vp) return;
    const target = next === null ? fitScaleRef.current : next === 'all' ? fitAllRef.current : clampZoom(next);
    const nextZoom = next === null || next === 'all' ? next : target;
    if (Math.abs(target - scaleRef.current) < 1e-4) { setZoom(nextZoom); return; }

    let cx, cy;
    if (anchor) { cx = anchor.x; cy = anchor.y; } else {
      const v = vp.getBoundingClientRect();
      cx = v.left + v.width / 2;
      cy = v.top + v.height / 2;
    }
    if (pendingAnchor.current) {
      // Several wheel events in one frame: keep the same image point.
      pendingAnchor.current = { ...pendingAnchor.current, cx, cy };
    } else {
      const rect = wrap.getBoundingClientRect();
      pendingAnchor.current = { cx, cy, imgX: (cx - rect.left) / scaleRef.current, imgY: (cy - rect.top) / scaleRef.current };
    }
    scaleRef.current = target;
    setZoom(nextZoom);
  }, []);

  useLayoutEffect(() => {
    scaleRef.current = scale;
    fitScaleRef.current = fitScale;
    fitAllRef.current = fitAllScale;
    const a = pendingAnchor.current;
    if (!a || !wrapRef.current || !viewportRef.current) return;
    pendingAnchor.current = null;
    const rect = wrapRef.current.getBoundingClientRect();
    viewportRef.current.scrollLeft += rect.left + a.imgX * scale - a.cx;
    viewportRef.current.scrollTop += rect.top + a.imgY * scale - a.cy;
  }, [scale, fitScale, fitAllScale]);

  // Trackpad pinch (arrives as ctrl+wheel) and ctrl/cmd+mouse wheel; Safari pinch gestures.
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return undefined;
    let gestureBase = null;
    const onWheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return; // plain scroll pans
      e.preventDefault();
      if (gestureBase !== null) return;
      const dy = Math.max(-50, Math.min(50, e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY));
      zoomTo(scaleRef.current * Math.exp(-dy * 0.01), { x: e.clientX, y: e.clientY });
    };
    const onGestureStart = (e) => { e.preventDefault(); gestureBase = scaleRef.current; };
    const onGestureChange = (e) => {
      e.preventDefault();
      if (gestureBase === null) return;
      zoomTo(gestureBase * e.scale, e.clientX != null ? { x: e.clientX, y: e.clientY } : undefined);
    };
    const onGestureEnd = (e) => { e.preventDefault(); gestureBase = null; };
    vp.addEventListener('wheel', onWheel, { passive: false });
    vp.addEventListener('gesturestart', onGestureStart);
    vp.addEventListener('gesturechange', onGestureChange);
    vp.addEventListener('gestureend', onGestureEnd);
    return () => {
      vp.removeEventListener('wheel', onWheel);
      vp.removeEventListener('gesturestart', onGestureStart);
      vp.removeEventListener('gesturechange', onGestureChange);
      vp.removeEventListener('gestureend', onGestureEnd);
    };
  }, [zoomTo]);

  // Keyboard: cmd/ctrl + = / - / 0, shift+1 fit width, shift+2 fit all, shift+0 100%, hold space to pan.
  useEffect(() => {
    const onKeyDown = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); zoomTo(stepZoom(scaleRef.current, 1)); return; }
      if (mod && (e.key === '-' || e.key === '_')) { e.preventDefault(); zoomTo(stepZoom(scaleRef.current, -1)); return; }
      if (mod && e.key === '0') { e.preventDefault(); zoomTo(null); return; }
      if (isTypingTarget(e.target) || mod || e.altKey) return;
      if (e.shiftKey && e.code === 'Digit1') { e.preventDefault(); zoomTo(null); return; }
      if (e.shiftKey && e.code === 'Digit2') { e.preventDefault(); zoomTo('all'); return; }
      if (e.shiftKey && e.code === 'Digit0') { e.preventDefault(); zoomTo(1); return; }
      if (e.code === 'Space') { e.preventDefault(); setSpaceHeld(true); }
    };
    const onKeyUp = (e) => {
      if (e.code !== 'Space') return;
      if (!isTypingTarget(e.target)) e.preventDefault();
      setSpaceHeld(false);
    };
    const onBlur = () => setSpaceHeld(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [zoomTo]);

  // ---- panning: space+drag or middle-button drag ----
  const onViewportPointerDownCapture = (e) => {
    if (!spaceHeld && e.button !== 1) return;
    e.preventDefault();
    e.stopPropagation();
    const vp = viewportRef.current;
    panRef.current = { x: e.clientX, y: e.clientY, left: vp.scrollLeft, top: vp.scrollTop };
    vp.setPointerCapture?.(e.pointerId);
    setPanning(true);
  };
  const onViewportPointerMove = (e) => {
    const p = panRef.current;
    if (!p) return;
    viewportRef.current.scrollLeft = p.left - (e.clientX - p.x);
    viewportRef.current.scrollTop = p.top - (e.clientY - p.y);
  };
  const endPan = () => {
    if (!panRef.current) return;
    panRef.current = null;
    setPanning(false);
  };

  // ---- editing ----
  const addCutAt = (y) => {
    y = Math.round(y);
    if (y < EDGE_GUARD || y > H - EDGE_GUARD) return;
    if ([...cuts, 0, H].some(c => Math.abs(c - y) < 12)) return;
    const idx = cuts.findIndex(c => c > y);
    const insertAt = idx === -1 ? cuts.length : idx;
    const nextCuts = [...cuts];
    nextCuts.splice(insertAt, 0, y);
    const nextMeta = [...meta];
    const source = nextMeta[insertAt] || { cls: 1, xCuts: [] };
    nextMeta.splice(insertAt + 1, 0, {
      cls: source.cls,
      xCuts: [...source.xCuts],
      ...(source.excluded ? { excluded: true } : {}), // both halves keep the choice
      ...(source.format ? { format: source.format } : {})
    });
    onCutsChange(nextCuts);
    onMetaChange(onlyLastFooter(nextMeta)); // splitting the footer: the upper part becomes Body
  };

  const removeCut = (i) => {
    onCutsChange(cuts.filter((_, k) => k !== i));
    const nextMeta = [...meta];
    // Merge into the slice above, except that merging the footer keeps it a footer.
    const mergedIsFooter = meta[i + 1]?.cls === FOOTER_ID && i + 1 === meta.length - 1;
    nextMeta.splice(i + 1, 1);
    if (mergedIsFooter) nextMeta[i] = { ...nextMeta[i], cls: FOOTER_ID };
    onMetaChange(onlyLastFooter(nextMeta));
  };

  const setClassOf = (i, clsId) => {
    onMetaChange(meta.map((m, k) => (k === i ? { ...m, cls: clsId } : m)));
  };

  // Include or leave a slice out of the download.
  const toggleExcluded = (i) => {
    onMetaChange(meta.map((m, k) => {
      if (k !== i) return m;
      const { excluded, ...rest } = m;
      return excluded ? rest : { ...rest, excluded: true };
    }));
  };

  // Columns are always equal widths: changing the count re-spaces every divider.
  const setColumns = (i, n) => {
    const count = Math.max(1, Math.min(MAX_COLUMNS, n));
    onMetaChange(meta.map((m, k) => (k === i ? { ...m, xCuts: evenColumnCuts(count, W) } : m)));
  };

  // ---- pointer handling ----
  const onPointerMove = (e) => {
    if (!wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    if (dragIdx !== null) {
      let y = (e.clientY - rect.top) / scale;
      const lo = (dragIdx === 0 ? 0 : cuts[dragIdx - 1]) + MIN_GAP;
      const hi = (dragIdx === cuts.length - 1 ? H : cuts[dragIdx + 1]) - MIN_GAP;
      y = Math.max(lo, Math.min(hi, y));
      onCutsChange(cuts.map((c, k) => (k === dragIdx ? Math.round(y) : c)));
      setLoupe({ dx: e.clientX - rect.left, dy: y * scale, imgX: (e.clientX - rect.left) / scale, imgY: y, axis: 'h', val: Math.round(y) });
    } else if (dragV !== null) {
      let x = (e.clientX - rect.left) / scale;
      const m = meta[dragV.slice];
      const lo = (dragV.idx === 0 ? 0 : m.xCuts[dragV.idx - 1]) + 16;
      const hi = (dragV.idx === m.xCuts.length - 1 ? W : m.xCuts[dragV.idx + 1]) - 16;
      x = Math.max(lo, Math.min(hi, x));
      const even = evenColumnCuts(m.xCuts.length + 1, W)[dragV.idx];
      if (Math.abs(x - even) <= COLUMN_SNAP * W) x = even;
      onMetaChange(meta.map((mm, k) => (
        k === dragV.slice ? { ...mm, xCuts: mm.xCuts.map((xc, j) => (j === dragV.idx ? Math.round(x) : xc)) } : mm
      )));
      setLoupe({ dx: x * scale, dy: e.clientY - rect.top, imgX: x, imgY: (e.clientY - rect.top) / scale, axis: 'v', val: Math.round(x) });
    }
  };

  const endDrag = () => { setDragIdx(null); setDragV(null); setLoupe(null); };

  // Keyboard: move a cut with the arrow keys (Shift = 10px), within its neighbours.
  const nudgeCut = (i, delta) => {
    const lo = (i === 0 ? 0 : cuts[i - 1]) + MIN_GAP;
    const hi = (i === cuts.length - 1 ? H : cuts[i + 1]) - MIN_GAP;
    const y = Math.max(lo, Math.min(hi, cuts[i] + delta));
    onCutsChange(cuts.map((c, k) => (k === i ? Math.round(y) : c)));
  };

  // ---- loupe ----
  useEffect(() => {
    if (!loupe || !loupeRef.current || !sourceCanvas) return;
    const ctx = loupeRef.current.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#694D4D';
    ctx.fillRect(0, 0, LOUPE_SIZE, LOUPE_SIZE);
    const sw = LOUPE_SIZE / LOUPE_ZOOM;
    ctx.drawImage(sourceCanvas, loupe.imgX - sw / 2, loupe.imgY - sw / 2, sw, sw, 0, 0, LOUPE_SIZE, LOUPE_SIZE);
    ctx.strokeStyle = '#00A6F4';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (loupe.axis === 'h') { ctx.moveTo(0, LOUPE_SIZE / 2); ctx.lineTo(LOUPE_SIZE, LOUPE_SIZE / 2); }
    else { ctx.moveTo(LOUPE_SIZE / 2, 0); ctx.lineTo(LOUPE_SIZE / 2, LOUPE_SIZE); }
    ctx.stroke();
  }, [loupe, sourceCanvas]);

  const dragging = dragIdx !== null || dragV !== null;

  return (
    <div className="slicer-canvas">
      <div className="slicer-toolbar">
        <div className="slicer-zoom">
          <button
            type="button"
            className="slicer-zoom-btn"
            onClick={() => zoomTo(stepZoom(scale, -1))}
            disabled={scale <= MIN_ZOOM + 1e-3}
            aria-label="Zoom out"
            title="Zoom out (⌘/Ctrl −)"
          >
            −
          </button>
          <input
            type="range"
            className="slicer-zoom-slider"
            min={Math.log2(MIN_ZOOM)}
            max={Math.log2(MAX_ZOOM)}
            step="0.01"
            value={Math.log2(scale)}
            onChange={(e) => zoomTo(2 ** Number(e.target.value))}
            aria-label="Zoom"
            aria-valuetext={`${Math.round(scale * 100)}%`}
          />
          <button
            type="button"
            className="slicer-zoom-btn"
            onClick={() => zoomTo(stepZoom(scale, 1))}
            disabled={scale >= MAX_ZOOM - 1e-3}
            aria-label="Zoom in"
            title="Zoom in (⌘/Ctrl +)"
          >
            +
          </button>
          <span className="slicer-zoom-value">{Math.round(scale * 100)}%</span>
        </div>
        <div className="slicer-zoom-presets">
          <button
            type="button"
            className={`slicer-zoom-preset ${zoom === null ? 'active' : ''}`}
            onClick={() => zoomTo(null)}
            aria-pressed={zoom === null}
            title="Fit the width of the design (Shift+1 or ⌘/Ctrl 0)"
          >
            Fit width
          </button>
          <button
            type="button"
            className={`slicer-zoom-preset ${zoom === 'all' ? 'active' : ''}`}
            onClick={() => zoomTo('all')}
            aria-pressed={zoom === 'all'}
            title="Show the whole design (Shift+2)"
          >
            Fit all
          </button>
          <button
            type="button"
            className={`slicer-zoom-preset ${typeof zoom === 'number' && Math.abs(zoom - 1) < 1e-3 ? 'active' : ''}`}
            onClick={() => zoomTo(1)}
            aria-pressed={typeof zoom === 'number' && Math.abs(zoom - 1) < 1e-3}
            title="Actual size (Shift+0)"
          >
            100%
          </button>
        </div>
      </div>

      <div
        ref={viewportRef}
        className={`slicer-viewport ${spaceHeld ? 'is-pan-ready' : ''} ${panning ? 'is-panning' : ''}`}
        onPointerDownCapture={onViewportPointerDownCapture}
        onPointerMove={onViewportPointerMove}
        onPointerUp={endPan}
        onPointerCancel={endPan}
      >
      <div
        ref={wrapRef}
        className={`slicer-stage ${dragIdx !== null || dragV !== null ? 'is-dragging' : ''} ${scale < OVERVIEW_SCALE ? 'is-overview' : ''}`}
        style={{ width: W * scale, touchAction: dragging ? 'none' : 'auto' }}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onDoubleClick={(e) => {
          const rect = wrapRef.current.getBoundingClientRect();
          addCutAt((e.clientY - rect.top) / scale);
        }}
      >
        <img
          src={image.src}
          alt="Uploaded design"
          className={`slicer-image ${scale >= 2 ? 'is-pixelated' : ''}`}
          style={{ width: W * scale }}
          draggable={false}
        />

        {boundaries.slice(0, -1).map((y0, i) => {
          const y1 = boundaries[i + 1];
          const m = meta[i] || { cls: 1, xCuts: [] };
          const cls = classOf(m.cls);
          const tall = y1 - y0 > OUTLOOK_LIMIT;
          return (
            <div
              key={`band-${i}`}
              className={`slicer-band ${
                (dragIdx !== null && (i === dragIdx || i === dragIdx + 1)) || (dragV !== null && dragV.slice === i) ? 'is-near' : ''
              } ${m.excluded ? 'is-excluded' : ''}`}
              style={{ top: y0 * scale, height: (y1 - y0) * scale, background: `${cls.color}1F`, boxShadow: `inset 4px 0 0 ${cls.color}` }}
            >
              {m.xCuts.map((x, j) => (
                <div
                  key={j}
                  className="slicer-col-divider"
                  style={{ left: x * scale - 6 }}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    setDragV({ slice: i, idx: j });
                  }}
                  onDoubleClick={(e) => e.stopPropagation()}
                  title="Drag to move this column divider"
                >
                  <div className="slicer-col-line" style={{ background: cls.color }} />
                  <div className="slicer-col-grip" style={{ background: cls.color }}>⠿</div>
                </div>
              ))}
              <div
                className="slicer-band-tag"
                onDoubleClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  // X includes or leaves out this slice (not while a menu is open).
                  if ((e.key === 'x' || e.key === 'X') && !e.metaKey && !e.ctrlKey && !e.altKey && e.target.tagName !== 'SELECT') {
                    e.preventDefault();
                    toggleExcluded(i);
                  }
                }}
              >
                <label className="slicer-include" title="Include this slice in the download (X)">
                  <input
                    type="checkbox"
                    checked={!m.excluded}
                    onChange={() => toggleExcluded(i)}
                    aria-label={`Include slice ${i + 1} in the download`}
                  />
                  <span aria-hidden="true">{m.excluded ? 'Skipped' : 'Export'}</span>
                </label>
                {marks?.check.has(i)
                  ? <span className="slicer-mark is-check" title="A cut here moved in the design update; check it">Check</span>
                  : marks?.changed.has(i) && <span className="slicer-mark" title="Changed in the design update">Changed</span>}
                <select
                  value={m.cls}
                  onChange={(e) => setClassOf(i, Number(e.target.value))}
                  className="slicer-class-select"
                  style={{ borderColor: cls.color, color: cls.color }}
                  title="Slice type"
                  aria-label={`Slice ${i + 1} type`}
                >
                  {CLASSES.map(c => (
                    <option key={c.id} value={c.id} disabled={c.id === FOOTER_ID && i !== boundaries.length - 2}>
                      {c.name}{c.id === FOOTER_ID && i !== boundaries.length - 2 ? ' (last slice only)' : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="slicer-split"
                  onClick={() => addCutAt((boundaries[i] + boundaries[i + 1]) / 2)}
                  disabled={boundaries[i + 1] - boundaries[i] < 2 * MIN_GAP}
                >
                  Split this slice
                </button>
                <button
                  type="button"
                  className={`slicer-cols ${m.xCuts.length ? 'active' : ''}`}
                  onClick={() => setColumns(i, ((m.xCuts.length + 1) % MAX_COLUMNS) + 1)}
                  style={{ borderColor: cls.color, color: cls.color }}
                  title={`Columns: click to cycle 1 to ${MAX_COLUMNS} (always equal widths)`}
                  aria-label={`Slice ${i + 1}: ${m.xCuts.length + 1} column${m.xCuts.length ? 's' : ''}. Click for more.`}
                >
                  <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true">
                    <rect x="1.75" y="2.25" width="10.5" height="9.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                    <path d="M5.25 2.5v9M8.75 2.5v9" stroke="currentColor" strokeWidth="1.5" />
                  </svg>
                  {m.xCuts.length + 1}
                </button>
                {tall && <span className="slicer-warning" title={`Taller than ${OUTLOOK_LIMIT}px; Outlook may crop it`}>&gt;{OUTLOOK_LIMIT}px</span>}
              </div>
            </div>
          );
        })}

        {cuts.map((y, i) => (
          <div key={`cut-${i}`} className="slicer-cut" style={{ top: y * scale - 1 }}>
            <div className="slicer-cut-line" />
            <div
              className="slicer-cut-handle"
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture?.(e.pointerId);
                setDragIdx(i);
              }}
              title="Drag to move this cut"
            >
              <span
                tabIndex={0}
                role="slider"
                aria-orientation="vertical"
                aria-label={`Cut ${i + 1}`}
                aria-valuemin={0}
                aria-valuemax={H}
                aria-valuenow={y}
                aria-valuetext={`${y} pixels from the top. Arrow keys move it, Delete removes it.`}
                onKeyDown={(e) => {
                  const step = e.shiftKey ? 10 : 1;
                  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                    e.preventDefault();
                    nudgeCut(i, e.key === 'ArrowUp' ? -step : step);
                  } else if (e.key === 'Delete' || e.key === 'Backspace') {
                    e.preventDefault();
                    removeCut(i);
                  }
                }}
              >
                ⠿ {y}
              </span>
              <button
                type="button"
                className="slicer-cut-remove"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => { e.stopPropagation(); removeCut(i); }}
                title="Remove cut (merges into the slice above)"
                aria-label={`Remove cut ${i + 1}`}
              >
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2l-6 6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" /></svg>
              </button>
            </div>
          </div>
        ))}

        {loupe && (
          <div
            className="slicer-loupe"
            style={{
              left: Math.max(0, Math.min(W * scale - LOUPE_SIZE, loupe.dx - LOUPE_SIZE / 2)),
              top: loupe.dy > LOUPE_SIZE + 45 ? loupe.dy - LOUPE_SIZE - 24 : loupe.dy + 28
            }}
          >
            <canvas ref={loupeRef} width={LOUPE_SIZE} height={LOUPE_SIZE} aria-hidden="true" />
            <div className="slicer-loupe-label">{loupe.axis === 'h' ? 'y' : 'x'} {loupe.val}, {LOUPE_ZOOM}×</div>
          </div>
        )}
      </div>
      </div>
      <p className="slicer-hint">
        Drag the blue tabs to move cuts, double-click to add one, and press × on a tab to merge that slice upward.
        The columns button on a slice cycles 1 to {MAX_COLUMNS} columns. Untick Export to leave a slice out of the download.
        <br />
        Pinch or ⌘/Ctrl + scroll to zoom. Hold Space and drag to pan.
      </p>
    </div>
  );
}
