import { supabase } from './supabase';

const API_URL = import.meta.env.VITE_API_URL;

if (!API_URL) {
  console.warn('VITE_API_URL is not set; API calls will fail.');
}

export class ApiError extends Error {
  constructor(message, { status, detail, code, cause } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status ?? null;
    this.detail = detail ?? null;
    // Machine-readable code from structured details, e.g. 'quota_exceeded' (HTTP 402).
    this.code = code ?? (detail && typeof detail === 'object' ? detail.code ?? null : null);
    if (cause) this.cause = cause;
  }
}

export function isQuotaExceeded(error) {
  return error instanceof ApiError && error.status === 402 && error.code === 'quota_exceeded';
}

function detailMessage(detail) {
  if (!detail) return null;
  if (typeof detail === 'string') return detail;
  if (typeof detail === 'object' && !Array.isArray(detail) && detail.message) return detail.message;
  if (Array.isArray(detail)) {
    // FastAPI validation errors: [{loc, msg, type}, ...]
    return detail.map(item => item?.msg).filter(Boolean).join('; ') || null;
  }
  return null;
}

async function readAccessToken() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new ApiError(error.message, { status: 401 });
  if (!data.session?.access_token) {
    throw new ApiError('Not authenticated', { status: 401 });
  }
  return data.session.access_token;
}

async function parseError(response) {
  let detail = null;
  try {
    const body = await response.json();
    detail = body?.detail ?? body?.message ?? null;
  } catch (_) {
    /* ignore non-JSON bodies */
  }
  return detail;
}

export async function request({ path, method = 'GET', body, headers, signal, keepalive = false, retryOn401 = true, as = 'auto' }) {
  if (!API_URL) {
    throw new ApiError('VITE_API_URL is not configured');
  }

  const buildHeaders = token => {
    const out = { Accept: 'application/json', ...(headers || {}) };
    if (token) out.Authorization = `Bearer ${token}`;
    if (body !== undefined && !(body instanceof FormData)) {
      out['Content-Type'] = 'application/json';
    }
    return out;
  };

  const send = async token => {
    const payload = body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined;
    return fetch(`${API_URL}${path}`, {
      method,
      headers: buildHeaders(token),
      body: payload,
      signal,
      // keepalive lets a save started as the page closes finish in the background.
      keepalive
    });
  };

  let token;
  try {
    token = await readAccessToken();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && retryOn401) {
      const refreshed = await supabase.auth.refreshSession().catch(() => ({ data: null }));
      if (refreshed.data?.session?.access_token) {
        token = refreshed.data.session.access_token;
      } else {
        supabase.auth.signOut().catch(() => {});
        throw error;
      }
    } else {
      throw error;
    }
  }

  let response = await send(token);

  if (response.status === 401 && retryOn401) {
    const refreshed = await supabase.auth.refreshSession().catch(() => ({ data: null }));
    if (refreshed.data?.session?.access_token) {
      token = refreshed.data.session.access_token;
      response = await send(token);
    } else {
      await supabase.auth.signOut().catch(() => {});
      throw new ApiError('Authentication failed', { status: 401 });
    }
  }

  if (!response.ok) {
    const detail = await parseError(response);
    throw new ApiError(
      detailMessage(detail) || `Request failed with status ${response.status}`,
      { status: response.status, detail }
    );
  }

  if (response.status === 204) return null;
  if (as === 'blob') return response.blob();
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return response.text();
  }
  return response.json();
}

export async function getMe() {
  return request({ path: '/me' });
}

export async function fetchPredictions({ limit = 50, offset = 0, status } = {}) {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (status) params.append('status', status);
  return request({ path: `/predictions?${params.toString()}` });
}

export async function getPredictionByTaskId(taskId, { signal } = {}) {
  const params = new URLSearchParams({ limit: '100', offset: '0' });
  const data = await request({ path: `/predictions?${params.toString()}`, signal });
  const list = Array.isArray(data?.predictions) ? data.predictions : [];
  return list.find(p => p.task_id === taskId) ?? null;
}

export async function submitPrediction(file, signal) {
  const formData = new FormData();
  formData.append('file', file);
  return request({ path: '/predict-async', method: 'POST', body: formData, signal });
}

export async function getTaskStatus(taskId, signal) {
  return request({ path: `/task/${encodeURIComponent(taskId)}`, signal });
}

