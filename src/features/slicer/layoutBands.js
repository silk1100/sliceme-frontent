// ============================================================================
// layoutBands — turns raw detector boxes into an edge-to-edge layout.
// Used by BOTH studios. Plain functions, no React and no browser state, so
// scripts/check-bands.mjs can test it with Node.
//
//   raw boxes
//     -> dedupe          two boxes on the same thing: keep the confident one
//     -> groupRows       side-by-side boxes become one row with columns
//     -> resolveNesting  a box inside another box: trim, absorb or replace
//     -> fillGaps        a large uncovered area becomes its own row ("filled")
//     -> placeCuts       ONE cut between neighbours, near their box edges,
//                        moved to a clean pixel row when there is one nearby
//
// Every cut is shared by the row above and the row below it, so the result
// cannot contain gaps or overlaps.
//
// Coordinates are original-image pixels.
// Box: { x0, y0, x1, y1, cls, conf }
// ============================================================================

const MIN_ROW = 8;        // px: thinner rows are dropped
const COLOR_JUMP = 30;    // same background-change threshold as Slice Studio
const BODY = 1;           // class given to filled rows until a human picks one

const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const height = (r) => r.y1 - r.y0;

// Uncovered areas taller than this get their own row. The training labels have
// no gaps, so a gap this tall usually means the model missed something.
const gapLimit = (H) => Math.max(30, 0.008 * H);

// ---- pixels ----------------------------------------------------------------

// For each pixel row: is it one flat colour across the image, and which colour?
export function computeRowStats(canvas, tol = 12) {
  const w = canvas.width, h = canvas.height;
  const data = canvas.getContext("2d").getImageData(0, 0, w, h).data;
  const step = Math.max(1, Math.floor(w / 220)) * 4;   // ~220 samples per row
  const uniform = new Uint8Array(h);
  const mean = new Array(h);
  for (let y = 0; y < h; y++) {
    const off = y * w * 4;
    const mn = [255, 255, 255], mx = [0, 0, 0], sum = [0, 0, 0];
    let n = 0;
    for (let i = off; i < off + w * 4; i += step) {
      for (let c = 0; c < 3; c++) {
        const v = data[i + c];
        if (v < mn[c]) mn[c] = v;
        if (v > mx[c]) mx[c] = v;
        sum[c] += v;
      }
      n++;
    }
    mean[y] = sum.map((s) => s / n);
    uniform[y] = mx.every((m, c) => m - mn[c] < tol) ? 1 : 0;
  }
  return { uniform, mean };
}

// Places where a cut damages nothing:
//   runs  - stretches of flat rows [a, b] (blank space)
//   jumps - the exact row where one flat background colour changes to another
export function findSeparators({ uniform, mean }) {
  const runs = [], jumps = [];
  let start = -1;
  for (let y = 0; y <= uniform.length; y++) {
    const flat = y < uniform.length && uniform[y];
    if (!flat) {
      if (start >= 0) runs.push([start, y - 1]);
      start = -1;
    } else if (start < 0) {
      start = y;
    } else {
      const d = mean[y].reduce((s, v, c) => s + Math.abs(v - mean[y - 1][c]), 0);
      if (d > COLOR_JUMP) {
        runs.push([start, y - 1]);
        jumps.push(y);
        start = y;
      }
    }
  }
  return { runs: runs.filter(([a, b]) => b - a >= 2), jumps };
}

// ---- boxes -> rows ---------------------------------------------------------

// The model sometimes reports one region twice with different classes.
function dedupe(boxes) {
  const keep = [];
  for (const b of [...boxes].sort((p, q) => q.conf - p.conf)) {
    const twin = keep.some((k) => {
      const inter = overlap(b.x0, b.x1, k.x0, k.x1) * overlap(b.y0, b.y1, k.y0, k.y1);
      const union = (b.x1 - b.x0) * height(b) + (k.x1 - k.x0) * height(k) - inter;
      return inter / Math.max(1, union) > 0.55;
    });
    if (!twin) keep.push(b);
  }
  return keep;
}

