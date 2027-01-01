// Update design: carry a project's slices over to an edited version of its design.
//
// A copy edit usually changes a few lines of the design, and often its height
// (a headline that wraps pushes everything below it down). Each cut is found
// again in the new design by matching the rows around it, so cuts above an edit
// stay put and cuts below it move with the content. The comparison is done on
// small grey copies, so it is quick even for very long emails.
//
// General rules (no per-design tuning):
//  - A different export scale (1x vs 2x) is handled by comparing at the old
//    design's scale and scaling the cuts and column dividers at the end.
//  - A cut whose surroundings can't be found again is placed by the shift of
//    the cut above it and its slices are marked to check.
//  - A slice is "changed" when its height or its pixels differ; unchanged
//    slices are the same image as before (sends reuse them).

const COMPARE_W = 60;      // px wide for the comparison copies
const WINDOW = 160;        // rows (old scale) above, and below, a cut used to find it again
const MIN_CONTENT = 40;    // rows with content a window should hold
const MAX_WINDOW = 800;    // rows a window may reach to find them
const CONTENT_RANGE = 24;  // grey range across a row that makes it content, not plain
const NEAR = 24;
const TIE = 0.05;          // scores this close count as equal           // rows hugging a cut that decide between two candidate shifts
const SLACK = 80;          // extra rows searched beyond the height difference
const MATCH = 6;           // mean grey difference (0-255) for a window to count as found
const ROW_CHANGED = 12;    // a row differs when its mean grey difference is above this
const MIN_CHANGED_ROWS = 2;
const SMOOTH = 5;          // rows averaged before calling a row changed
const STEP = 2;            // compare every 2nd row

// Grey rows, COMPARE_W values each, one row per pixel of the old design.
// Pixels are averaged across here rather than by drawing smaller: a browser's
// downscaling isn't the same for two images of different heights, which made
// unchanged rows look different.
function greyRows(canvas, width, height) {
  let source = canvas;
  if (canvas.width !== width || canvas.height !== height) { // another export scale
    source = document.createElement('canvas');
    source.width = width;
    source.height = Math.max(1, height);
    const sctx = source.getContext('2d');
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(canvas, 0, 0, width, source.height);
  }
  const { data } = source.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, width, source.height);
  const rows = new Float32Array(COMPARE_W * source.height);
  const bin = width / COMPARE_W;
  for (let y = 0; y < source.height; y++) {
    const base = y * width * 4, out = y * COMPARE_W;
    for (let x = 0; x < width; x++) {
      const i = base + x * 4;
      rows[out + Math.min(COMPARE_W - 1, Math.floor(x / bin))] += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    for (let k = 0; k < COMPARE_W; k++) {
      const from = Math.floor(k * bin), to = Math.floor((k + 1) * bin);
      rows[out + k] /= Math.max(1, to - from);
    }
  }
  return { rows, height: source.height };
}

function rowDiff(a, i, b, j) {
  let sum = 0;
  const ai = i * COMPARE_W, bj = j * COMPARE_W;
  for (let x = 0; x < COMPARE_W; x++) sum += Math.abs(a.rows[ai + x] - b.rows[bj + x]);
  return sum / COMPARE_W;
}

// Mean difference between old rows [y0, y1) and the same rows shifted by d.
function windowScore(a, b, y0, y1, d) {
  let sum = 0, n = 0;
  for (let y = y0; y < y1; y += STEP) {
    const j = y + d;
    if (j < 0 || j >= b.height) return Infinity;
    sum += rowDiff(a, y, b, j);
    n++;
  }
  return n ? sum / n : Infinity;
}

/**
 * Move slices from the old design to the new one.
 * Returns { cuts, meta, changed: [slice index], check: [slice index], shiftAt(y) }
 * in the new design's pixels. shiftAt maps any old y (e.g. a detection box) too.
 */
