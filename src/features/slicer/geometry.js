// Slice geometry — pure functions, no React.
//
// Turning model boxes into slices happens in layoutBands.js, an unmodified copy
// of the partner tool's file, so it can be replaced when that tool changes.
// This file holds gap detection and the glue for backend data.

import { CLASSES, DEFAULT_CLASS_ID, MAX_COLUMNS, classIdOf } from './classes';
import { computeRowStats, findSeparators, layoutRows } from './layoutBands';
import { absorbFrames, absorbStrips, findSectionEdges, findSections, mergeSlivers, snapCutsToEdges } from './sections';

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

// ============================================================================
// Slicing rules, applied on top of the model's layout (layoutBands.js)
// ============================================================================

const CLS = { HERO: 0, BODY: 1, CTA: 2, LOGO: 3, PRODUCT: 4, FOOTER: 5 };
const CONTENT = new Set([CLS.HERO, CLS.BODY, CLS.PRODUCT]);

const FOOTER_MIN_START = 0.5;  // a footer must start in the bottom half of the design
const LOGO_MAX_START_SHARE = 0.2; // a logo slice starts in the top 20% of the design...
const LOGO_MAX_START_PX = 600;    // ...or the top 600px, whichever is lower
const BAR_MAX_HEIGHT = 160;       // an announcement bar is a short band...
const BAR_MIN_SPAN = 0.7;         // ...whose content spans at least 70% of the width...
const BAR_MAX_GAP = 0.15;         // ...with no horizontal gap wider than 15% (a logo + nav has one)
const INK_DIFF = 60;              // colour difference from the background that counts as content
const CAPTION_MAX_SHARE = 0.4;  // a caption row is at most 40% of the grid row's height
const GUTTER_HALF = 0.01;       // gutter checked = divider ± 1% of the width
const GUTTER_TOL = 40;          // max colour spread in a clear gutter (text is far above this)
const GRID_GUTTER = 6;          // px each side of a divider checked for a grid's gutter
const GRID_GUTTER_TOL = 20;      // max colour spread in a gutter row
const GRID_CLEAR_SHARE = 0.7;   // real grids measure 0.85-1.0; full-bleed photos about 0.35
const GRID_INK_CLEAR_SHARE = 0.85; // recovered grid rows: share of content rows with clear gutters
const GRID_ROW_MAX_RATIO = 1.25;  // a recovered row is at most 25% taller than the grid's row
const GUTTER_BG_MATCH = 30;
const FILL_DIFF = 20;           // a pixel this far from the page colour is filled (light photo backdrops count)
const SPLIT_MIN_FILL = 0.35;    // a Body/Hero row splits only when every column is at least this filled (text is ~0.15)
const GUTTER_LINE = 2;
const MIXED_GAP = 12;          // px (at 600 wide) of plain rows between a photo, text and a button to cut there
const EDGE_SLIVER = 12;        // px (at 600 wide): content this thin at a band's edge belongs to its neighbour
const MIXED_MIN_PART = 48;
const HEADER_BAR_MAX = 100;     // px (at 600 wide): a short non-photo strip above the hero (announcement bar, nav)
const HERO_MIN_SPAN = 0.8;      // the opening photo must span most of the width to be the Hero
const HERO_MIN_H = 240;         // ...and be this tall (px at 600 wide)     // px (at 600 wide): smallest part a mixed row is cut into; smaller ones join a neighbour
const PHOTO_FILL = 0.75;       // a part this filled is a picture (or a button when short)
const TEXT_FILL = 0.6;         // a part less filled than this is text (antialiased type is 0.3-0.5)
const BUTTON_MAX_H = 110;      // px (at 600 wide): a filled part this short and wide is a button
const BUTTON_MIN_SPAN = 0.3;   // ...spanning at least 30% of the width          // px each side of a divider that must be page background (narrow gutters are ~15px)     // a gutter found by pixels is the page background: colour within this of it
const SPLIT_MIN_INK = 0.12;     // each column of a split product row holds content at least 12% of its width (a slim dress is ~20%)
const TOP_LOGO_MIN = 40;        // undetected strip above the first box worth checking for a logo (px)
const TOP_LOGO_GAP = 6;         // plain rows needed between that logo and what's below

// The class covering the most (width × confidence) in a row; Body if empty.
function dominantClass(members) {
  const score = {};
  for (const m of members) score[m.cls] = (score[m.cls] || 0) + m.conf * (m.x1 - m.x0);
  const ranked = Object.keys(score).sort((a, b) => score[b] - score[a]);
  return ranked.length ? Number(ranked[0]) : CLS.BODY;
}

