// Section edges — where an email's background changes, found from its margins.
//
// Emails are built from full-width sections (a white text block, a black promo
// band, a full-bleed photo, a plaid frame around a photo). The left and right
// margins show a section's background even when the middle is busy, so:
//
//   1. each pixel row's margins are either FLAT (one colour) or TEXTURED (photo,
//      pattern),
//   2. rows are grouped into runs; short flat stretches inside a photo (a dark
//      sky) and small images touching the margin (a product in a grid) are
//      smoothed away,
//   3. a SECTION EDGE is the first row of every remaining run.
//
// Pure functions: the only input is a canvas (getContext('2d').getImageData).

const STRIP = 0.02;          // margin strip = 2% of the width on each side...
const STRIP_INSET = 0.005;   // ...starting 0.5% in: hairline borders and export artifacts sit in the outermost px
const FLAT_TOL = 20;         // max colour spread in a strip row for it to be flat
const COLOR_JUMP = 30;       // mean colour change that starts a new flat run
const MIN_RUN = 4;           // runs shorter than this are anti-aliasing, not sections
const FLAT_IN_IMAGE = 80;    // flat stretches shorter than this between textured runs are part of the photo
const MINOR_TEXTURE = 150;   // textured runs shorter than this between flat runs are small images, not sections
const EDGE_GUARD = 8;        // ignore edges this close to the top or bottom
const WIDE_SAMPLES = 200;    // columns sampled to check an edge runs across the design
const WIDE_ROWS = 4;         // rows averaged on each side of an edge
const WIDE_DIFF = 45;        // colour change that counts a column as changed
const WIDE_SHARE = 0.6;      // share of columns that must change for a section edge
const REFINE = 8;            // an edge is settled on the sharpest row within this many rows

function marginRows(canvas) {
  const W = canvas.width, H = canvas.height;
  const s = Math.max(4, Math.floor(STRIP * W));
  const inset = Math.floor(STRIP_INSET * W);
  const ctx = canvas.getContext('2d');
  const left = ctx.getImageData(inset, 0, s, H).data;
  const right = ctx.getImageData(W - inset - s, 0, s, H).data;
  const flat = new Uint8Array(H);
  const color = new Array(H);
  for (let y = 0; y < H; y++) {
    const c = [];
    let isFlat = true;
    for (const data of [left, right]) {
      const mn = [255, 255, 255], mx = [0, 0, 0], sum = [0, 0, 0];
      for (let x = 0; x < s; x++) {
        const i = (y * s + x) * 4;
        for (let k = 0; k < 3; k++) {
          const v = data[i + k];
          if (v < mn[k]) mn[k] = v;
          if (v > mx[k]) mx[k] = v;
          sum[k] += v;
        }
      }
      if (mx.some((v, k) => v - mn[k] >= FLAT_TOL)) isFlat = false;
      c.push(sum[0] / s, sum[1] / s, sum[2] / s);
    }
    flat[y] = isFlat ? 1 : 0;
    color[y] = c;
  }
  return { flat, color, H };
}

const colorDist = (a, b) => a.reduce((t, v, k) => t + Math.abs(v - b[k]), 0) / 2;

