# Sample emails for the landing reel

Four emails for invented brands (Fernhouse, Night Shift, Tidewell, Dew Lab),
designed for SLICE so the landing page shows real-looking emails that SLICE
owns. No real brand's artwork, logo or photo is used.

`run.sh` renders each email at 2x (1200 px wide, like a real export), then
runs SLICE's own slicer (`src/features/slicer/geometry.js`) on it. The
section boxes come from the email's markup in the same shape the detection
model returns, one box per section and one per product card, so the cuts,
edge snapping, strip and footer rules and the even column splits are what
the app produces.

To add or change an email: edit or add an `.html` file here (mark each
section with `data-cls`, and each product with class `card` inside a
`data-cls="Product"` section), run `./run.sh`, then export the PNG to WebP at
960 px wide into `src/assets/samples/` and update
`src/components/sliceReelData.js` from `out/slices.json`.

Fonts are open-licence Fontsource packages, used only to render the images.
