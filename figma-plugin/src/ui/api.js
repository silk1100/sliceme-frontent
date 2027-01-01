// The plugin's calls to SLICE. It signs in with a plugin token (kept by
// Figma on this computer), which works only on these routes.
const API_URL = import.meta.env.VITE_API_URL;
export const SITE_URL = import.meta.env.VITE_SITE_URL;

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let token = null;
export const setToken = value => { token = value || null; };

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { Accept: 'application/json' };
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, { method, headers, body: isForm ? body : body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError('Couldn’t reach SLICE. Check your connection and try again.', 0, 'network');
  }
  if (response.status === 204) return null;
  let data = null;
  try { data = await response.json(); } catch { /* not JSON */ }
  if (!response.ok) {
    const detail = data?.detail;
    const message = typeof detail === 'string' ? detail : detail?.message;
    throw new ApiError(message || `SLICE answered with an error (${response.status}).`, response.status, detail?.code || null);
  }
  return data;
}

export const startSignIn = () => request('/figma/auth/start', { method: 'POST', auth: false });
export const collectToken = deviceCode => request('/figma/auth/token', { method: 'POST', body: { device_code: deviceCode }, auth: false });
export const signOut = () => request('/figma/auth/sign-out', { method: 'POST' });
export const getMe = () => request('/me');
export const getOverview = () => request('/billing/overview');
export const prewarm = () => request('/prewarm', { method: 'POST' }).catch(() => null);
export const getBrands = () => request('/brands');
export const connectKlaviyo = () => request('/brands/klaviyo/connect', { method: 'POST' });
export const getTask = id => request(`/task/${encodeURIComponent(id)}`);
export const saveSlices = (id, payload) => request(`/predictions/${encodeURIComponent(id)}/slices`, { method: 'PUT', body: payload });
export const sendImages = (brandId, form) => request(`/brands/${encodeURIComponent(brandId)}/images/send`, { method: 'POST', body: form });
export const sendToKlaviyo = (brandId, form) => request(`/brands/${encodeURIComponent(brandId)}/klaviyo/send`, { method: 'POST', body: form });

// Update design: the project a frame was sliced into before, its design, and the update itself.
export const getProject = id => request(`/predictions/${encodeURIComponent(id)}`);
export const updateDesign = (id, form) => request(`/predictions/${encodeURIComponent(id)}/design`, { method: 'POST', body: form });
export async function getDesign(id) {
  let response;
  try {
    response = await fetch(`${API_URL}/predictions/${encodeURIComponent(id)}/image`, { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    throw new ApiError('Couldn’t reach SLICE. Check your connection and try again.', 0, 'network');
  }
  if (!response.ok) throw new ApiError('The design in SLICE couldn’t be loaded.', response.status, response.status === 404 ? 'gone' : null);
  return response.blob();
}

export function submitDesign(file) {
  const form = new FormData();
  form.append('file', file);
  return request('/predict-async', { method: 'POST', body: form });
}
