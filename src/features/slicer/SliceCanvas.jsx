// Interactive slice overlay: drag/add/remove horizontal cuts, per-slice class,
// column splits with draggable dividers, and a 4x loupe while dragging.
// Interaction model ported from new-dashboard/src/EmailSliceStudio.jsx;
// styling follows the app theme (see Slicer.css).

import { useEffect, useRef, useState } from 'react';
import { CLASSES, MAX_COLUMNS, OUTLOOK_LIMIT, classOf } from './classes';
import './Slicer.css';

const LOUPE_SIZE = 150;
const LOUPE_ZOOM = 4;
const MIN_GAP = 10; // px between neighbouring cuts while dragging
const EDGE_GUARD = 14; // no cuts closer than this to the image edges

export default function SliceCanvas({ image, sourceCanvas, cuts, meta, onCutsChange, onMetaChange }) {
  const containerRef = useRef(null);
  const wrapRef = useRef(null);
  const loupeRef = useRef(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [dragIdx, setDragIdx] = useState(null);
  const [dragV, setDragV] = useState(null);
  const [loupe, setLoupe] = useState(null);

  const W = image.width;
  const H = image.height;

  // Fit the image to the available width (never upscale).
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const update = () => setContainerWidth(el.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const available = Math.max(280, containerWidth - 40);
  const scale = Math.min(1, available / W);
  const boundaries = [0, ...cuts, H];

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
    nextMeta.splice(insertAt + 1, 0, { cls: source.cls, xCuts: [...source.xCuts] });
    onCutsChange(nextCuts);
    onMetaChange(nextMeta);
  };

  const removeCut = (i) => {
    onCutsChange(cuts.filter((_, k) => k !== i));
    const nextMeta = [...meta];
    nextMeta.splice(i + 1, 1); // merge into the slice above
    onMetaChange(nextMeta);
  };

  const setClassOf = (i, clsId) => {
    onMetaChange(meta.map((m, k) => (k === i ? { ...m, cls: clsId } : m)));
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
      onMetaChange(meta.map((mm, k) => (
        k === dragV.slice ? { ...mm, xCuts: mm.xCuts.map((xc, j) => (j === dragV.idx ? Math.round(x) : xc)) } : mm
      )));
      setLoupe({ dx: x * scale, dy: e.clientY - rect.top, imgX: x, imgY: (e.clientY - rect.top) / scale, axis: 'v', val: Math.round(x) });
    }
  };

  const endDrag = () => { setDragIdx(null); setDragV(null); setLoupe(null); };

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
    <div className="slicer-canvas" ref={containerRef}>
      <div
        ref={wrapRef}
        className="slicer-stage"
        style={{ width: W * scale, touchAction: dragging ? 'none' : 'auto' }}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onDoubleClick={(e) => {
          const rect = wrapRef.current.getBoundingClientRect();
          addCutAt((e.clientY - rect.top) / scale);
        }}
      >
        <img src={image.src} alt="Uploaded design" className="slicer-image" style={{ width: W * scale }} draggable={false} />

        {boundaries.slice(0, -1).map((y0, i) => {
          const y1 = boundaries[i + 1];
          const m = meta[i] || { cls: 1, xCuts: [] };
          const cls = classOf(m.cls);
          const tall = y1 - y0 > OUTLOOK_LIMIT;
          return (
            <div
              key={`band-${i}`}
              className="slicer-band"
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
              <div className="slicer-band-tag" onDoubleClick={(e) => e.stopPropagation()}>
                <select
                  value={m.cls}
                  onChange={(e) => setClassOf(i, Number(e.target.value))}
                  className="slicer-class-select"
                  style={{ borderColor: cls.color, color: cls.color }}
                  title="Slice type"
                >
                  {CLASSES.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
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
              <span>⠿ {y}</span>
              <button
                type="button"
                className="slicer-cut-remove"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => { e.stopPropagation(); removeCut(i); }}
                title="Remove cut (merges into the slice above)"
              >
                ×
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
            <canvas ref={loupeRef} width={LOUPE_SIZE} height={LOUPE_SIZE} />
            <div className="slicer-loupe-label">{loupe.axis === 'h' ? 'y' : 'x'} {loupe.val} · {LOUPE_ZOOM}×</div>
          </div>
        )}
      </div>
      <p className="slicer-hint">
        Drag the blue tabs to move cuts · double-click to add a cut · × merges a slice upward · columns: use the list on the right (max {MAX_COLUMNS})
      </p>
    </div>
  );
}