// Side by side = the x-ranges barely overlap. A small overlap is allowed
// because detector boxes are a few pixels off.
const sideBySide = (a, b) =>
  overlap(a.x0, a.x1, b.x0, b.x1) <= 0.2 * Math.min(a.x1 - a.x0, b.x1 - b.x0);

function makeRow(members) {
  // Average the edges of the tall members; short ones (a small nav link next
  // to a tall logo) would pull the row's edges inwards.
  const tallest = Math.max(...members.map(height));
  const tall = members.filter((m) => height(m) >= 0.7 * tallest);
  const weight = tall.reduce((s, m) => s + m.conf, 0) || 1;
  const avg = (key) => tall.reduce((s, m) => s + m[key] * m.conf, 0) / weight;
  return {
    members,
    y0: avg("y0"),
    y1: avg("y1"),
    conf: members.reduce((s, m) => s + m.conf, 0) / members.length,
  };
}

function groupRows(boxes) {
  const rows = [];
  for (const b of [...boxes].sort((p, q) => p.y0 - q.y0)) {
    let best = -1, bestShare = 0.5;       // must share over half the shorter height
    rows.forEach((r, i) => {
      const share = overlap(r.y0, r.y1, b.y0, b.y1) / Math.max(1, Math.min(height(r), height(b)));
      if (share > bestShare && r.members.every((m) => sideBySide(m, b))) { best = i; bestShare = share; }
    });
    if (best >= 0) rows[best] = makeRow([...rows[best].members, b]);
    else rows.push(makeRow([b]));
  }
  return rows;
}

// Fix one row-inside-a-row problem at a time until none is left.
function resolveNesting(input) {
  let rows = input.map((r) => ({ ...r }));
  for (let guard = 0; guard < 500; guard++) {
    let changed = false;
    for (const big of rows) {
      const kids = rows.filter((r) =>
        r !== big
        && (height(r) < height(big) || (height(r) === height(big) && r.conf < big.conf))
        && overlap(r.y0, r.y1, big.y0, big.y1) >= 0.8 * height(r));
      if (!kids.length) continue;
      changed = true;

      const covered = kids.reduce((s, k) => s + overlap(k.y0, k.y1, big.y0, big.y1), 0) / height(big);
      if (covered >= 0.6) {
        // Two versions of the same area (one big box vs several small ones):
        // keep whichever the model trusts more.
        const kidConf = kids.reduce((s, k) => s + k.conf, 0) / kids.length;
        rows = big.conf > kidConf ? rows.filter((r) => !kids.includes(r)) : rows.filter((r) => r !== big);
        break;
      }

      const kid = kids[0];
      const above = kid.y0 - big.y0, below = big.y1 - kid.y1;
      if (Math.min(above, below) <= Math.max(12, 0.5 * height(kid))) {
        // At the big row's edge (a button closing a section): give it its own row.
        if (below <= above) { kid.y1 = Math.max(kid.y1, big.y1); big.y1 = kid.y0; }
        else { kid.y0 = Math.min(kid.y0, big.y0); big.y0 = kid.y1; }
      } else {
        // In the middle of the section: it belongs to the section.
        rows = rows.filter((r) => r !== kid);
      }
      break;
    }
    if (!changed) break;
  }
  return rows.sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1);
}

// ---- rows -> gapless rows --------------------------------------------------

function fillGaps(rows, H) {
  const out = [];
  let bottom = 0;
  const fill = (y0, y1) => {
    if (y1 - y0 > gapLimit(H)) out.push({ members: [], filled: true, y0, y1, conf: 0 });
  };
  for (const r of rows) {
    fill(bottom, r.y0);
    out.push(r);
    bottom = Math.max(bottom, r.y1);
  }
  fill(bottom, H);
  return out;
}