// True when nothing crosses the column dividers between y0 and y1, i.e. the
// row's content sits inside the columns (captions) rather than across them
// (a full-width line of text).
function guttersClear(canvas, y0, y1, columns) {
  const W = canvas.width;
  const top = Math.max(0, Math.floor(y0)), h = Math.max(1, Math.floor(y1) - top);
  const half = Math.max(2, Math.round(GUTTER_HALF * W));
  const ctx = canvas.getContext('2d');
  for (const x of evenColumnCuts(columns, W)) {
    const left = Math.max(0, x - half), w = Math.min(W - left, 2 * half);
    const { data } = ctx.getImageData(left, top, w, h);
    const mn = [255, 255, 255], mx = [0, 0, 0];
    for (let i = 0; i < data.length; i += 8) {
      for (let c = 0; c < 3; c++) {
        const v = data[i + c];
        if (v < mn[c]) mn[c] = v;
        if (v > mx[c]) mx[c] = v;
      }
    }
    if (mx.some((v, c) => v - mn[c] > GUTTER_TOL)) return false;
  }
  return true;
}

// Last pixel row in [y0, y1) that isn't flat background, or y0 if none.
function lastInkRow({ uniform }, y0, y1) {
  for (let y = Math.min(uniform.length, Math.floor(y1)) - 1; y >= Math.ceil(y0); y--) {
    if (!uniform[y]) return y + 1;
  }
  return y0;
}

// Share of the row's height where every divider has plain background around
// it (a gutter). Product grids have gutters between items; a full-bleed photo
// that the model happened to box in two halves doesn't.
function gutterShare(canvas, y0, y1, columns) {
  const W = canvas.width;
  const top = Math.max(0, Math.floor(y0)), h = Math.max(1, Math.floor(y1) - top);
  const ctx = canvas.getContext('2d');
  const strips = evenColumnCuts(columns, W).map(x => {
    const left = Math.max(0, x - GRID_GUTTER), w = Math.min(W - left, 2 * GRID_GUTTER + 1);
    return { w, data: ctx.getImageData(left, top, w, h).data };
  });
  let clear = 0, rows = 0;
  for (let r = 0; r < h; r += 4) {
    rows++;
    const ok = strips.every(({ w, data }) => {
      const mn = [255, 255, 255], mx = [0, 0, 0];
      for (let c = 0; c < w; c++) {
        const i = (r * w + c) * 4;
        for (let k = 0; k < 3; k++) {
          if (data[i + k] < mn[k]) mn[k] = data[i + k];
          if (data[i + k] > mx[k]) mx[k] = data[i + k];
        }
      }
      return mx.every((v, k) => v - mn[k] <= GRID_GUTTER_TOL);
    });
    if (ok) clear++;
  }
  return rows ? clear / rows : 0;
}

// Share of each of `n` equal columns' width that holds content (differs from
// the row's background, taken from its top-left pixel), sampled every 4th row.
function columnInkShares(canvas, y0, y1, n) {
  const W = canvas.width, top = Math.max(0, Math.floor(y0)), h = Math.max(1, Math.floor(y1) - top);
  const { data } = canvas.getContext('2d').getImageData(0, top, W, h);
  const bg = [data[0], data[1], data[2]];
  const ink = new Uint8Array(W);
  for (let y = 0; y < h; y += 4) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > INK_DIFF) ink[x] = 1;
    }
  }
  const bounds = [0, ...evenColumnCuts(n, W), W];
  return bounds.slice(0, -1).map((x0, c) => {
    const x1 = bounds[c + 1];
    let first = -1, last = -1;
    for (let x = x0; x < x1; x++) if (ink[x]) { if (first < 0) first = x; last = x; }
    return first < 0 ? 0 : (last - first + 1) / (x1 - x0);
  });
}

// Columns for a Product row the model boxed as one piece (two outfits in one
// box): the most equal columns, 4 down to 2, whose dividers all fall in
// gutters (the page background for most of the height) and whose columns all
// hold real content. A single product crosses the centre, so it stays whole.
// The email's page colour: the most common colour of its plain rows.
const pageColours = new WeakMap();
function pageColour(stats) {
  if (pageColours.has(stats)) return pageColours.get(stats);
  const counts = new Map();
  let best = null, bestCount = 0;
  for (let y = 0; y < stats.uniform.length; y++) {
    if (!stats.uniform[y]) continue;
    const m = stats.mean[y], key = m.map(v => Math.round(v / 8)).join(',');
    const n = (counts.get(key) || 0) + 1;
    counts.set(key, n);
    if (n > bestCount) { bestCount = n; best = m; }
  }
  pageColours.set(stats, best);
  return best;
}

