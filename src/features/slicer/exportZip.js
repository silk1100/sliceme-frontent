// Build and download the slices ZIP: one image per slice (and per column) plus
// manifest.json. Shared by the editor and the How it works tutorial.
//
// scale: 1 or 2. 2 redraws each slice at double size (a design built at
//   600px wide exports at 1200px). It enlarges the pixels that are there; it
//   can't add detail the design file doesn't have.
// format: 'png' (default, keeps transparency) or 'jpg' (smaller; transparent
//   areas become white, since JPG has no transparency).
// Slices whose meta has excluded: true are left out. The others keep their
// numbers (slice_02 stays slice_02 when slice_01 is left out), so file names
// still match images already uploaded to an email platform.
import JSZip from 'jszip';
import { classOf } from './classes';
import { sliceRects } from './geometry';

export const EXPORT_SCALES = [1, 2];
export const EXPORT_FORMATS = ['png', 'jpg'];
const MIME = { png: 'image/png', jpg: 'image/jpeg' };
const JPG_QUALITY = 0.92;
const JPG_BACKGROUND = '#ffffff';

export async function downloadSlicesZip({ source, width, height, cuts, meta, filename, scale = 1, format = 'png' }) {
  if (!EXPORT_SCALES.includes(scale)) scale = 1;
  if (!EXPORT_FORMATS.includes(format)) format = 'png';
  const rects = sliceRects(cuts, meta, width, height).filter(r => !meta[r.sliceIndex]?.excluded);
  if (rects.length === 0) throw new Error('No slices are selected for download.');
  const zip = new JSZip();
  const base = (filename || 'design').replace(/\.[^/.]+$/, '').replace(/\s+/g, '_');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const manifestSlices = [];

  for (const r of rects) {
    const className = classOf(r.cls).name;
    const index = String(r.sliceIndex + 1).padStart(2, '0');
    const column = r.columns > 1 ? `_col${r.column + 1}` : '';
    const file = `${base}_${index}_${className}${column}.${format}`;
    const w = r.x1 - r.x0;
    const h = r.y1 - r.y0;
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (format === 'jpg') {
      ctx.fillStyle = JPG_BACKGROUND;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(source, r.x0, r.y0, w, h, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, MIME[format], format === 'jpg' ? JPG_QUALITY : undefined));
    zip.file(file, blob);

    let entry = manifestSlices[r.sliceIndex];
    if (!entry) {
      entry = { index: r.sliceIndex + 1, class_name: className, y0: r.y0, y1: r.y1, columns: [] };
      manifestSlices[r.sliceIndex] = entry;
    }
    entry.columns.push({ x0: r.x0, x1: r.x1, file, width: canvas.width, height: canvas.height });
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
  link.download = `${base}_sliced${scale === 2 ? '_2x' : ''}${format === 'jpg' ? '_jpg' : ''}.zip`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  return rects.length;
}
