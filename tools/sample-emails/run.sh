#!/usr/bin/env bash
# Rebuild the landing reel's sample emails. Run from this folder.
# Needs Node, Python 3 with Playwright (pip install playwright; playwright install chromium).
set -euo pipefail
npm install --no-save
mkdir -p out .slicer
cp ../../src/features/slicer/*.js .slicer/
sed -i.bak -E "s#from '\./(classes|layoutBands|sections)'#from './\1.js'#" .slicer/*.js && rm -f .slicer/*.bak
python3 render.py fernhouse nightshift tidewell dewlab
node slice.mjs fernhouse nightshift tidewell dewlab
echo "Done: out/*.png and out/slices.json. Copy them into src/assets/samples and src/components/sliceReelData.js."
