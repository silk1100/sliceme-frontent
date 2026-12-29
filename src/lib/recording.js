// Visit recordings with Microsoft Clarity. Only when all of these are true:
//   - the visitor accepted (ConsentBanner), on the live domain
//   - they are signed out, on a page in RECORDED_PAGES
//   - they have not opened a design of their own since the page loaded
//
// Clarity watches the whole document and copies images as they are, so nobody's
// designs may be on screen while it runs. Do not add app or sign-in pages here,
// and do not paste Clarity's own snippet into index.html: it records everything
// without asking.
import { CLARITY_PROJECT_ID, SITE_URL } from './site';

const RECORDED_PAGES = ['/', '/how-it-works'];
const CHOICE_KEY = 'slice-recordings'; // 'yes' | 'no'
const CLARITY_COOKIES = ['_clck', '_clsk'];

let running = false;
let blocked = false; // until the next full page load
let memoryChoice = null; // used when the browser refuses storage
let settingsOpen = false;
const listeners = new Set();

const notify = () => listeners.forEach(listener => listener());

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const isRecordedPage = pathname => RECORDED_PAGES.includes(pathname.replace(/\/+$/, '') || '/');
export const isRecording = () => running;
export const isSettingsOpen = () => settingsOpen;

// 'yes', 'no', or null when we have not asked yet. A browser that sends
// Global Privacy Control has already said no.
export function getChoice() {
  let saved = memoryChoice;
  try { saved = window.localStorage.getItem(CHOICE_KEY) ?? memoryChoice; } catch { /* storage unavailable */ }
  if (saved === 'yes' || saved === 'no') return saved;
  return navigator.globalPrivacyControl ? 'no' : null;
}

export function openSettings() {
  settingsOpen = true;
  notify();
}

export function choose(choice) {
  memoryChoice = choice;
  settingsOpen = false;
  try { window.localStorage.setItem(CHOICE_KEY, choice); } catch { /* storage unavailable */ }
  if (choice === 'no') {
    stopRecording();
    deleteCookies();
  }
  notify();
}

export function startRecording() {
  if (running || blocked || getChoice() !== 'yes') return;
  if (!CLARITY_PROJECT_ID || window.location.hostname !== new URL(SITE_URL).hostname) return;
  running = true;
  window.clarity = window.clarity || function clarity(...args) {
    (window.clarity.q = window.clarity.q || []).push(args);
  };
  // Statistics yes, Microsoft advertising no.
  window.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.clarity.ms/tag/${CLARITY_PROJECT_ID}`;
  document.head.appendChild(script);
}

// Stops for good until the next full page load. Safe to call at any time,
// including before Clarity has loaded or when it never ran.
export function stopRecording() {
  blocked = true;
  if (!running) return;
  running = false;
  window.clarity('stop');
}

function deleteCookies() {
  const { hostname } = window.location;
  CLARITY_COOKIES.forEach(name => {
    [`; domain=.${hostname}`, ''].forEach(domain => {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
    });
  });
}