// The row's background: the plain gap its top cut sits in (rows are cut in
// the middle of gaps), so sections on their own colour keep it. A row with no
// gap at its top (the first row, or a cut at a colour change inside a photo)
// uses the email's page colour rather than a plain patch of the photo.
function rowBackground(stats, y0) {
  const top = Math.floor(y0);
  if (top >= 2 && top + 2 < stats.uniform.length && stats.uniform[top - 2] && stats.uniform[top] && stats.uniform[top + 2]) {
    return stats.mean[top];
  }
  return pageColour(stats);
}

// Share of the row's height where every divider strip is the page background
// colour. A real gutter is background; a flat studio backdrop inside a photo,
// or a solid button, is plain too but a different colour.
function gutterBackgroundShare(canvas, y0, y1, columns, bg, stats = null) {
  const W = canvas.width;
  const top = Math.max(0, Math.floor(y0)), h = Math.max(1, Math.floor(y1) - top);
  const ctx = canvas.getContext('2d');
  const strips = evenColumnCuts(columns, W).map(x => {
    const left = Math.max(0, x - GRID_GUTTER), w = Math.min(W - left, 2 * GRID_GUTTER + 1);
    return { w, data: ctx.getImageData(left, top, w, h).data };
  });
  let match = 0, rows = 0;
  for (let r = 0; r < h; r += stats ? 2 : 4) {
    if (stats && stats.uniform[top + r]) continue; // with stats: only rows that hold content
    rows++;
    const ok = strips.every(({ w, data }) => {
      const sum = [0, 0, 0];
      for (let c = 0; c < w; c++) for (let k = 0; k < 3; k++) sum[k] += data[(r * w + c) * 4 + k];
      return sum.reduce((d, v, k) => d + Math.abs(v / w - bg[k]), 0) <= GUTTER_BG_MATCH;
    });
    if (ok) match++;
  }
  return rows ? match / rows : 0;
}

// Share of the row's height where the divider line itself (± GUTTER_LINE px)
// is page background at every divider. Narrow gutters pass; a flat photo
// backdrop or a button (not the page colour) doesn't.
function gutterLineShare(canvas, y0, y1, columns, bg, stats = null) {
  const W = canvas.width;
  const top = Math.max(0, Math.floor(y0)), h = Math.max(1, Math.floor(y1) - top);
  const ctx = canvas.getContext('2d');
  const strips = evenColumnCuts(columns, W).map(x => {
    const left = Math.max(0, x - GUTTER_LINE), w = Math.min(W - left, 2 * GUTTER_LINE + 1);
    return { w, data: ctx.getImageData(left, top, w, h).data };
  });
  let match = 0, rows = 0;
  for (let r = 0; r < h; r += 2) {
    // Blank rows (between lines of text) say nothing about columns.
    if (stats && stats.uniform[top + r]) continue;
    rows++;
    const ok = strips.every(({ w, data }) => {
      for (let c = 0; c < w; c++) {
        const i = (r * w + c) * 4;
        if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > GUTTER_BG_MATCH) return false;
      }
      return true;
    });
    if (ok) match++;
  }
  return rows ? match / rows : 0;
}

// Dividers at n equal columns fall in gutters: plain strips around them, or a
// line of page background (narrow gutters). With `pageOnly`, only page
// background counts (gutters found in the pixels, not the model's boxes).
function guttersAt(canvas, r, n, bg, pageOnly, stats = null) {
  if (bg && gutterLineShare(canvas, r.y0, r.y1, n, bg, stats) >= GRID_CLEAR_SHARE) return true;
  if (gutterShare(canvas, r.y0, r.y1, n) < GRID_CLEAR_SHARE) return false;
  return !pageOnly || !bg || gutterBackgroundShare(canvas, r.y0, r.y1, n, bg) >= GRID_CLEAR_SHARE;
}

// For each of n equal columns: the share of its pixels, on rows with content,
// that differ from the page colour. Photos fill their column; text doesn't.
function columnFill(canvas, stats, y0, y1, n, bg) {
  const W = canvas.width, top = Math.max(0, Math.floor(y0)), h = Math.max(1, Math.floor(y1) - top);
  const { data } = canvas.getContext('2d').getImageData(0, top, W, h);
  const bounds = [0, ...evenColumnCuts(n, W), W];
  const filled = new Array(n).fill(0), total = new Array(n).fill(0);
  for (let r = 0; r < h; r += 3) {
    if (stats.uniform[top + r]) continue;
    for (let c = 0; c < n; c++) {
      for (let x = bounds[c]; x < bounds[c + 1]; x += 3) {
        const i = (r * W + x) * 4;
        total[c]++;
        if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > FILL_DIFF) filled[c]++;
      }
    }
  }
  return filled.map((f, c) => (total[c] ? f / total[c] : 0));
}

