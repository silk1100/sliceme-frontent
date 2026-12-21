// Sample emails for the landing reel. Invented brands, designed for SLICE,
// so we own them. Cuts and types are SLICE's real output: each email was
// rendered and run through features/slicer/geometry.js (see
// tools/sample-emails/README.md). Positions are % of the email's height/width.

import fernhouse from '../assets/samples/fernhouse.webp';
import nightshift from '../assets/samples/nightshift.webp';
import tidewell from '../assets/samples/tidewell.webp';
import dewlab from '../assets/samples/dewlab.webp';

export const REEL = [
  {
    id: 'fernhouse',
    brand: 'Fernhouse',
    file: 'fernhouse-spring-drop.png',
    src: fernhouse,
    ratio: 0.3919,
    slices: [
      { top: 0.0, bottom: 5.487, type: 'Logo', cols: [] },
      { top: 5.487, bottom: 42.064, type: 'Hero', cols: [] },
      { top: 42.064, bottom: 57.479, type: 'Body', cols: [] },
      { top: 57.479, bottom: 76.976, type: 'Product', cols: [50.0] },
      { top: 76.976, bottom: 87.394, type: 'CTA', cols: [] },
      { top: 87.394, bottom: 100.0, type: 'Footer', cols: [] }
    ]
  },
  {
    id: 'nightshift',
    brand: 'Night Shift',
    file: 'night-shift-new-roast.png',
    src: nightshift,
    ratio: 0.40268,
    slices: [
      { top: 0.0, bottom: 2.953, type: 'Body', cols: [] },
      { top: 2.953, bottom: 10.168, type: 'Logo', cols: [] },
      { top: 10.168, bottom: 51.544, type: 'Hero', cols: [] },
      { top: 51.544, bottom: 69.262, type: 'Product', cols: [33.333, 66.667] },
      { top: 69.262, bottom: 77.819, type: 'Body', cols: [] },
      { top: 77.819, bottom: 87.383, type: 'CTA', cols: [] },
      { top: 87.383, bottom: 100.0, type: 'Footer', cols: [] }
    ]
  },
  {
    id: 'tidewell',
    brand: 'Tidewell',
    file: 'tidewell-summer-drop.png',
    src: tidewell,
    ratio: 0.37221,
    slices: [
      { top: 0.0, bottom: 5.459, type: 'Logo', cols: [] },
      { top: 5.459, bottom: 43.921, type: 'Hero', cols: [] },
      { top: 43.921, bottom: 64.95, type: 'Body', cols: [] },
      { top: 64.95, bottom: 80.149, type: 'Product', cols: [50.0] },
      { top: 80.149, bottom: 89.578, type: 'CTA', cols: [] },
      { top: 89.578, bottom: 100.0, type: 'Footer', cols: [] }
    ]
  },
  {
    id: 'dewlab',
    brand: 'Dew Lab',
    file: 'dew-lab-glow-edit.png',
    src: dewlab,
    ratio: 0.38119,
    slices: [
      { top: 0.0, bottom: 5.845, type: 'Logo', cols: [] },
      { top: 5.845, bottom: 46.506, type: 'Hero', cols: [] },
      { top: 46.506, bottom: 64.93, type: 'Product', cols: [33.333, 66.667] },
      { top: 64.93, bottom: 79.447, type: 'Body', cols: [] },
      { top: 79.447, bottom: 88.755, type: 'CTA', cols: [] },
      { top: 88.755, bottom: 100.0, type: 'Footer', cols: [] }
    ]
  },
];
