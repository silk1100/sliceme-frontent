// On every page change: update the tab title and search tags, count the view,
// and start or end the visit recording.
import { useEffect, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { pageMeta } from '../lib/pages';
import { trackPageview } from '../lib/analytics';
import { getChoice, isRecordedPage, isRecording, startRecording, stopRecording, subscribe } from '../lib/recording';
import { useAuth } from '../hooks/useAuth';

// Set, create or remove one tag in <head>.
function setTag(selector, tag, attributes) {
  let el = document.head.querySelector(selector);
  if (!attributes) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement(tag);
    document.head.appendChild(el);
  }
  Object.entries(attributes).forEach(([key, value]) => el.setAttribute(key, value));
}

// While recording, a link to any other page loads it fresh instead of swapping it
// in, so sign-in pages open in a document Clarity was never part of. Stopping
// the click before React sees it leaves the browser to follow the link.
function leaveRecordedPages(event) {
  if (!isRecording()) return;
  const link = event.target.closest?.('a[href]');
  if (link && link.origin === window.location.origin && !isRecordedPage(link.pathname)) event.stopPropagation();
}

export default function RouteEffects() {
  const { pathname } = useLocation();
  const { session, loading } = useAuth();
  const choice = useSyncExternalStore(subscribe, getChoice);

  useEffect(() => {
    const { title, description, canonical } = pageMeta(pathname);
    document.title = title;
    setTag('meta[name="description"]', 'meta', description && { name: 'description', content: description });
    setTag('link[rel="canonical"]', 'link', canonical && { rel: 'canonical', href: canonical });
    setTag('meta[name="robots"]', 'meta', canonical ? null : { name: 'robots', content: 'noindex' });
    trackPageview(pathname);
  }, [pathname]);

  useEffect(() => {
    if (loading) return;
    if (session || !isRecordedPage(pathname)) {
      if (isRecording()) stopRecording(); // e.g. the Back button
    } else if (choice === 'yes') {
      startRecording();
    }
  }, [pathname, session, loading, choice]);

  useEffect(() => {
    document.addEventListener('click', leaveRecordedPages, true);
    return () => document.removeEventListener('click', leaveRecordedPages, true);
  }, []);

  return null;
}