function splitProductRow(canvas, r, stats = null, { solid = false } = {}) {
  const bg = stats ? rowBackground(stats, r.y0, r.y1) : null;
  for (let n = MAX_COLUMNS; n >= 2; n--) {
    // Gutters found only in the pixels must be the page background (not a
    // plain backdrop inside a photo). Rows with no plain background skip that.
    if (!guttersAt(canvas, r, n, bg, true, stats)) continue;
    // Rows the model didn't call Product split only into solid pictures.
    if (solid && !(bg && columnFill(canvas, stats, r.y0, r.y1, n, bg).every(f => f >= SPLIT_MIN_FILL))) continue;
    if (columnInkShares(canvas, r.y0, r.y1, n).every(share => share >= SPLIT_MIN_INK)) return n;
  }
  return 1;
}

/**
 * Rules for product grids:
 *  0. Columns need gutters: a row whose dividers don't have plain background
 *     around them for most (70%) of its height is one picture (a full-bleed
 *     photo boxed in two halves), so it gets one column and its main class.
 *  1. A row with 2+ columns, all content (Hero/Body/Product), is a Product row.
 *     A row containing a logo is a Logo row (logo + nav links); rows with a
 *     CTA or Footer box keep the model's class.
 *  1b. A Product row gets the equal columns its gutters show when that's more
 *     than the model's boxes (splitProductRow).
 *  2. Image + name stay together: a short row right under a Product grid whose
 *     content sits inside the columns (captions) is merged into the grid.
 * Columns are always equal widths (see proposeSlices).
 * rows: output of layoutRows(); stats: computeRowStats() of the same canvas.
 * Returns [{ y0, y1, cls, columns, filled }].
 */
export function applyGridRules(rows, canvas, stats) {
  const W = canvas.width;
  const out = rows.map(r => {
    const bg = rowBackground(stats, r.y0, r.y1);
    let columns = Math.min(r.members.length > 1 ? r.xCuts.length + 1 : 1, MAX_COLUMNS);
    if (columns >= 2 && !guttersAt(canvas, r, columns, bg, false, stats)) columns = 1;
    let cls = dominantClass(r.members);
    if (r.members.some(m => m.cls === CLS.LOGO)) cls = CLS.LOGO; // logo + nav links is a header
    else if (columns >= 2 && r.members.every(m => CONTENT.has(m.cls))) cls = CLS.PRODUCT;
    // Gutters decide a content row's columns when they show more than the
    // model's boxes did: it often boxes two items as one, or calls two
    // side-by-side photos one Body. Split that way, the row is a Product row.
    if (CONTENT.has(cls) && r.members.every(m => CONTENT.has(m.cls))) {
      const split = splitProductRow(canvas, r, stats, { solid: cls !== CLS.PRODUCT });
      if (split > columns) { columns = split; cls = CLS.PRODUCT; }
    }
    // Columns are left to the gutter check above; members are kept for the caption rule.
    return { y0: r.y0, y1: r.y1, cls, columns, filled: r.filled, members: r.members };
  });

  for (let i = 0; i + 1 < out.length; i++) {
    const grid = out[i], next = out[i + 1];
    if (grid.cls !== CLS.PRODUCT || grid.columns < 2) continue;
    // For an undetected row, judge the content, not the blank space after it.
    const contentEnd = next.filled ? lastInkRow(stats, next.y0, next.y1) : next.y1;
    if (contentEnd <= next.y0) continue; // blank row: nothing to keep together
    if (contentEnd - next.y0 > CAPTION_MAX_SHARE * (grid.y1 - grid.y0)) continue;
    const columnWidth = W / grid.columns;
    const textOnly = next.filled || next.members.every(m =>
      (m.cls === CLS.BODY || m.cls === CLS.PRODUCT) && m.x1 - m.x0 <= 1.1 * columnWidth);
    if (!textOnly) continue;
    if (!guttersClear(canvas, next.y0, contentEnd, grid.columns)) continue;
    grid.y1 = next.y1;
    out.splice(i + 1, 1);
  }
  return out.map(r => ({ y0: r.y0, y1: r.y1, cls: r.cls, columns: r.columns, filled: r.filled }));
}

