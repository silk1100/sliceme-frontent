import { get, set, del, keys, clear as idbClear } from 'idb-keyval';

const NAMESPACE_PREFIX = 'sliceme:user:';

export function scopedKey(userId, key) {
  if (!userId) {
    throw new Error('sessionStore: userId is required');
  }
  return `${NAMESPACE_PREFIX}${userId}:${key}`;
}

export async function setItem(userId, key, value) {
  await set(scopedKey(userId, key), value);
}

export async function getItem(userId, key) {
  if (!userId) return null;
  const value = await get(scopedKey(userId, key));
  return value ?? null;
}

export async function removeItem(userId, key) {
  if (!userId) return;
  await del(scopedKey(userId, key));
}

// Removes only storage written by older versions of the app (before keys were
// scoped per user). Safe to call on every visit.
export async function clearLegacyStorage() {
  await removeLegacyKeys();
}

// Removes everything this user has stored in this browser (used on sign-out).
export async function clearUserSession(userId) {
  if (!userId) return;
  const allKeys = await keys();
  const prefix = `${NAMESPACE_PREFIX}${userId}:`;
  await Promise.all(
    allKeys.filter(k => typeof k === 'string' && k.startsWith(prefix)).map(k => del(k))
  );
  await removeLegacyKeys();
}

async function removeLegacyKeys() {
  const LEGACY_GENERIC = '__upload_state';
  const LEGACY_PREFIX = 'slice_image_';
  const allKeys = await keys();
  const targets = allKeys.filter(
    k => typeof k === 'string' && (k === LEGACY_GENERIC || k.startsWith(LEGACY_PREFIX))
  );
  await Promise.all(targets.map(k => del(k)));
}

export async function getAll(userId) {
  if (!userId) return [];
  const prefix = `${NAMESPACE_PREFIX}${userId}:`;
  const allKeys = await keys();
  const userKeys = allKeys.filter(k => typeof k === 'string' && k.startsWith(prefix));
  const values = await Promise.all(userKeys.map(k => get(k)));
  return values.filter(v => v && typeof v === 'object' && v.taskId);
}

export async function clear() {
  await idbClear();
}