export function carrySlices(oldCanvas, newCanvas, cuts, meta) {
  const scale = newCanvas.width / oldCanvas.width;
  const oldH = oldCanvas.height;
  const newH = Math.round(newCanvas.height / scale); // new design at the old scale
  const a = greyRows(oldCanvas, oldCanvas.width, oldH);
  const b = greyRows(newCanvas, oldCanvas.width, newH);
  const dH = newH - oldH;
  const lo = Math.min(0, dH) - SLACK, hi = Math.max(0, dH) + SLACK;

  // Best shift for old rows [y0, y1): the lowest score, near-ties going to
  // the shift closest to `near` (plain background matches many shifts).
  const bestShift = (y0, y1, near) => {
    let best = Infinity;
    const scores = [];
    for (let d = lo; d <= hi; d++) {
      const s = windowScore(a, b, y0, y1, d);
      scores.push([d, s]);
      if (s < best) best = s;
    }
    let pick = near, gap = Infinity;
    for (const [d, s] of scores) {
      if (s <= best + TIE && Math.abs(d - near) < gap) { gap = Math.abs(d - near); pick = d; }
    }
    return { d: pick, ok: best < MATCH };
  };

  // Each cut moves with the content right next to it. The content above and
  // below it are found separately (an edit near the cut moves one and not the
  // other); when they disagree, the rows hugging the cut decide, so an added
  // line just above a cut stays in the slice above it.
  const shifts = []; // per cut, in old-scale rows
  const found = [];
  let prev = 0;
  // A window reaches far enough to hold some content: plain background
  // matches any shift, so it can't place a cut on its own.
  const contentRow = y => {
    let min = 255, max = 0;
    for (let x = 0; x < COMPARE_W; x++) {
      const v = a.rows[y * COMPARE_W + x];
      if (v < min) min = v;
      if (v > max) max = v;
    }
    return max - min > CONTENT_RANGE;
  };
  const reach = (c, dir) => {
    let y = c, content = 0;
    while (content < MIN_CONTENT && Math.abs(y - c) < MAX_WINDOW && y > 0 && y < oldH) {
      y += dir;
      if (contentRow(dir < 0 ? y : y - 1)) content++;
    }
    return Math.max(y, c + dir * WINDOW);
  };
  for (const c of cuts) {
    const top = Math.max(0, Math.min(c - WINDOW, reach(c, -1)));
    const bottom = Math.min(oldH, Math.max(c + WINDOW, reach(c, 1)));
    const above = bestShift(top, c, prev);
    const below = bestShift(c, bottom, prev);
    const options = [above, below].filter(o => o.ok);
    let d = prev, ok = options.length > 0;
    if (options.length === 1) d = options[0].d;
    else if (options.length === 2) {
      if (above.d === below.d) d = above.d;
      else {
        const y0 = Math.max(0, c - NEAR), y1 = Math.min(oldH, c + NEAR);
        const sa = windowScore(a, b, y0, y1, above.d), sb = windowScore(a, b, y0, y1, below.d);
        d = sb < sa - TIE ? below.d : above.d; // a tie keeps the cut with the content above
      }
    }
    shifts.push(d);
    found.push(ok);
    prev = d;
  }

  // New cuts, kept in order and inside the design.
  const newCuts = [];
  const check = new Set();
  cuts.forEach((c, i) => {
    let y = Math.round((c + shifts[i]) * scale);
    const last = newCuts.length ? newCuts[newCuts.length - 1] : 0;
    if (!found[i] || y <= last + 1 || y >= newCanvas.height - 1) {
      check.add(i); check.add(i + 1);
      y = Math.min(newCanvas.height - 2, Math.max(last + 2, y));
    }
    newCuts.push(y);
  });

  const newMeta = meta.map(m => ({
    ...m,
    xCuts: (m.xCuts || []).map(x => Math.round(x * scale)).filter(x => x > 0 && x < newCanvas.width)
  }));

  // Changed slices: different height, or rows that differ.
  const oldB = [0, ...cuts, oldH];
  const newB = [0, ...newCuts.map(y => y / scale), newH];
  const changed = [];
  for (let i = 0; i < oldB.length - 1; i++) {
    const h0 = oldB[i + 1] - oldB[i], h1 = newB[i + 1] - newB[i];
    if (Math.abs(h1 - h0) > 1.5) { changed.push(i); continue; }
    // Row differences, averaged over SMOOTH rows: a re-export at another
    // scale or JPG quality gives single-row spikes at sharp edges; an edit
    // changes runs of rows.
    const d = Math.round(newB[i] - oldB[i]);
    const diffs = [];
    for (let y = Math.ceil(oldB[i]); y < Math.floor(oldB[i + 1]); y++) {
      const j = y + d;
      diffs.push(j < 0 || j >= b.height ? 255 : rowDiff(a, y, b, j));
    }
    let differing = 0, run = 0;
    for (let k = 0; k < diffs.length; k++) {
      run += diffs[k] - (k >= SMOOTH ? diffs[k - SMOOTH] : 0);
      if (run / Math.min(k + 1, SMOOTH) > ROW_CHANGED && ++differing >= MIN_CHANGED_ROWS) break;
    }
    if (differing >= MIN_CHANGED_ROWS) changed.push(i);
  }

  // Any old y moves with the nearest cut (content between two cuts moves with
  // whichever one it is closer to; good enough for detection boxes).
  const shiftAt = y => {
    let d = 0, gap = Infinity;
    cuts.forEach((c, i) => { if (Math.abs(c - y) < gap) { gap = Math.abs(c - y); d = shifts[i]; } });
    return Math.max(0, Math.min(newCanvas.height, Math.round((y + d) * scale)));
  };

  return { cuts: newCuts, meta: newMeta, changed, check: [...check].filter(i => i < meta.length).sort((x, y) => x - y), shiftAt };
}

/** Detection boxes moved to the new design (for "Reset to suggested slices"). */
export function carryDetections(detections, shiftAt, scale) {
  return (detections || []).map(d => {
    const b = d.bounding_box || {};
    return {
      ...d,
      bounding_box: {
        ...b,
        x1: Math.round(Number(b.x1) * scale),
        x2: Math.round(Number(b.x2) * scale),
        y1: shiftAt(Number(b.y1)),
        y2: shiftAt(Number(b.y2))
      }
    };
  });
}
