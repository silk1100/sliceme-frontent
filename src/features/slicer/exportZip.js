// Build and download the slices ZIP: one image per slice (and per column) plus
// manifest.json. Shared by the editor and the How it works tutorial.
//
// scale: 1 or 2. 2 redraws each slice at double size (a design built at
//   600px wide exports at 1200px). It enlarges the pixels that are there; it
//   can't add detail the design file doesn't have.
// format: 'auto' (default: each slice gets whichever suits it, see
//   autoFormatFor), 'png' (keeps transparency), 'jpg' (smaller; transparent
//   areas become white, since JPG has no transparency), or 'per-slice' (a
//   slice's meta.format if set, else the auto pick).
// Slices whose meta has excluded: true are left out. The others keep their
// numbers (slice_02 stays slice_02 when slice_01 is left out), so file names
// still match images already uploaded to an email platform.
import JSZip from 'jszip';
import { classOf } from './classes';
import { sliceRects } from './geometry';

export const EXPORT_SCALES = [1, 2];
export const FILE_FORMATS = ['png', 'jpg'];
export const EXPORT_FORMATS = ['png', 'jpg', 'auto', 'per-slice'];
const MIME = { png: 'image/png', jpg: 'image/jpeg' };
const JPG_QUALITY = 0.92;
const JPG_BACKGROUND = '#ffffff';

export const HEAVY_SLICE_BYTES = 1_000_000; // rows warn above this

// "430 KB", "1.4 MB" (no-break space, so a number never wraps from its unit)
export function formatBytes(bytes) {
  if (bytes < 1_000_000) return `${Math.max(1, Math.round(bytes / 1000))}\u00a0KB`;
  return `${(bytes / 1_000_000).toFixed(1)}\u00a0MB`;
}

// Auto format: JPG for photographic slices, PNG for flat graphics, text,
// logos and anything with transparency. A slice counts as a photo when it has
// many distinct colours AND a real share of its pixels sits outside its 8
// commonest colours. Photos on a plain background (a product shot on white,
// art with margins) still pass, because the photo part is full of rare
// colours; text and flat graphics don't, however large they are. Measured on
// 8 sample emails (128 slices): photos had 200+ colours with 10%+ of pixels
// outside the commonest 8; graphics had under 60 colours and under 3%.
// Reads a small sample of the slice's own pixels, so it is instant and works
// offline. Nearest-neighbour sampling keeps text edges from inventing colours.
const SAMPLE_MAX = 160;
const PHOTO_MIN_COLOURS = 150;   // distinct colours (4 bits per channel)
const PHOTO_MIN_RARE_SHARE = 0.05; // share of pixels outside the 8 commonest colours
let sampleCanvas = null;
export function autoFormatFor(source, x0, y0, x1, y1) {
  const w = x1 - x0;
  const h = y1 - y0;
  if (!source || w <= 0 || h <= 0) return 'png';
  const k = Math.min(1, SAMPLE_MAX / Math.max(w, h));
  const sw = Math.max(1, Math.round(w * k));
  const sh = Math.max(1, Math.round(h * k));
  sampleCanvas ??= document.createElement('canvas');
  sampleCanvas.width = sw;
  sampleCanvas.height = sh;
  const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, sw, sh);
  ctx.drawImage(source, x0, y0, w, h, 0, 0, sw, sh);
  let data;
  try {
    data = ctx.getImageData(0, 0, sw, sh).data;
  } catch {
    return 'png'; // pixels unreadable (cross-origin): keep the safe choice
  }
  const counts = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 250) return 'png'; // transparency needs PNG
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  if (counts.size < PHOTO_MIN_COLOURS) return 'png';
  const total = data.length / 4;
  const top = [...counts.values()].sort((a, b) => b - a).slice(0, 8).reduce((sum, n) => sum + n, 0);
  return 1 - top / total >= PHOTO_MIN_RARE_SHARE ? 'jpg' : 'png';
}

// The auto pick for each slice (full width, columns together).
export function autoFormats(source, cuts, width, height) {
  const bounds = [0, ...cuts, height];
  return bounds.slice(0, -1).map((y0, i) => autoFormatFor(source, 0, y0, width, bounds[i + 1]));
}

// The file format one slice exports as, for a chosen setting.
export function formatOfSlice(setting, sliceMeta, autoPick) {
  if (setting === 'png' || setting === 'jpg') return setting;
  if (setting === 'per-slice' && FILE_FORMATS.includes(sliceMeta?.format)) return sliceMeta.format;
  return autoPick || 'png';
}