// An announcement bar ("WINTER SALE: 30% OFF ... CODE GIFT30") that the model
// called Logo: a short band on a plain background whose content is one run of
// text across most of the width. A logo is a compact mark; a logo with nav
// links has a wide gap between them.
function isTextBar(canvas, r) {
  if (r.y1 - r.y0 > BAR_MAX_HEIGHT) return false;
  const W = canvas.width, top = Math.floor(r.y0), h = Math.max(1, Math.floor(r.y1) - top);
  const { data } = canvas.getContext('2d').getImageData(0, top, W, h);
  const bg = [data[0], data[1], data[2]];
  // Plain background: the left and right edge columns match the top-left pixel.
  for (let y = 0; y < h; y += 2) {
    for (const x of [0, W - 1]) {
      const i = (y * W + x) * 4;
      if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > INK_DIFF) return false;
    }
  }
  const ink = new Uint8Array(W);
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > INK_DIFF) ink[x] = 1;
    }
  }
  const first = ink.indexOf(1), last = ink.lastIndexOf(1);
  if (first < 0 || (last - first) / W < BAR_MIN_SPAN) return false;
  let gap = 0, run = 0;
  for (let x = first; x <= last; x++) { run = ink[x] ? 0 : run + 1; gap = Math.max(gap, run); }
  return gap / W <= BAR_MAX_GAP;
}

// True when [y0, y1) looks like a row of an n-column grid: gutters at every
// divider and content in every column.
// Stricter than gutterShare: only rows with content count, so a paragraph
// (whose lines cross the dividers) fails even with generous line spacing.
function inkRowGutterShare(canvas, stats, y0, y1, n) {
  const W = canvas.width, top = Math.max(0, Math.floor(y0)), h = Math.max(1, Math.floor(y1) - top);
  const ctx = canvas.getContext('2d');
  const strips = evenColumnCuts(n, W).map(x => {
    const left = Math.max(0, x - GRID_GUTTER), w = Math.min(W - left, 2 * GRID_GUTTER + 1);
    return { w, data: ctx.getImageData(left, top, w, h).data };
  });
  let clear = 0, rows = 0;
  for (let r = 0; r < h; r += 2) {
    if (stats.uniform[top + r]) continue;
    rows++;
    const ok = strips.every(({ w, data }) => {
      const mn = [255, 255, 255], mx = [0, 0, 0];
      for (let c = 0; c < w; c++) {
        const i = (r * w + c) * 4;
        for (let k = 0; k < 3; k++) {
          if (data[i + k] < mn[k]) mn[k] = data[i + k];
          if (data[i + k] > mx[k]) mx[k] = data[i + k];
        }
      }
      return mx.every((v, k) => v - mn[k] <= GRID_GUTTER_TOL);
    });
    if (ok) clear++;
  }
  return rows ? clear / rows : 0;
}

function looksLikeGridRow(canvas, stats, y0, y1, n) {
  if (inkRowGutterShare(canvas, stats, y0, y1, n) < GRID_INK_CLEAR_SHARE) return false;
  if (!columnInkShares(canvas, y0, y1, n).every(share => share >= SPLIT_MIN_INK)) return false;
  // The gutters must be page background: a solid button or a photo backdrop
  // is plain across the dividers too, but isn't a row of products.
  const bg = rowBackground(stats, y0, y1);
  return !bg || gutterBackgroundShare(canvas, y0, y1, n, bg, stats) >= GRID_INK_CLEAR_SHARE;
}

// Cut positions inside [y0, y1): the middle of each plain run at least
// TOP_LOGO_GAP rows long.
function plainGapCuts({ uniform }, y0, y1, minRun = TOP_LOGO_GAP) {
  const cuts = [];
  let run = 0;
  for (let y = Math.ceil(y0); y <= Math.floor(y1); y++) {
    if (y < Math.floor(y1) && uniform[y]) { run++; continue; }
    if (run >= minRun) cuts.push(y - Math.ceil(run / 2));
    run = 0;
  }
  return cuts;
}

/**
 * Grid continuation rule: the model sometimes misses a whole row of a product
 * grid, which then lands in the row above or below (e.g. under a "Shop here"
 * link). For each Product grid, the neighbouring non-Product row is checked:
 * its part next to the grid, cut at a plain gap, becomes another grid row with
 * the same columns when it looks like one (gutters on every content row,
 * content in every column) and is 0.5-1.25x as tall as the grid's row.
 * Repeats until nothing changes, so several missed rows are recovered.
 */
