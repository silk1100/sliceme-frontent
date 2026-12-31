// Send to Klaviyo: turn the slices into the images and layout the backend
// needs to build a drag-and-drop template (see POST /brands/{id}/klaviyo/send).
//
// Same images as the ZIP: excluded slices left out, the chosen file formats.
// Each slice is a row; side-by-side columns use the Klaviyo column layout that
// matches their widths. Klaviyo only has set layouts (up to 4 columns: equal,
// 25/75, 33/67…), so a row whose widths match none within LAYOUT_TOLERANCE is
// sent as one full-width image instead, which always looks like the design.
// Klaviyo takes images up to 5 MB; a larger PNG is sent as JPG.
import { autoFormats, encodeRect, formatOfSlice } from './exportZip';
import { classOf } from './classes';
import { sliceRects } from './geometry';

export const KLAVIYO_LAYOUTS = {
  '1-column-full-width': [1],
  '2-columns-equal-width': [0.5, 0.5],
  '2-columns-25%-75%': [0.25, 0.75],
  '2-columns-33%-67%': [1 / 3, 2 / 3],
  '2-columns-67%-33%': [2 / 3, 1 / 3],
  '2-columns-75%-25%': [0.75, 0.25],
  '3-columns-equal-width': [1 / 3, 1 / 3, 1 / 3],
  '3-columns-25%-25%-50%': [0.25, 0.25, 0.5],
  '3-columns-25%-50%-25%': [0.25, 0.5, 0.25],
  '3-columns-50%-25%-25%': [0.5, 0.25, 0.25],
  '4-columns-equal-width': [0.25, 0.25, 0.25, 0.25]
};
export const LAYOUT_TOLERANCE = 0.04; // of the row width, per column
const MAX_BYTES = 5 * 1024 * 1024;

// The Klaviyo layout for columns of these pixel widths, or null if none fits.
export function layoutFor(widths) {
  const total = widths.reduce((sum, w) => sum + w, 0);
  if (!total) return null;
  const fractions = widths.map(w => w / total);
  let best = null;
  let bestError = Infinity;
  for (const [name, preset] of Object.entries(KLAVIYO_LAYOUTS)) {
    if (preset.length !== fractions.length) continue;
    const error = Math.max(...preset.map((p, i) => Math.abs(p - fractions[i])));
    if (error < bestError) { best = name; bestError = error; }
  }
  return bestError <= LAYOUT_TOLERANCE ? best : null;
}

const cleanName = filename => (filename || 'SLICE email').replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();

export async function buildKlaviyoSend({ source, width, height, cuts, meta, filename, format = 'auto' }) {
  const rects = sliceRects(cuts, meta, width, height).filter(r => !meta[r.sliceIndex]?.excluded);
  if (rects.length === 0) throw new Error('Tick at least one slice to send.');
  const mixed = format === 'auto' || format === 'per-slice';
  const picks = mixed ? autoFormats(source, cuts, width, height) : [];
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const base = cleanName(filename).replace(/\s+/g, '_') || 'slice';

  const bySlice = new Map();
  for (const r of rects) {
    if (!bySlice.has(r.sliceIndex)) bySlice.set(r.sliceIndex, []);
    bySlice.get(r.sliceIndex).push(r);
  }

  const form = new FormData();
  const rows = [];
  let fileIndex = 0;
  const addImage = async (r, sliceIndex, column, columns) => {
    let fileFormat = formatOfSlice(format, meta[sliceIndex], picks[sliceIndex]);
    let blob = await encodeRect(canvas, ctx, source, r, fileFormat);
    if (blob && blob.size > MAX_BYTES && fileFormat === 'png') {
      fileFormat = 'jpg';
      blob = await encodeRect(canvas, ctx, source, r, fileFormat);
    }
    if (!blob) throw new Error('Couldn’t prepare a slice image.');
    const number = String(sliceIndex + 1).padStart(2, '0');
    const suffix = columns > 1 ? `_col${column + 1}` : '';
    form.append('files', blob, `${base}_${number}_${classOf(r.cls).name}${suffix}.${fileFormat}`);
    return fileIndex++;
  };

  for (const [sliceIndex, columns] of bySlice) {
    const m = meta[sliceIndex] || {};
    // Alt text left empty is written by the backend; type is its fallback.
    const link = { href: m.href || undefined, alt: m.alt || m.altText || undefined, type: classOf(m.cls ?? columns[0].cls).name };
    const layout = columns.length === 1 ? '1-column-full-width' : layoutFor(columns.map(r => r.x1 - r.x0));
    if (layout) {
      const cells = [];
      for (const r of columns) {
        cells.push({ file: await addImage(r, sliceIndex, r.column, columns.length), ...link });
      }
      rows.push({ layout, cells });
    } else {
      // No Klaviyo layout fits: the whole row as one image.
      const whole = { ...columns[0], x0: 0, x1: width, column: 0, columns: 1 };
      rows.push({ layout: '1-column-full-width', cells: [{ file: await addImage(whole, sliceIndex, 0, 1), ...link }] });
    }
  }

  form.append('name', cleanName(filename));
  form.append('layout', JSON.stringify({ rows }));
  return { form, images: fileIndex, rows };
}