// Best y for the cut between two rows. [lo, hi] is the zone between the two box
// edges; any y in [low, high] is allowed.
function bestCut(lo, hi, low, high, radius, separators) {
  const mid = (lo + hi) / 2;
  const cost = (y) => Math.max(0, lo - y, y - hi) + 0.25 * Math.abs(y - mid);
  let best = clamp(mid, low, high), bestCost = Infinity;
  const offer = (y, c) => { if (c < bestCost) { best = y; bestCost = c; } };

  for (const y of separators ? separators.jumps : []) {
    if (y >= low && y <= high) offer(y, cost(y) - 0.3 * radius);   // a colour change is the best cut
  }
  for (const [a, b] of separators ? separators.runs : []) {
    const s = Math.max(a, low), e = Math.min(b, high);
    if (e < s) continue;
    const nearest = clamp(mid, s, e);
    const centre = (a + b) / 2;                                    // middle of the blank space
    // Short runs cost more: they are often just the space between two text lines.
    const shortness = 0.25 * radius * (1 - Math.min(1, (b - a + 1) / 20));
    offer(centre >= low && centre <= high ? centre : nearest, cost(nearest) + shortness);
  }
  return Math.round(best);
}

function placeCuts(input, H, separators) {
  let rows = input;
  while (rows.length) {
    const edges = [0];
    for (let i = 0; i + 1 < rows.length; i++) {
      const a = rows[i], b = rows[i + 1];
      const lo = Math.min(a.y1, b.y0), hi = Math.max(a.y1, b.y0);
      // Never search further than a third of the smaller neighbour, or 40px.
      const radius = clamp(0.35 * Math.min(height(a), height(b)), 6, 40);
      const low = Math.min(H, Math.max(edges[i] + 1, lo - radius));
      const high = Math.max(low, Math.min(H - 1, hi + radius));
      edges.push(bestCut(lo, hi, low, high, radius, separators));
    }
    edges.push(H);

    // Drop the thinnest sliver, if any, and place the cuts again without it.
    let thin = -1, thinH = Infinity;
    rows.forEach((r, i) => {
      const h = edges[i + 1] - edges[i];
      if (h < (r.filled ? 2 * MIN_ROW : MIN_ROW) && h < thinH) { thin = i; thinH = h; }
    });
    if (thin < 0 || rows.length === 1) {
      return rows.map((r, i) => ({ ...r, y0: edges[i], y1: edges[i + 1] }));
    }
    rows = rows.filter((_, i) => i !== thin);
  }
  return [];
}

// Column cuts: halfway between the right edge of one box and the left edge of
// the next, so unequal columns keep their widths.
function columnCuts(sorted) {
  const cuts = [];
  for (let i = 0; i + 1 < sorted.length; i++) cuts.push(Math.round((sorted[i].x1 + sorted[i + 1].x0) / 2));
  return cuts;
}

// ---- public API ------------------------------------------------------------

// separators is optional; without it, cuts go midway between the box edges.
export function layoutRows(boxes, H, separators = null) {
  const usable = boxes.filter((b) => b.x1 > b.x0 && b.y1 > b.y0);
  if (!usable.length) return [];
  const rows = fillGaps(resolveNesting(groupRows(dedupe(usable))), H);
  return placeCuts(rows, H, separators).map((r) => {
    const members = [...r.members].sort((a, b) => a.x0 + a.x1 - b.x0 - b.x1);
    return { y0: r.y0, y1: r.y1, filled: !!r.filled, members, xCuts: columnCuts(members) };
  });
}

// ---- Box Studio: an editable layout ----------------------------------------
// The layout is a list of rows, top to bottom:
//   { y0, y1, xCuts: [x, ...], cells: [{ cls, conf, filled }, ...] }
// A row with n cells has n-1 xCuts. Row i+1 always starts where row i ends.
// The edit functions below return a NEW list and never change their input,
// which is how React notices that something changed.

export function toRows(boxes, H, separators) {
  return layoutRows(boxes, H, separators).map((r) => ({
    y0: r.y0, y1: r.y1, xCuts: r.xCuts,
    cells: r.filled
      ? [{ cls: BODY, conf: 0, filled: true }]
      : r.members.map((m) => ({ cls: m.cls, conf: m.conf, filled: false })),
  }));
}