export function extendGrids(rows, canvas, stats) {
  let out = rows.map(r => ({ ...r }));
  for (let guard = 0; guard < 50; guard++) {
    let changed = false;
    for (let i = 0; i < out.length && !changed; i++) {
      const grid = out[i];
      if (grid.cls !== CLS.PRODUCT || grid.columns < 2) continue;
      const n = grid.columns, gridH = grid.y1 - grid.y0;
      const minH = 0.5 * gridH, maxH = GRID_ROW_MAX_RATIO * gridH;
      for (const dir of [-1, 1]) {
        const j = i + dir, nb = out[j];
        if (!nb || nb.cls === CLS.PRODUCT || nb.cls === CLS.FOOTER || nb.cls === CLS.LOGO) continue;
        // Candidate cuts, farthest from the grid first (largest piece first).
        const cuts = [...plainGapCuts(stats, nb.y0, nb.y1), dir < 0 ? nb.y0 : nb.y1];
        cuts.sort((a, b) => (dir < 0 ? a - b : b - a));
        for (const cut of cuts) {
          const y0 = dir < 0 ? cut : nb.y0, y1 = dir < 0 ? nb.y1 : cut;
          if (y1 - y0 < minH || y1 - y0 > maxH || !looksLikeGridRow(canvas, stats, y0, y1, n)) continue;
          const piece = { y0, y1, cls: CLS.PRODUCT, columns: n, filled: nb.filled };
          const rest = dir < 0 ? { ...nb, y1: y0 } : { ...nb, y0: y1 };
          const keepRest = rest.y1 - rest.y0 > 1;
          const replacement = dir < 0 ? [...(keepRest ? [rest] : []), piece] : [piece, ...(keepRest ? [rest] : [])];
          out.splice(Math.min(i, j) + (dir < 0 ? 0 : 1), 1, ...replacement);
          changed = true;
          break;
        }
        if (changed) break;
      }
    }
    if (!changed) break;
  }
  return out;
}

/**
 * Top logo rule: a mark above the first detected box (the model often misses a
 * small wordmark sitting just above the hero) gets its own slice when plain
 * background separates it from what's below. It's a Logo, or Body if it's a
 * text announcement bar. Runs before applyLogoRule, which keeps one Logo.
 */
export function splitTopLogo(rows, boxes, canvas, stats) {
  if (!rows.length || !boxes.length || rows[0].y0 > 0) return rows;
  const firstTop = Math.min(...boxes.map(b => b.y0));
  const first = rows[0];
  if (first.cls === CLS.LOGO || firstTop < TOP_LOGO_MIN || first.y1 <= firstTop) return rows;
  const { uniform } = stats;
  let inkStart = -1;
  for (let y = 0; y < Math.floor(firstTop); y++) if (!uniform[y]) { inkStart = y; break; }
  if (inkStart < 0) return rows; // nothing up there
  const inkEnd = lastInkRow(stats, inkStart, firstTop);
  // The first plain run after the mark, at least TOP_LOGO_GAP rows long, before the box (+ a little slack).
  const limit = Math.min(Math.floor(first.y1) - 1, Math.floor(firstTop) + 20);
  // Cut in the middle of that run.
  let run = 0, cut = -1;
  for (let y = inkEnd; y <= limit + 1; y++) {
    if (y <= limit && uniform[y]) { run++; continue; }
    if (run >= TOP_LOGO_GAP) { cut = y - Math.ceil(run / 2); break; }
    run = 0;
  }
  if (cut <= inkStart) return rows;
  const head = { y0: 0, y1: cut, cls: CLS.LOGO, columns: 1, filled: true };
  if (isTextBar(canvas, head)) head.cls = CLS.BODY;
  return [head, { ...first, y0: cut }, ...rows.slice(1)];
}

/**
 * Logo rule: at most one Logo slice, near the top. The first Logo row starting
 * in the top 20% (or 600px) that isn't a text announcement bar keeps the class;
 * any other Logo row is a heading, bar or image the model mislabelled and
 * becomes Body. (Logos inside the footer are
 * absorbed by the footer rule.)
 */