/** Background runs: [{ y0, y1, flat }], top to bottom, covering the image. */
export function backgroundRuns(canvas) {
  const { flat, color, H } = marginRows(canvas);

  // Median colour of a run's flat rows (the run's background colour).
  const runColor = r => {
    const ys = [];
    for (let y = r.y0; y < r.y1; y++) if (flat[y]) ys.push(y);
    if (!ys.length) for (let y = r.y0; y < r.y1; y++) ys.push(y);
    return [0, 1, 2, 3, 4, 5].map(k => {
      const v = ys.map(y => color[y][k]).sort((a, b) => a - b);
      return v[v.length >> 1];
    });
  };

  // 1. raw runs: flat/textured changes and colour jumps in flat rows
  let runs = [];
  let start = 0;
  for (let y = 1; y <= H; y++) {
    const brk = y === H || flat[y] !== flat[y - 1]
      || (flat[y] && colorDist(color[y], color[Math.max(0, y - 2)]) > COLOR_JUMP);
    if (brk) { runs.push({ y0: start, y1: y, flat: !!flat[start] }); start = y; }
  }

  // 2. anti-aliasing rows join the run before them
  runs = runs.reduce((out, r) => {
    if (out.length && r.y1 - r.y0 < MIN_RUN) out[out.length - 1].y1 = r.y1;
    else out.push(r);
    return out;
  }, []);

  // 3. neighbours of the same kind (and colour) are one run
  const mergeSame = rs => rs.reduce((out, r) => {
    const p = out[out.length - 1];
    if (p && ((!p.flat && !r.flat) || (p.flat && r.flat && colorDist(runColor(p), runColor(r)) <= COLOR_JUMP))) {
      p.y1 = r.y1;
    } else {
      out.push({ ...r });
    }
    return out;
  }, []);
  runs = mergeSame(runs);

  // 4. smooth: flat bits inside photos, small images on flat backgrounds
  for (let guard = 0; guard < 200; guard++) {
    let changed = false;
    for (let i = 0; i < runs.length && !changed; i++) {
      const r = runs[i], prev = runs[i - 1], next = runs[i + 1];
      const h = r.y1 - r.y0;
      if (r.flat && prev && next && !prev.flat && !next.flat && h < FLAT_IN_IMAGE) {
        prev.y1 = r.y1; runs.splice(i, 1); changed = true;
      } else if (!r.flat && h < MINOR_TEXTURE && (!prev || prev.flat) && (!next || next.flat) && (prev || next)) {
        if (prev) prev.y1 = r.y1; else next.y0 = r.y0;
        runs.splice(i, 1); changed = true;
      }
    }
    if (!changed) break;
    runs = mergeSame(runs);
  }
  return runs;
}

// True when the change at row y runs across most of the width. A section edge
// does; a change only at the margins (mountains reaching the sides of a photo)
// doesn't, and cutting there would slice through the picture.
function changedColumns(canvas, y) {
  const W = canvas.width;
  const top = Math.max(0, y - WIDE_ROWS);
  const h = Math.min(canvas.height, y + WIDE_ROWS) - top;
  const { data } = canvas.getContext('2d').getImageData(0, top, W, h);
  const above = y - top;
  let changed = 0;
  for (let n = 0; n < WIDE_SAMPLES; n++) {
    const x = Math.floor(((n + 0.5) / WIDE_SAMPLES) * W);
    const a = [0, 0, 0], b = [0, 0, 0];
    for (let r = 0; r < h; r++) {
      const i = (r * W + x) * 4, t = r < above ? a : b;
      t[0] += data[i]; t[1] += data[i + 1]; t[2] += data[i + 2];
    }
    const na = Math.max(1, above), nb = Math.max(1, h - above);
    const d = Math.abs(a[0] / na - b[0] / nb) + Math.abs(a[1] / na - b[1] / nb) + Math.abs(a[2] / na - b[2] / nb);
    if (d > WIDE_DIFF) changed++;
  }
  return changed;
}

// Total colour jump between pixel row t-1 and row t, over sampled columns.
function rowJump(canvas, t) {
  const W = canvas.width;
  const { data } = canvas.getContext('2d').getImageData(0, t - 1, W, 2);
  let sum = 0;
  for (let n = 0; n < WIDE_SAMPLES; n++) {
    const i = Math.floor(((n + 0.5) / WIDE_SAMPLES) * W) * 4, j = i + W * 4;
    sum += Math.abs(data[i] - data[j]) + Math.abs(data[i + 1] - data[j + 1]) + Math.abs(data[i + 2] - data[j + 2]);
  }
  return sum;
}

// The exact edge row near y: the row (±REFINE) with the biggest jump from the
// row above it, kept only if the change there runs across most of the width.
// Run boundaries can land a few rows off the real edge (anti-aliasing, a grey
// transition row, a hairline at the margin).
function settleEdge(canvas, y) {
  let best = null, bestJump = -1;
  for (let t = Math.max(1, y - REFINE); t <= Math.min(canvas.height - 1, y + REFINE); t++) {
    const jump = rowJump(canvas, t);
    if (jump > bestJump) { best = t; bestJump = jump; }
  }
  return best !== null && changedColumns(canvas, best) >= WIDE_SHARE * WIDE_SAMPLES ? best : null;
}

/**
 * Sections between consecutive section edges: [{ y0, y1, textured }], where
 * textured means the margins are mostly photo or pattern rather than a colour.
 */
export function findSections(canvas, edges = findSectionEdges(canvas)) {
  const { flat, H } = marginRows(canvas);
  const bounds = [0, ...edges, H];
  const out = [];
  for (let i = 0; i + 1 < bounds.length; i++) {
    let rough = 0;
    for (let y = bounds[i]; y < bounds[i + 1]; y++) if (!flat[y]) rough++;
    out.push({ y0: bounds[i], y1: bounds[i + 1], textured: rough >= 0.5 * (bounds[i + 1] - bounds[i]) });
  }
  return out;
}