// Flat list of boxes for drawing and export; `row`/`col` say where each came from.
export function rowsToBoxes(rows, W) {
  return rows.flatMap((r, row) => {
    const xs = [0, ...r.xCuts, W];
    return r.cells.map((c, col) => ({ ...c, x0: xs[col], x1: xs[col + 1], y0: r.y0, y1: r.y1, row, col }));
  });
}

export const toBands = (boxes, W, H, separators) => rowsToBoxes(toRows(boxes, H, separators), W);

const replaceRow = (rows, i, change) => rows.map((r, k) => (k === i ? { ...r, ...change } : r));

// Move the cut between row i and row i+1. Both rows change together.
export function moveCut(rows, i, y) {
  const lo = rows[i].y0 + MIN_ROW, hi = rows[i + 1].y1 - MIN_ROW;
  if (hi < lo) return rows;
  const at = Math.round(clamp(y, lo, hi));
  return rows.map((r, k) => (k === i ? { ...r, y1: at } : k === i + 1 ? { ...r, y0: at } : r));
}

// Move divider j (between cell j and cell j+1) of row i.
export function moveDivider(rows, i, j, x, W) {
  const xs = [0, ...rows[i].xCuts, W];
  const lo = xs[j] + MIN_ROW, hi = xs[j + 2] - MIN_ROW;
  if (hi < lo) return rows;
  const at = Math.round(clamp(x, lo, hi));
  return replaceRow(rows, i, { xCuts: rows[i].xCuts.map((v, k) => (k === j ? at : v)) });
}

// Add a horizontal cut at y: one row becomes two, with the same classes.
export function splitRow(rows, y) {
  const at = Math.round(y);
  return rows.flatMap((r) =>
    at >= r.y0 + MIN_ROW && at <= r.y1 - MIN_ROW ? [{ ...r, y1: at }, { ...r, y0: at }] : [r]);
}

// Split one cell into two equal columns.
export function splitCell(rows, i, j, W) {
  const { xCuts, cells } = rows[i];
  const xs = [0, ...xCuts, W];
  if (xs[j + 1] - xs[j] < 2 * MIN_ROW) return rows;
  return replaceRow(rows, i, {
    xCuts: [...xCuts.slice(0, j), Math.round((xs[j] + xs[j + 1]) / 2), ...xCuts.slice(j)],
    cells: [...cells.slice(0, j + 1), cells[j], ...cells.slice(j + 1)],
  });
}

export const setCellClass = (rows, i, j, cls) =>
  replaceRow(rows, i, { cells: rows[i].cells.map((c, k) => (k !== j ? c : { cls, conf: c.filled ? 1 : c.conf, filled: false })) });

// Remove a cell. Its space goes to the cell on its left (or right, if first).
// A row's only cell is merged into the row above (or below, if first).
export function removeCell(rows, i, j) {
  const { xCuts, cells, y0, y1 } = rows[i];
  if (cells.length > 1) {
    const gone = Math.max(0, j - 1);
    return replaceRow(rows, i, { cells: cells.filter((_, k) => k !== j), xCuts: xCuts.filter((_, k) => k !== gone) });
  }
  if (rows.length === 1) return rows;
  const grown = i > 0 ? replaceRow(rows, i - 1, { y1 }) : replaceRow(rows, 1, { y0 });
  return grown.filter((_, k) => k !== i);
}

// Slice Studio: horizontal cuts plus ONE class per slice (its own data format).
export function toSlices(boxes, H, separators) {
  const rows = layoutRows(boxes, H, separators);
  const meta = rows.map((r) => {
    const score = {};
    for (const m of r.members) score[m.cls] = (score[m.cls] || 0) + m.conf * (m.x1 - m.x0);
    const ranked = Object.keys(score).sort((a, b) => score[b] - score[a]);
    return { cls: ranked.length ? +ranked[0] : BODY, xCuts: r.xCuts };
  });
  return { cuts: rows.slice(1).map((r) => r.y0), meta, filled: rows.filter((r) => r.filled).length };
}