// Draw one slice (or column) into `canvas` at the export size and encode it.
// The ZIP and the size estimate both use this, so the estimate is the real size.
function encodeRect(canvas, ctx, source, r, scale, fileFormat) {
  const w = r.x1 - r.x0;
  const h = r.y1 - r.y0;
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (fileFormat === 'jpg') {
    ctx.fillStyle = JPG_BACKGROUND;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  } else {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(source, r.x0, r.y0, w, h, 0, 0, canvas.width, canvas.height);
  return new Promise(resolve => canvas.toBlob(resolve, MIME[fileFormat], fileFormat === 'jpg' ? JPG_QUALITY : undefined));
}

// Real file sizes for the slices that will be downloaded: the chosen setting,
// plus all-PNG and all-Auto for comparison. Encodes in the browser, nothing is
// uploaded. `cache` (a Map kept by the caller) remembers each slice's encoded
// size, so after an edit only the slices that changed are encoded again.
// Returns null if `isCancelled()` turns true part-way.
export async function estimateSizes({ source, width, height, cuts, meta, scale = 1, format = 'auto', cache, isCancelled = () => false }) {
  const rects = sliceRects(cuts, meta, width, height).filter(r => !meta[r.sliceIndex]?.excluded);
  const picks = autoFormats(source, cuts, width, height);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const sizeOf = async (r, fileFormat) => {
    const key = `${r.x0},${r.y0},${r.x1},${r.y1}@${scale}${fileFormat}`;
    if (!cache.has(key)) {
      const blob = await encodeRect(canvas, ctx, source, r, scale, fileFormat);
      cache.set(key, blob ? blob.size : 0);
    }
    return cache.get(key);
  };
  let total = 0, png = 0, auto = 0;
  const perSlice = [];
  for (const r of rects) {
    if (isCancelled()) return null;
    const chosen = formatOfSlice(format, meta[r.sliceIndex], picks[r.sliceIndex]);
    const bytes = await sizeOf(r, chosen);
    total += bytes;
    png += await sizeOf(r, 'png');
    auto += await sizeOf(r, picks[r.sliceIndex] || 'png');
    perSlice[r.sliceIndex] = (perSlice[r.sliceIndex] || 0) + bytes;
  }
  return { total, png, auto, perSlice };
}

export async function downloadSlicesZip({ source, width, height, cuts, meta, filename, scale = 1, format = 'auto' }) {
  if (!EXPORT_SCALES.includes(scale)) scale = 1;
  if (!EXPORT_FORMATS.includes(format)) format = 'auto';
  const rects = sliceRects(cuts, meta, width, height).filter(r => !meta[r.sliceIndex]?.excluded);
  if (rects.length === 0) throw new Error('No slices are selected for download.');
  const zip = new JSZip();
  const base = (filename || 'design').replace(/\.[^/.]+$/, '').replace(/\s+/g, '_');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const manifestSlices = [];
  const mixed = format === 'auto' || format === 'per-slice';
  const picks = mixed ? autoFormats(source, cuts, width, height) : [];
  const formats = new Set();

  for (const r of rects) {
    const fileFormat = formatOfSlice(format, meta[r.sliceIndex], picks[r.sliceIndex]);
    formats.add(fileFormat);
    const className = classOf(r.cls).name;
    const index = String(r.sliceIndex + 1).padStart(2, '0');
    const column = r.columns > 1 ? `_col${r.column + 1}` : '';
    const file = `${base}_${index}_${className}${column}.${fileFormat}`;
    const blob = await encodeRect(canvas, ctx, source, r, scale, fileFormat);
    zip.file(file, blob);

    let entry = manifestSlices[r.sliceIndex];
    if (!entry) {
      entry = { index: r.sliceIndex + 1, class_name: className, y0: r.y0, y1: r.y1, columns: [] };
      manifestSlices[r.sliceIndex] = entry;
    }
    entry.columns.push({ x0: r.x0, x1: r.x1, file, format: fileFormat, width: canvas.width, height: canvas.height });
  }

  // x0/x1/y0/y1 are in the design's own pixels; width/height are the exported file's.
  const excluded = meta.flatMap((m, i) => (m?.excluded ? [i + 1] : []));
  zip.file('manifest.json', JSON.stringify({
    filename, width, height, scale, format,
    slices: manifestSlices.filter(Boolean),
    ...(excluded.length ? { excluded_slices: excluded } : {})
  }, null, 2));

  const content = await zip.generateAsync({ type: 'blob' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(content);
  const onlyJpg = formats.size === 1 && formats.has('jpg');
  link.download = `${base}_sliced${scale === 2 ? '_2x' : ''}${onlyJpg ? '_jpg' : ''}.zip`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  return rects.length;
}