/** Rows where the email's background changes across its width (section edges), sorted. */
export function findSectionEdges(canvas) {
  const H = canvas.height;
  const edges = backgroundRuns(canvas)
    .slice(1)
    .map(r => settleEdge(canvas, r.y0))
    .filter(y => y !== null && y >= EDGE_GUARD && y <= H - EDGE_GUARD);
  return [...new Set(edges)].sort((a, b) => a - b);
}

// ---- rules on top of the model's rows (layoutRows output) ------------------

const SNAP_SHARE = 0.35;     // search a third of the smaller neighbour...
const SNAP_MIN = 8;          // ...but at least this many px
const SNAP_MAX = 80;         // ...and at most this many
const SNAP_BLANK_MAX = 150;  // through pure whitespace a cut may travel this far (it can't cut anything)
const ON_EDGE = 3;           // a cut within this many px of an edge is "on" it
const MIN_ROW = 8;

const onEdge = (edges, y) => edges.some(e => Math.abs(e - y) <= ON_EDGE);

function isBlank(uniform, y0, y1) {
  if (!uniform) return false;
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(uniform.length, y1); y++) if (!uniform[y]) return false;
  return true;
}

/**
 * Rule A: snap cuts to section edges. Each cut between two rows moves to the
 * nearest section edge within reach (or further, up to SNAP_BLANK_MAX, when
 * only blank rows lie between), as long as no row gets thinner than MIN_ROW. Detected boxes don't block it: they are often a few px loose (a Hero
 * box running past the bottom of its photo), and a section edge is a background
 * change across the whole width, so cutting on it never slices content.
 */
export function snapCutsToEdges(rows, edges, uniform = null) {
  const out = rows.map(r => ({ ...r }));
  for (let i = 1; i < out.length; i++) {
    const above = out[i - 1], below = out[i];
    const cut = below.y0;
    const reach = Math.max(SNAP_MIN, Math.min(SNAP_MAX, SNAP_SHARE * Math.min(cut - above.y0, below.y1 - cut)));
    let best = null;
    for (const e of edges) {
      const d = Math.abs(e - cut);
      if (d === 0) continue;
      if (d > reach && !(d <= SNAP_BLANK_MAX && isBlank(uniform, Math.min(e, cut), Math.max(e, cut)))) continue;
      if (e <= above.y0 + MIN_ROW || e >= below.y1 - MIN_ROW) continue;
      if (best === null || d < Math.abs(best - cut)) best = e;
    }
    if (best !== null) { above.y1 = best; below.y0 = best; }
  }
  return out;
}

const MIN_SECTION = 30;      // a standalone undetected section thinner than this joins the row above

/**
 * Rule B: absorb frames. A row the model didn't detect ("filled") is split at
 * any section edges inside it, then each piece goes where its background goes:
 *  - a piece with no edge at its top continues the section above (e.g. the
 *    bottom padding of a black band) and is merged into the row above;
 *  - a piece with no edge at its bottom continues the section below (e.g. the
 *    plaid frame above a photo) and is merged into the row below;
 *  - a piece with edges on both sides is a section of its own and stays (a
 *    sliver under MIN_SECTION joins the row above instead);
 *  - a piece with no edges that is blank (only background) is spacing: it is
 *    split down the middle between the rows above and below, so the cut stays
 *    in the middle of the whitespace but no empty slice is left;
 *  - a piece with no edges inside a photo/pattern section that a neighbour
 *    also covers is more of that picture (the bottom of a hero photo below the
 *    model's box) and joins that neighbour, the one above first;
 *  - a piece with no edges but some content on a plain background (missed
 *    text) stays as its own row.
 * uniform: computeRowStats().uniform (1 = the whole pixel row is one colour).
 * sections: findSections() (optional; enables the photo-continuation case).
 */
