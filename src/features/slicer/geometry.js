// Slice geometry — pure functions, no React.
//
// Turning model boxes into slices happens in layoutBands.js, an unmodified copy
// of the partner tool's file, so it can be replaced when that tool changes.
// This file holds gap detection and the glue for backend data.

import { CLASSES, DEFAULT_CLASS_ID, MAX_COLUMNS, classIdOf } from './classes';
import { computeRowStats, findSeparators, toSlices } from './layoutBands';

function colorDist(a, b) {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
}

// ---- pixel-only cut detection (no model): flat runs and colour jumps ----
export function detectCuts(canvas, tol, minRun) {
  const h = canvas.height;
  const { uniform, mean } = computeRowStats(canvas, tol);
  const cuts = [];
  const push = (y) => {
    y = Math.round(y);
    if (y < 14 || y > h - 14) return;
    for (const c of cuts) if (Math.abs(c - y) < 18) return;
    cuts.push(y);
  };
  let runStart = -1;
  const COLOR_JUMP = 30;
  for (let y = 0; y <= h; y++) {
    const u = y < h && uniform[y];
    if (u && runStart < 0) runStart = y;
    if ((!u || y === h) && runStart >= 0) {
      const runEnd = y;
      let segStart = runStart;
      for (let k = runStart + 1; k < runEnd; k++) {
        if (colorDist(mean[k], mean[k - 1]) > COLOR_JUMP) {
          if (k - segStart >= minRun) push((segStart + k) / 2);
          push(k);
          segStart = k;
        }
      }
      if (runEnd - segStart >= minRun) push((segStart + runEnd) / 2);
      runStart = -1;
    }
  }
  return cuts.sort((a, b) => a - b);
}

export function nms(boxes, thr) {
  boxes.sort((a, b) => b.conf - a.conf);
  const keep = [];
  for (const b of boxes) {
    let ok = true;
    for (const k of keep) {
      if (k.cls !== b.cls) continue;
      const ix = Math.max(0, Math.min(k.x1, b.x1) - Math.max(k.x0, b.x0));
      const iy = Math.max(0, Math.min(k.y1, b.y1) - Math.max(k.y0, b.y0));
      const inter = ix * iy;
      const ua = (k.x1 - k.x0) * (k.y1 - k.y0) + (b.x1 - b.x0) * (b.y1 - b.y0) - inter;
      if (inter / Math.max(1, ua) > thr) { ok = false; break; }
    }
    if (ok) keep.push(b);
  }
  return keep;
}

// ============================================================================
// Integration helpers (new)
// ============================================================================

/** Backend detections -> projector boxes (clamped, tiny boxes dropped, NMS 0.5 as in the tool). */
export function detectionsToBoxes(detections, W, H) {
  const boxes = (detections || [])
    .filter(d => d && d.bounding_box)
    .map(d => {
      const b = d.bounding_box;
      return {
        x0: Math.max(0, Math.min(W, Number(b.x1))),
        x1: Math.max(0, Math.min(W, Number(b.x2))),
        y0: Math.max(0, Math.min(H, Number(b.y1))),
        y1: Math.max(0, Math.min(H, Number(b.y2))),
        cls: classIdOf(d),
        conf: Number.isFinite(Number(d.confidence)) ? Number(d.confidence) : 0.5
      };
    })
    .filter(b => b.x1 - b.x0 > 8 && b.y1 - b.y0 > 8);
  return nms(boxes, 0.5);
}

/** Divider positions that split width W into n equal columns. */
export function evenColumnCuts(n, W) {
  const cuts = [];
  for (let c = 1; c < n; c++) cuts.push(Math.round((W * c) / n));
  return cuts;
}

/** Empty meta for `cutCount + 1` bands. */
export function defaultMeta(cutCount) {
  return Array.from({ length: cutCount + 1 }, () => ({ cls: DEFAULT_CLASS_ID, xCuts: [] }));
}

/**
 * Proposal from the model's detections, falling back to pixel gaps when the
 * model found nothing. Returns { cuts, meta, filled, source }, where `filled` is
 * the number of slices covering an area the model did not detect (set to Body).
 */
export function proposeSlices(canvas, detections, { tol = 12, minRun = 26 } = {}) {
  const W = canvas.width, H = canvas.height;
  const boxes = detectionsToBoxes(detections, W, H);
  if (boxes.length) {
    const separators = findSeparators(computeRowStats(canvas, tol));
    const { cuts, meta, filled } = toSlices(boxes, H, separators);
    return {
      cuts,
      // Rule: columns are always equal widths. (The model's boxes are a few
      // pixels off, which made dividers land off-centre.) The backend refuses
      // more than MAX_COLUMNS columns in one slice.
      meta: meta.map(m => ({ ...m, xCuts: evenColumnCuts(Math.min(m.xCuts.length + 1, MAX_COLUMNS), W) })),
      filled,
      source: 'model'
    };
  }
  const cuts = detectCuts(canvas, tol, minRun);
  return { cuts, meta: defaultMeta(cuts.length), filled: 0, source: 'pixels' };
}

/**
 * Saved backend slices -> editor state, or null if they don't fit this image
 * (different size or malformed), in which case the caller re-proposes.
 */
export function slicesFromSaved(saved, W, H) {
  if (!saved || saved.width !== W || saved.height !== H) return null;
  const cuts = Array.isArray(saved.cuts) ? saved.cuts.map(Number) : null;
  const sections = Array.isArray(saved.sections) ? saved.sections : null;
  if (!cuts || !sections || sections.length !== cuts.length + 1) return null;
  for (let i = 0; i < cuts.length; i++) {
    if (!(cuts[i] > (i ? cuts[i - 1] : 0) && cuts[i] < H)) return null;
  }
  const meta = sections.map(s => ({
    cls: Number.isInteger(s.cls) && s.cls >= 0 && s.cls < CLASSES.length ? s.cls : DEFAULT_CLASS_ID,
    xCuts: Array.isArray(s.x_cuts) ? s.x_cuts.map(Number).filter(x => x > 0 && x < W) : []
  }));
  return { cuts, meta };
}

/** Editor state -> body for PUT /predictions/{task_id}/slices. */
export function toSavePayload(cuts, meta, W, H) {
  return {
    width: W,
    height: H,
    cuts: cuts.map(Math.round),
    sections: meta.map(m => ({
      cls: m.cls,
      x_cuts: [...(m.xCuts || [])].map(Math.round).sort((a, b) => a - b)
    }))
  };
}

/** Rectangles for export: one per band and column, top-to-bottom, left-to-right. */
export function sliceRects(cuts, meta, W, H) {
  const bounds = [0, ...cuts, H];
  const rects = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const m = meta[i] || { cls: DEFAULT_CLASS_ID, xCuts: [] };
    const xb = [0, ...(m.xCuts || []), W];
    for (let c = 0; c < xb.length - 1; c++) {
      rects.push({
        sliceIndex: i,
        column: c,
        columns: xb.length - 1,
        cls: m.cls,
        x0: xb[c], x1: xb[c + 1],
        y0: bounds[i], y1: bounds[i + 1]
      });
    }
  }
  return rects;
}