export async function updateDetections(taskId, detections, signal) {
  return request({
    path: `/predictions/${encodeURIComponent(taskId)}/detections`,
    method: 'PUT',
    body: { detections },
    signal
  });
}

/**
 * Save the slice editor's result. Body: { width, height, cuts, sections: [{ cls, x_cuts }] }.
 * Returns { success, slices } where slices is what the backend stored in results.slices.
 */
export async function saveSlices(taskId, payload, signal, { keepalive = false } = {}) {
  return request({
    path: `/predictions/${encodeURIComponent(taskId)}/slices`,
    method: 'PUT',
    body: payload,
    signal,
    keepalive
  });
}

/** Plans, current subscription and image usage for the signed-in user. */
export async function getBillingOverview({ signal } = {}) {
  return request({ path: '/billing/overview', signal });
}

/**
 * Create a Stripe Checkout page. Returns { url, session_id, plan_key }.
 * agreedTerms is the exact renewal text the customer ticked; the backend refuses
 * anything else (HTTP 409) and keeps it as proof of agreement.
 */
export async function startCheckout(planKey, interval, agreedTerms) {
  return request({ path: '/billing/checkout', method: 'POST', body: { plan_key: planKey, interval, agreed_terms: agreedTerms } });
}

/**
 * Create a Stripe Customer Portal page. Returns { url }.
 * flow opens it on one screen: 'cancel', or 'switch_yearly' (needs agreedTerms).
 */
export async function openBillingPortal(returnPath = '/billing', { flow, agreedTerms } = {}) {
  return request({ path: '/billing/portal', method: 'POST', body: { return_path: returnPath, flow, agreed_terms: agreedTerms } });
}

// ---- Workspace (Teams) ----

/** The signed-in user's workspace: name, role, members, open invites (admins). */
export async function getWorkspace({ signal } = {}) {
  return request({ path: '/workspace', signal });
}

export async function renameWorkspace(name) {
  return request({ path: '/workspace', method: 'PATCH', body: { name } });
}

/** Returns { invite, url }. The link is shown once; only a hash is stored. */
export async function createInvite(role = 'member', email = null) {
  return request({ path: '/workspace/invites', method: 'POST', body: { role, email: email || null } });
}

export async function revokeInvite(inviteId) {
  return request({ path: `/workspace/invites/${encodeURIComponent(inviteId)}`, method: 'DELETE' });
}

export async function changeMemberRole(userId, role) {
  return request({ path: `/workspace/members/${encodeURIComponent(userId)}`, method: 'PATCH', body: { role } });
}

export async function removeMember(userId) {
  return request({ path: `/workspace/members/${encodeURIComponent(userId)}`, method: 'DELETE' });
}

export async function leaveWorkspace() {
  return request({ path: '/workspace/leave', method: 'POST' });
}

/** { workspace_name, role, invited_by, expires_at } for an invite link. */
export async function previewInvite(token, { signal } = {}) {
  return request({ path: `/invites/${encodeURIComponent(token)}`, signal });
}

/** cancelOwnPlan stops the user's own plan renewing (it stays active to its end) before joining. */
export async function acceptInvite(token, { cancelOwnPlan = false } = {}) {
  return request({
    path: `/invites/${encodeURIComponent(token)}/accept`,
    method: 'POST',
    body: { cancel_own_plan: cancelOwnPlan }
  });
}

/**
 * The stored original of a project in the user's workspace, as a Blob, or null
 * when it isn't stored (projects from before design storage, or deleted).
 */