export function absorbFrames(rows, edges, uniform = null, sections = null) {
  const sectionAt = y => (sections ? sections.findIndex(s => y >= s.y0 && y < s.y1) : -1);
  const texturedAt = y => { const k = sectionAt(y); return k >= 0 && sections[k].textured; };
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r.filled) { out.push({ ...r }); continue; }
    const hasPrev = out.length > 0, hasNext = i < rows.length - 1;
    const inner = edges.filter(e => e > r.y0 + MIN_ROW && e < r.y1 - MIN_ROW);
    const bounds = [r.y0, ...inner, r.y1];
    const toNext = [];
    for (let k = 0; k + 1 < bounds.length; k++) {
      const y0 = bounds[k], y1 = bounds[k + 1];
      const top = k > 0 || !hasPrev || onEdge(edges, y0);
      const bottom = k + 2 < bounds.length || !hasNext || onEdge(edges, y1);
      if (!top && bottom) out[out.length - 1].y1 = y1;
      else if (top && !bottom) toNext.push(y0);
      else if (top && bottom && y1 - y0 < MIN_SECTION && hasPrev) out[out.length - 1].y1 = y1;
      else if (!top && !bottom && isBlank(uniform, y0, y1)) {
        const mid = Math.round((y0 + y1) / 2);
        out[out.length - 1].y1 = mid;
        toNext.push(mid);
      } else if (!top && !bottom && texturedAt((y0 + y1) / 2) && hasPrev && sectionAt(y0 - 1) === sectionAt((y0 + y1) / 2)) {
        out[out.length - 1].y1 = y1;                                   // more of the picture above
      } else if (!top && !bottom && texturedAt((y0 + y1) / 2) && hasNext && sectionAt(y1) === sectionAt((y0 + y1) / 2)) {
        toNext.push(y0);                                               // more of the picture below
      } else out.push({ ...r, y0, y1 });
    }
    if (toNext.length) {
      // The next row starts where the first piece that continues it starts.
      rows[i + 1] = { ...rows[i + 1], y0: Math.min(...toNext) };
    }
  }
  return out;
}

const STRIP_SHARE = 0.3;     // a strip is at most 30% of the height of the slice it joins

/**
 * Rule C: absorb strips the model did box. A short row that sits on a section
 * edge on one side only, and whose other side continues the same section into
 * a much taller neighbour, is part of that neighbour (e.g. the plaid frame above
 * a photo that the model boxed as Body). Only when the strip has nothing of its
 * own: the section is a photo/pattern, or the strip is blank background.
 * The neighbour keeps its class and columns.
 */
export function absorbStrips(rows, edges, sections, uniform = null) {
  const out = rows.map(r => ({ ...r }));
  const sectionOf = y => sections.find(s => y >= s.y0 && y < s.y1);
  for (let i = 0; i < out.length; i++) {
    const r = out[i], prev = out[i - 1], next = out[i + 1];
    if (!prev || !next) continue;
    const sec = sectionOf(r.y0);
    if (!sec || r.y1 > sec.y1 + ON_EDGE) continue;            // the strip spans one section
    if (!sec.textured && !isBlank(uniform, r.y0, r.y1)) continue;
    const top = onEdge(edges, r.y0), bottom = onEdge(edges, r.y1);
    const h = r.y1 - r.y0;
    if (top && !bottom && next.y1 - next.y0 > h / STRIP_SHARE) {
      next.y0 = r.y0; out.splice(i, 1); i--;
    } else if (!top && bottom && prev.y1 - prev.y0 > h / STRIP_SHARE) {
      prev.y1 = r.y1; out.splice(i, 1); i--;
    }
  }
  return out;
}

const MIN_SLICE = 40;        // a slice thinner than this is a sliver (a divider line, a box edge)
const CTA_CLASS = 2;         // a CTA may be thin (a text link) and keeps its own slice

/**
 * Rule D: no slivers. A slice thinner than MIN_SLICE joins the neighbour that
 * shares its background (the section its middle sits in); when it is a section
 * of its own (a thin divider line between a photo and a colour band) it joins
 * the slice above. The neighbour keeps its class. Rows containing a detected
 * CTA are left alone.
 */
export function mergeSlivers(rows, sections) {
  const out = rows.map(r => ({ ...r }));
  const sectionAt = y => sections.findIndex(s => y >= s.y0 && y < s.y1);
  for (let i = 0; i < out.length && out.length > 1; i++) {
    const r = out[i];
    if (r.y1 - r.y0 >= MIN_SLICE) continue;
    if ((r.members || []).some(m => m.cls === CTA_CLASS)) continue;
    const prev = out[i - 1], next = out[i + 1];
    const own = sectionAt((r.y0 + r.y1) / 2);
    const prevShares = prev && sectionAt(r.y0 - 1) === own;
    const nextShares = next && sectionAt(r.y1) === own;
    if (next && (!prev || (nextShares && !prevShares))) {
      next.y0 = r.y0;
    } else {
      prev.y1 = r.y1;
    }
    out.splice(i, 1);
    i--;
  }
  return out;
}
