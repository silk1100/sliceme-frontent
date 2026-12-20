// Model class contract — order matters and must match the backend
// (models/classes.txt and SLICE_CLASSES in app/api/endpoints/predictions.py).
// Append only; never insert or reorder.
export const CLASSES = [
  { id: 0, name: 'Hero', color: '#6C7BFF' },
  { id: 1, name: 'Body', color: '#8FCB4C' },
  { id: 2, name: 'CTA', color: '#2DD4BF' },
  { id: 3, name: 'Logo', color: '#B266FF' },
  { id: 4, name: 'Product', color: '#FF7849' },
  { id: 5, name: 'Footer', color: '#F472B6' }
];

export const DEFAULT_CLASS_ID = 1; // Body
export const FOOTER_ID = 5;

/**
 * Rule: at most one Footer, and only as the last slice. Any other slice marked
 * Footer becomes Body. Takes and returns editor meta ([{ cls, xCuts }]).
 */
export function onlyLastFooter(meta) {
  const last = meta.length - 1;
  return meta.some((m, i) => m.cls === FOOTER_ID && i !== last)
    ? meta.map((m, i) => (m.cls === FOOTER_ID && i !== last ? { ...m, cls: DEFAULT_CLASS_ID } : m))
    : meta;
}

const BY_NAME = new Map(CLASSES.map(c => [c.name.toLowerCase(), c.id]));

/** Class id for a backend detection (`class_name` first, then `class_id`). */
export function classIdOf(detection) {
  const byName = BY_NAME.get(String(detection?.class_name ?? '').toLowerCase());
  if (byName !== undefined) return byName;
  const id = Number(detection?.class_id);
  return Number.isInteger(id) && id >= 0 && id < CLASSES.length ? id : DEFAULT_CLASS_ID;
}

export function classOf(id) {
  return CLASSES[id] ?? CLASSES[DEFAULT_CLASS_ID];
}

// Outlook clips images taller than this; slices above it get a warning.
export const OUTLOOK_LIMIT = 1728;
export const MAX_COLUMNS = 4;
