import { useEffect } from 'react';

interface SEOTagsOptions {
  title: string;
  description: string;
  robots?: string;
  canonicalUrl?: string;
  ogType?: 'website' | 'article';
  ogTitle?: string;
  ogDescription?: string;
  publishedTime?: string;
  author?: string;
  jsonLd?: Record<string, any>;
}

const CANONICAL_ORIGIN = 'https://amababycare.com';

export function resolvePublicOrigin(): string {
  if (typeof window === 'undefined') return CANONICAL_ORIGIN;
  const host = window.location.hostname.toLowerCase();
  if (!host || host === 'localhost' || host === '127.0.0.1' || host.startsWith('ais-pre-') || host.startsWith('ais-dev-')) {
    return CANONICAL_ORIGIN;
  }
  return window.location.origin;
}

export function buildCanonicalUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${resolvePublicOrigin()}${cleanPath}`;
}

export function useSEO({
  title,
  description,
  robots = 'index, follow',
  canonicalUrl,
  ogType = 'article',
  ogTitle,
  ogDescription,
  publishedTime,
  author = 'Ama Baby',
  jsonLd
}: SEOTagsOptions) {
  useEffect(() => {
    document.title = title;

    const getOrCreateMeta = (attrName: string, attrValue: string): HTMLMetaElement => {
      let element = document.querySelector(`meta[${attrName}="${attrValue}"]`) as HTMLMetaElement;
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attrName, attrValue);
        document.head.appendChild(element);
      }
      return element;
    };

    const metaDesc = getOrCreateMeta('name', 'description');
    metaDesc.setAttribute('content', description);

    const metaRobots = getOrCreateMeta('name', 'robots');
    metaRobots.setAttribute('content', robots);

    const currentUrl = (canonicalUrl || `${resolvePublicOrigin()}${window.location.pathname}`).split('#')[0];
    let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement;
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', currentUrl);

    const ogSiteNameMeta = getOrCreateMeta('property', 'og:site_name');
    ogSiteNameMeta.setAttribute('content', 'Ama Baby');

    const ogTypeMeta = getOrCreateMeta('property', 'og:type');
    ogTypeMeta.setAttribute('content', ogType);

    const ogTitleMeta = getOrCreateMeta('property', 'og:title');
    ogTitleMeta.setAttribute('content', ogTitle || title);

    const ogDescMeta = getOrCreateMeta('property', 'og:description');
    ogDescMeta.setAttribute('content', ogDescription || description);

    const ogUrlMeta = getOrCreateMeta('property', 'og:url');
    ogUrlMeta.setAttribute('content', currentUrl);

    if (ogType === 'article') {
      if (publishedTime) {
        const publishedTimeMeta = getOrCreateMeta('property', 'article:published_time');
        publishedTimeMeta.setAttribute('content', publishedTime);
      }
      const authorMeta = getOrCreateMeta('property', 'article:author');
      authorMeta.setAttribute('content', author);
    }

    const twitterCardMeta = getOrCreateMeta('name', 'twitter:card');
    twitterCardMeta.setAttribute('content', 'summary_large_image');

    const twitterTitleMeta = getOrCreateMeta('name', 'twitter:title');
    twitterTitleMeta.setAttribute('content', ogTitle || title);

    const twitterDescMeta = getOrCreateMeta('name', 'twitter:description');
    twitterDescMeta.setAttribute('content', ogDescription || description);

    if (jsonLd) {
      let scriptEl = document.getElementById('dynamic-route-jsonld') as HTMLScriptElement | null;
      if (!scriptEl) {
        scriptEl = document.createElement('script');
        scriptEl.id = 'dynamic-route-jsonld';
        scriptEl.type = 'application/ld+json';
        document.head.appendChild(scriptEl);
      }
      scriptEl.textContent = JSON.stringify(jsonLd);
    }
  }, [title, description, robots, canonicalUrl, ogType, ogTitle, ogDescription, publishedTime, author, jsonLd]);
}
