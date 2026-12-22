// Fit a design under the server's upload limit before it is sent for slicing.
//
// Only the copy that goes to the server is changed: the original stays in this
// browser and is what the editor shows and exports, so export quality is not
// affected. The copy keeps the exact width and height, so the slice positions
// the server finds line up with the original pixel for pixel.

export const UPLOAD_LIMIT_BYTES = 10 * 1024 * 1024; // the server's limit (10 MB)
const TARGET_BYTES = 9_500_000; // a little under it, for request overhead
const JPG_QUALITIES = [0.92, 0.85, 0.78, 0.7];

function megabytes(bytes) {
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

function canvasToBlob(canvas, type, quality) {
  return new Promise(resolve => canvas.toBlob(resolve, type, quality));
}

// True when any pixel is see-through (checked on a small copy, which is enough
// to tell a transparent design from an opaque one).
function hasTransparency(bitmap) {
  const k = Math.min(1, 400 / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bitmap.width * k));
  c.height = Math.max(1, Math.round(bitmap.height * k));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true;
  return false;
}

// The file keeps its original name (the project list shows it); only the bytes
// and the type change. Returns { file, shrunk, from, to }. Throws an Error with a plain message when
// the design can't be brought under the limit.
export async function fitForUpload(blob, name, type) {
  if (blob.size <= TARGET_BYTES) {
    return { file: new File([blob], name, { type }), shrunk: false };
  }

  const tooBig = () => new Error(
    `This design is ${megabytes(blob.size)}, over the 10 MB upload limit, and couldn't be made small enough. ` +
    'Try exporting it as a JPG, or splitting a very long email into two.'
  );

  let bitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    throw tooBig();
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');

    if (hasTransparency(bitmap)) {
      // JPG would turn see-through areas white, so stay PNG. A re-encode
      // sometimes helps when the file came from a tool that saves loosely.
      ctx.drawImage(bitmap, 0, 0);
      const png = await canvasToBlob(canvas, 'image/png');
      if (png && png.size <= TARGET_BYTES) {
        return { file: new File([png], name, { type: 'image/png' }), shrunk: true, from: blob.size, to: png.size };
      }
      throw tooBig();
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0);
    for (const quality of JPG_QUALITIES) {
      const jpg = await canvasToBlob(canvas, 'image/jpeg', quality);
      if (jpg && jpg.size <= TARGET_BYTES) {
        return { file: new File([jpg], name, { type: 'image/jpeg' }), shrunk: true, from: blob.size, to: jpg.size };
      }
    }
    throw tooBig();
  } finally {
    bitmap.close?.();
  }
}