// What a horizontal band holds: 'photo', 'button', 'text', 'mixed' or 'blank'.
function bandShape(canvas, stats, y0, y1, bg) {
  const W = canvas.width, scale = W / 600;
  // Runs of content rows; thin ones at the band's edges are the edge of a
  // neighbouring picture (cuts aren't pixel-exact), not this band's content.
  const runs = [];
  for (let y = Math.ceil(y0); y < Math.floor(y1); y++) {
    if (stats.uniform[y]) continue;
    if (runs.length && runs.at(-1)[1] === y - 1) runs.at(-1)[1] = y;
    else runs.push([y, y]);
  }
  const thin = run => run[1] - run[0] + 1 < EDGE_SLIVER * scale;
  while (runs.length && thin(runs[0]) && runs[0][0] - Math.ceil(y0) < EDGE_SLIVER * scale) runs.shift();
  while (runs.length && thin(runs.at(-1)) && Math.floor(y1) - runs.at(-1)[1] < EDGE_SLIVER * scale) runs.pop();
  if (!runs.length) return { kind: 'blank', span: 0 };
  const first = runs[0][0], last = runs.at(-1)[1];
  const h = last - first + 1;
  const { data } = canvas.getContext('2d').getImageData(0, first, W, h);
  let filled = 0, total = 0, left = W, right = -1;
  for (let r = 0; r < h; r += 2) {
    for (let x = 0; x < W; x += 2) {
      const i = (r * W + x) * 4;
      total++;
      if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > FILL_DIFF) {
        filled++;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }
  // Fill is measured over the content's own width, so a centred photo with
  // margins still reads as a photo.
  const span = right >= left ? (right - left + 2) / W : 0;
  const fill = span ? filled / total / span : 0;
  if (fill >= PHOTO_FILL) return { kind: h <= BUTTON_MAX_H * scale && span >= BUTTON_MIN_SPAN ? 'button' : 'photo', span, h };
  return { kind: fill < TEXT_FILL ? 'text' : 'mixed', span, h };
}

/** What a band holds: photo, button, text, mixed or blank. */
function bandKind(canvas, stats, y0, y1, bg) {
  return bandShape(canvas, stats, y0, y1, bg).kind;
}

/**
 * Hero rule: an email that opens on a big picture opens on its Hero. The first
 * slice below any logo or short header bar becomes Hero when it is a tall,
 * (nearly) full-width photo; the model often calls these Body. Only the top
 * is looked at, so the rule adds at most one Hero; a row the model called
 * Product stays Product, and an email that opens
 * with text, a button or a product grid is left alone. Labels only: no cuts move.
 */
export function applyHeroRule(rows, canvas, stats) {
  const scale = canvas.width / 600;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.cls === CLS.HERO) return rows;
    if (r.cls === CLS.LOGO) continue;
    const bg = rowBackground(stats, r.y0);
    const shape = bandShape(canvas, stats, r.y0, r.y1, bg);
    if (shape.kind === 'blank') continue;
    const header = r.y1 - r.y0 <= HEADER_BAR_MAX * scale && shape.kind !== 'photo';
    if (header) continue;
    const hero = r.columns === 1 && r.cls === CLS.BODY && shape.kind === 'photo'
      && shape.span >= HERO_MIN_SPAN && shape.h >= HERO_MIN_H * scale;
    return hero ? rows.map((x, j) => (j === i ? { ...x, cls: CLS.HERO } : x)) : rows;
  }
  return rows;
}

/**
 * Mixed rows: the model sometimes boxes a photo, the text under it and a
 * button as one piece. A one-column content row is cut at a plain gap
 * (MIXED_GAP rows of background) only where the kind of content changes,
 * so paragraphs of text stay together and a photo isn't cut at a white band
 * inside it. Text parts become Body, buttons CTA; pictures keep the row's class.
 */
export function splitMixedRows(rows, canvas, stats) {
  const W = canvas.width, scale = W / 600;
  const out = [];
  for (const r of rows) {
    const bg = r.columns === 1 && CONTENT.has(r.cls) ? rowBackground(stats, r.y0, r.y1) : null;
    // Only gaps inside the row: a run at its top or bottom is its own margin.
    const gaps = bg ? plainGapCuts(stats, r.y0, r.y1, MIXED_GAP * scale)
      .filter(y => y - r.y0 >= MIXED_MIN_PART * scale && r.y1 - y >= MIXED_MIN_PART * scale) : [];
    if (!gaps.length) { out.push(r); continue; }
    const bounds = [r.y0, ...gaps, r.y1];
    let parts = [];
    for (let i = 0; i + 1 < bounds.length; i++) {
      parts.push({ y0: bounds[i], y1: bounds[i + 1], kind: bandKind(canvas, stats, bounds[i], bounds[i + 1], bg) });
    }
    // Blank parts join the part before them; then neighbours of one kind merge.
    parts = parts.reduce((list, p) => {
      const prev = list.at(-1);
      if (prev && (p.kind === 'blank' || p.kind === prev.kind || prev.kind === 'blank')) {
        prev.y1 = p.y1;
        if (prev.kind === 'blank') prev.kind = p.kind;
      } else list.push({ ...p });
      return list;
    }, []);
    // Slivers (the edge of a neighbouring picture, a stray line) join the part
    // next to them rather than becoming slices.
    for (let i = 0; i < parts.length && parts.length > 1;) {
      if (parts[i].y1 - parts[i].y0 >= MIXED_MIN_PART * scale) { i++; continue; }
      const into = i > 0 ? parts[i - 1] : parts[i + 1];
      into.y0 = Math.min(into.y0, parts[i].y0);
      into.y1 = Math.max(into.y1, parts[i].y1);
      parts.splice(i, 1);
    }
    const kinds = new Set(parts.map(p => p.kind));
    if (parts.length < 2 || kinds.has('mixed') || kinds.has('blank')) {
      out.push(r);
      continue;
    }
    for (const p of parts) {
      const cls = p.kind === 'button' ? CLS.CTA : p.kind === 'text' ? CLS.BODY : r.cls;
      out.push({ ...r, y0: p.y0, y1: p.y1, cls });
    }
  }
  return out;
}

