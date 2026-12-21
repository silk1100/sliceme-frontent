// Run SLICE's real geometry on each rendered email, from its section boxes.
import fs from 'node:fs';
import { PNG } from 'pngjs';
import { proposeSlices } from './.slicer/geometry.js';
import { CLASSES } from './.slicer/classes.js';
const out = {};
for (const n of process.argv.slice(2)) {
  const png = PNG.sync.read(fs.readFileSync(`out/${n}.png`));
  const W = png.width, H = png.height, px = png.data;
  const canvas = { width: W, height: H, getContext: () => ({ getImageData: (x, y, w, h) => {
    const d = new Uint8ClampedArray(w * h * 4);
    for (let r = 0; r < h; r++) d.set(px.subarray(((y + r) * W + x) * 4, ((y + r) * W + x + w) * 4), r * w * 4);
    return { data: d };
  } }) };
  const det = JSON.parse(fs.readFileSync(`out/${n}.json`));
  const p = proposeSlices(canvas, det, { tol: 20, minRun: 23 });
  const b = [0, ...p.cuts, H];
  out[n] = { width: W, height: H, slices: p.meta.map((m, i) => ({ y0: b[i], y1: b[i + 1], type: CLASSES[m.cls].name, xCuts: m.xCuts })) };
  console.log(n.padEnd(11), out[n].slices.map(s => `${s.y0}-${s.y1} ${s.type}${s.xCuts.length ? ' x' + (s.xCuts.length + 1) : ''}`).join(' | '));
}
fs.writeFileSync('out/slices.json', JSON.stringify(out, null, 1));
