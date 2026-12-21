// Build and download the slices ZIP: one PNG per slice (and per column) plus
// manifest.json. Shared by the editor and the How it works tutorial.
import JSZip from 'jszip';
import { classOf } from './classes';
import { sliceRects } from './geometry';

export async function downloadSlicesZip({ source, width, height, cuts, meta, filename }) {
  const rects = sliceRects(cuts, meta, width, height);
  const zip = new JSZip();
  const base = (filename || 'design').replace(/\.[^/.]+$/, '').replace(/\s+/g, '_');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const manifestSlices = [];

  for (const r of rects) {
    const className = classOf(r.cls).name;
    const index = String(r.sliceIndex + 1).padStart(2, '0');
    const column = r.columns > 1 ? `_col${r.column + 1}` : '';
    const file = `${base}_${index}_${className}${column}.png`;
    canvas.width = r.x1 - r.x0;
    canvas.height = r.y1 - r.y0;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, r.x0, r.y0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    zip.file(file, blob);

    let entry = manifestSlices[r.sliceIndex];
    if (!entry) {
      entry = { index: r.sliceIndex + 1, class_name: className, y0: r.y0, y1: r.y1, columns: [] };
      manifestSlices[r.sliceIndex] = entry;
    }
    entry.columns.push({ x0: r.x0, x1: r.x1, file });
  }

  zip.file('manifest.json', JSON.stringify({ filename, width, height, slices: manifestSlices }, null, 2));

  const content = await zip.generateAsync({ type: 'blob' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(content);
  link.download = `${base}_sliced.zip`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  return rects.length;
}
