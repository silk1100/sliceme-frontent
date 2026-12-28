// On every page change: update the tab title and search tags, count the view.
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { pageMeta } from '../lib/pages';
import { trackPageview } from '../lib/analytics';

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

export default function RouteEffects() {
  const { pathname } = useLocation();

  useEffect(() => {
    const { title, description, canonical } = pageMeta(pathname);
    document.title = title;
    setTag('meta[name="description"]', 'meta', description && { name: 'description', content: description });
    setTag('link[rel="canonical"]', 'link', canonical && { rel: 'canonical', href: canonical });
    setTag('meta[name="robots"]', 'meta', canonical ? null : { name: 'robots', content: 'noindex' });
    trackPageview(pathname);
  }, [pathname]);

  return null;
}