export async function fetchDesignImage(taskId, { signal } = {}) {
  try {
    return await request({ path: `/predictions/${encodeURIComponent(taskId)}/image`, signal, as: 'blob', headers: { Accept: 'image/*' } });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/**
 * Update design: a new version of the design behind the same slices.
 * form: FormData with file, slices (JSON), detections (JSON), filename.
 * Returns { slices, image_width, image_height, changed, updates_left, can_undo_update }.
 * Refusals: 409 with code 'looks_new' or 'update_limit'.
 */
export async function updateDesign(taskId, form) {
  return request({ path: `/predictions/${encodeURIComponent(taskId)}/design`, method: 'POST', body: form });
}

/** Back to the design and slices from before the last update (gives the update back). */
export async function undoDesignUpdate(taskId) {
  return request({ path: `/predictions/${encodeURIComponent(taskId)}/design/undo`, method: 'POST' });
}

// ---- Brands (Klaviyo) ----

/** { brands: [{ id, name, klaviyo_account_id, status }], can_manage, klaviyo_available } */
export async function getBrands({ signal } = {}) {
  return request({ path: '/brands', signal });
}

/** Returns { url }: Klaviyo's sign-in page. Klaviyo sends the browser back to /brands. */
export async function connectKlaviyo() {
  return request({ path: '/brands/klaviyo/connect', method: 'POST' });
}

export async function renameBrand(brandId, name) {
  return updateBrand(brandId, { name });
}

// Owners and admins: { name?, default_link? } (empty default_link clears it).
export async function updateBrand(brandId, changes) {
  return request({ path: `/brands/${encodeURIComponent(brandId)}`, method: 'PATCH', body: changes });
}

export async function removeBrand(brandId) {
  return request({ path: `/brands/${encodeURIComponent(brandId)}`, method: 'DELETE' });
}

/** { templates: [{ id, name, updated, drag_and_drop }] }: the brand's 10 newest, or matching `q`. */
export async function getBrandTemplates(brandId, q = '', { signal } = {}) {
  const query = q ? `?q=${encodeURIComponent(q)}` : '';
  return request({ path: `/brands/${encodeURIComponent(brandId)}/klaviyo/templates${query}`, signal });
}

/** Owners/admins: the template sends start from, or null for slices only. Returns the brand. */
export async function setBaseTemplate(brandId, templateId) {
  return request({ path: `/brands/${encodeURIComponent(brandId)}/base-template`, method: 'PUT', body: { template_id: templateId || null } });
}

/** form: FormData from buildKlaviyoSend. Returns { template_id, name, url, base_used, marker_found, universal_kept, images }. */
export async function sendToKlaviyo(brandId, form) {
  return request({ path: `/brands/${encodeURIComponent(brandId)}/klaviyo/send`, method: 'POST', body: form });
}

// ---- Braze and Mailchimp brands (API key) ----
// Owners and admins: { provider: 'braze' | 'mailchimp', name?, api_key, rest_endpoint? }.
export async function addKeyBrand(payload) {
  return request({ path: '/brands/key', method: 'POST', body: payload });
}

export async function replaceBrandKey(brandId, payload) {
  return request({ path: `/brands/${encodeURIComponent(brandId)}/key`, method: 'PUT', body: payload });
}

/** Slices to a Braze or Mailchimp brand's image library. Same form as sendToKlaviyo. */
export async function sendImages(brandId, form) {
  return request({ path: `/brands/${encodeURIComponent(brandId)}/images/send`, method: 'POST', body: form });
}

// ---- Figma plugin sign-in (the Connect Figma page) ----
export async function checkFigmaSignIn(code) {
  return request({ path: '/figma/auth/check', method: 'POST', body: { code } });
}

export async function approveFigmaSignIn(code) {
  return request({ path: '/figma/auth/approve', method: 'POST', body: { code } });
}

// ---- Slicing engine warm-up ----
// Opening Projects wakes the model host so the first upload skips a cold
// start (~10 s). The server sends at most one wake-up every few minutes; the
// browser also asks at most once per PREWARM_MS. Fire and forget.
const PREWARM_MS = 3 * 60 * 1000;
const PREWARM_KEY = 'slice.prewarmAt';
export function prewarmEngine() {
  const now = Date.now();
  let last = 0;
  try { last = Number(sessionStorage.getItem(PREWARM_KEY)) || 0; } catch { /* storage unavailable */ }
  if (now - last < PREWARM_MS) return;
  try { sessionStorage.setItem(PREWARM_KEY, String(now)); } catch { /* storage unavailable */ }
  request({ path: '/prewarm', method: 'POST' }).catch(() => {});
}

// ---- Getting-started checklist ----
/** { show, steps: { sliced, klaviyo, team }, klaviyo_skipped, complete } */
export async function getOnboarding({ signal } = {}) {
  return request({ path: '/onboarding', signal });
}

/** { close?: true, skip_klaviyo?: boolean }; returns the new status. */
export async function updateOnboarding(body) {
  return request({ path: '/onboarding', method: 'POST', body });
}
