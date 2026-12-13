import { useEffect } from 'react';

const DEFAULT_TITLE = 'Aapsarha — Everyday Premium Jewelry';
const DEFAULT_DESCRIPTION =
  'Shop Aapsarha Jewelry — anti-tarnish, waterproof everyday premium jewelry.';
const DEFAULT_IMAGE = '/brand/hero-banner.webp';

function setMetaTag(selector, attrName, attrValue, content) {
  if (typeof document === 'undefined' || !content) return;
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/**
 * Updates document.title and standard/OpenGraph meta tags for the current route.
 */
export function usePageMeta({ title, description, image } = {}) {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const nextTitle = title || DEFAULT_TITLE;
    const nextDescription = description || DEFAULT_DESCRIPTION;
    const nextImage = image || DEFAULT_IMAGE;

    document.title = nextTitle;
    setMetaTag('meta[name="description"]', 'name', 'description', nextDescription);
    setMetaTag('meta[property="og:title"]', 'property', 'og:title', nextTitle);
    setMetaTag('meta[property="og:description"]', 'property', 'og:description', nextDescription);
    setMetaTag('meta[property="og:image"]', 'property', 'og:image', nextImage);
  }, [title, description, image]);
}

export default usePageMeta;