export function applyLogoRule(rows, H, canvas = null) {
  const limit = Math.max(LOGO_MAX_START_PX, LOGO_MAX_START_SHARE * H);
  const keep = rows.findIndex(r => r.cls === CLS.LOGO && r.y0 < limit && !(canvas && isTextBar(canvas, r)));
  return rows.map((r, i) => (r.cls === CLS.LOGO && i !== keep ? { ...r, cls: CLS.BODY } : r));
}

/**
 * Footer rule: at most one Footer, always the last slice.
 * The footer starts at the first Footer row in the bottom half of the design
 * that has no CTA below it, and runs to the bottom (everything below it is
 * merged in, e.g. legal text). A footer never swallows a CTA. Footer rows
 * higher up are mislabelled and become Body.
 */
export function applyFooterRule(rows, H) {
  const lastCta = rows.map(r => r.cls).lastIndexOf(CLS.CTA);
  const start = rows.findIndex((r, i) => r.cls === CLS.FOOTER && r.y0 >= FOOTER_MIN_START * H && i > lastCta);
  const kept = start < 0 ? rows : [
    ...rows.slice(0, start),
    { y0: rows[start].y0, y1: H, cls: CLS.FOOTER, columns: 1, filled: false }
  ];
  return kept.map((r, i) => (r.cls === CLS.FOOTER && i !== kept.length - 1 ? { ...r, cls: CLS.BODY } : r));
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
    const stats = computeRowStats(canvas, tol);
    const edges = findSectionEdges(canvas);
    let rows = layoutRows(boxes, H, findSeparators(stats));
    const sections = findSections(canvas, edges);
    rows = absorbFrames(snapCutsToEdges(rows, edges, stats.uniform), edges, stats.uniform, sections); // edge rules (sections.js)
    rows = absorbStrips(rows, edges, sections, stats.uniform);
    rows = mergeSlivers(rows, sections);
    rows = applyGridRules(rows, canvas, stats);
    rows = extendGrids(rows, canvas, stats);
    rows = splitTopLogo(rows, boxes, canvas, stats);
    rows = splitMixedRows(rows, canvas, stats);
    rows = applyLogoRule(rows, H, canvas);
    rows = applyHeroRule(rows, canvas, stats);
    rows = applyFooterRule(rows, H);
    return {
      cuts: rows.slice(1).map(r => r.y0),
      // Rule: columns are always equal widths. (The model's boxes are a few
      // pixels off, which made dividers land off-centre.) applyGridRules caps
      // columns at MAX_COLUMNS, which the backend enforces.
      meta: rows.map(r => ({ cls: r.cls, xCuts: evenColumnCuts(r.columns, W) })),
      filled: rows.filter(r => r.filled).length,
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
    xCuts: Array.isArray(s.x_cuts) ? s.x_cuts.map(Number).filter(x => x > 0 && x < W) : [],
    ...(s.excluded === true ? { excluded: true } : {}),
    ...(s.format === 'png' || s.format === 'jpg' ? { format: s.format } : {})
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
      x_cuts: [...(m.xCuts || [])].map(Math.round).sort((a, b) => a - b),
      // Left out of the download. Sent only when true, so older saves read the same.
      ...(m.excluded ? { excluded: true } : {}),
      // A per-slice file format override; sent only when someone set one.
      ...(m.format === 'png' || m.format === 'jpg' ? { format: m.format } : {})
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
