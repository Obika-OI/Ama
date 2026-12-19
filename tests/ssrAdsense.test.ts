import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ADSENSE_CLIENT_ID,
  matchPublicContentRoute,
  renderPublicOrGatedHtml,
} from '../server/ssrPublicPages';

const templatePath = path.resolve(process.cwd(), 'index.html');
const templateHtml = fs.readFileSync(templatePath, 'utf-8');
const ORIGIN = 'https://amababycare.com';

function extractTitle(html: string): string {
  const match = html.match(/<title>([\s\S]*?)<\/title>/i);
  return match ? match[1].trim() : '';
}

function extractRobots(html: string): string {
  const match = html.match(/<meta\s+name="robots"\s+content="([^"]*)"/i);
  return match ? match[1].trim() : '';
}

test('global index.html keeps AdSense placeholder rather than unconditionally injecting AdSense tags', () => {
  assert.ok(templateHtml.includes('<!-- __ADSENSE_HEAD__ -->'));
  assert.equal(templateHtml.includes('pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'), false);
  assert.equal(templateHtml.includes('name="google-adsense-account"'), false);
});

test('all public content routes render full SSR HTML, AdSense tags, and indexable robots meta', () => {
  const publicRoutes = [
    '/',
    '/about',
    '/about-us',
    '/contact',
    '/privacy',
    '/terms',
    '/blog',
    '/blog/newborn-sleep-wake-windows-decoded',
    '/user-manual',
    '/safety-guide',
    '/safety-guides',
  ];

  for (const route of publicRoutes) {
    assert.ok(matchPublicContentRoute(route), `Expected ${route} to match a public content route`);
    const result = renderPublicOrGatedHtml({
      templateHtml,
      reqPath: route,
      origin: ORIGIN,
    });
    assert.equal(result.isPublicContentPage, true, `Expected ${route} to be marked public`);
    assert.equal(result.html.includes('<div id="root"></div>'), false, `Expected SSR body on ${route}`);
    assert.ok(result.html.includes(`content="${ADSENSE_CLIENT_ID}"`), `Expected AdSense meta on ${route}`);
    assert.ok(
      result.html.includes(`adsbygoogle.js?client=${ADSENSE_CLIENT_ID}`),
      `Expected AdSense script on ${route}`
    );
    assert.ok(extractRobots(result.html).includes('index, follow'), `Expected indexable robots on ${route}`);
    assert.ok(result.html.includes('href="/privacy"'), `Expected Privacy Policy footer link on ${route}`);
    assert.ok(result.html.includes('href="/terms"'), `Expected Terms of Service footer link on ${route}`);
    assert.ok(result.html.includes('href="/contact"'), `Expected Contact Us footer link on ${route}`);
    assert.ok(result.html.includes('href="/about"'), `Expected About Us footer link on ${route}`);
  }
});

test('/about and /about-us include engineering team, maternal-pediatric team, St Paul\'s Catholic Hospital, and Oyigbo address', () => {
  const aboutResult = renderPublicOrGatedHtml({
    templateHtml,
    reqPath: '/about-us',
    origin: ORIGIN,
  });
  assert.ok(aboutResult.html.includes('Software Engineering'));
  assert.ok(aboutResult.html.includes('B.Eng.'));
  assert.ok(aboutResult.html.includes("St Paul's Catholic Hospital") || aboutResult.html.includes('St Paul&#39;s Catholic Hospital'));
  assert.ok(aboutResult.html.includes('Oyigbo, Rivers State, Nigeria'));
  assert.ok(aboutResult.html.includes('href="https://amababycare.com/about"'));
});

test('/contact includes Oyigbo, Rivers State, Nigeria physical address and St Paul\'s Catholic Hospital collaborator details', () => {
  const contactResult = renderPublicOrGatedHtml({
    templateHtml,
    reqPath: '/contact',
    origin: ORIGIN,
  });
  assert.ok(contactResult.html.includes('Oyigbo, Rivers State, Nigeria'));
  assert.ok(contactResult.html.includes("St Paul's Catholic Hospital") || contactResult.html.includes('St Paul&#39;s Catholic Hospital'));
  assert.ok(contactResult.html.includes('support@amababy.care'));
});

test('/privacy and /terms explicitly document AdSense opt-outs, NDPA 2023 / NDPR, GDPR, Zero AI Training, and strict feature-specific non-medical disclaimers', () => {
  const privacyResult = renderPublicOrGatedHtml({
    templateHtml,
    reqPath: '/privacy',
    origin: ORIGIN,
  });
  assert.ok(privacyResult.html.includes('Google AdSense'));
  assert.ok(privacyResult.html.includes('DoubleClick cookie'));
  assert.ok(privacyResult.html.includes('https://www.google.com/settings/ads'));
  assert.ok(privacyResult.html.includes('https://www.aboutads.info/choices/'));
  assert.ok(privacyResult.html.includes('NDPA 2023'));
  assert.ok(privacyResult.html.includes('GDPR'));
  assert.ok(privacyResult.html.includes('Zero AI Model Training'));
  assert.ok(privacyResult.html.includes('AES-256-GCM'));

  const termsResult = renderPublicOrGatedHtml({
    templateHtml,
    reqPath: '/terms',
    origin: ORIGIN,
  });
  assert.ok(termsResult.html.includes('Acoustic Cry Analysis'));
  assert.ok(termsResult.html.includes('Stool &amp; Diaper Photo Checks') || termsResult.html.includes('Stool & Diaper Photo Checks'));
  assert.ok(termsResult.html.includes('Meal Plans &amp; Allergen Tracking') || termsResult.html.includes('Meal Plans & Allergen Tracking'));
  assert.ok(termsResult.html.includes('Pediatric Growth Projections'));
  assert.ok(termsResult.html.includes('Live Baby Monitor Video &amp; Audio') || termsResult.html.includes('Live Baby Monitor Video & Audio'));
  assert.ok(termsResult.html.includes('NAFDAC'));
  assert.ok(termsResult.html.includes('EU MDR'));
});

test('gated app workspace and admin routes exclude AdSense tags and emit noindex, nofollow', () => {
  const gatedRoutes = [
    '/dashboard',
    '/home',
    '/admin',
    '/admin-studio',
    '/monitor',
    '/journal',
    '/feeding',
    '/sleep',
    '/settings',
  ];

  for (const route of gatedRoutes) {
    assert.equal(matchPublicContentRoute(route), null, `Expected ${route} NOT to match public route`);
    const result = renderPublicOrGatedHtml({
      templateHtml,
      reqPath: route,
      origin: ORIGIN,
    });
    assert.equal(result.isPublicContentPage, false, `Expected ${route} to be gated`);
    assert.equal(result.html.includes('pagead2.googlesyndication.com'), false, `AdSense script leaked onto ${route}`);
    assert.equal(result.html.includes('google-adsense-account'), false, `AdSense meta leaked onto ${route}`);
    assert.equal(extractRobots(result.html), 'noindex, nofollow', `Expected noindex, nofollow on ${route}`);
  }
});

test('subpages (/about-us, /blog, /dashboard, /privacy, /terms, /admin-studio) have distinct non-generic <title> tags', () => {
  const paths = ['/', '/about-us', '/blog', '/dashboard', '/privacy', '/terms', '/admin-studio', '/contact'];
  const titles = paths.map((p) =>
    extractTitle(
      renderPublicOrGatedHtml({
        templateHtml,
        reqPath: p,
        origin: ORIGIN,
      }).html
    )
  );
  assert.equal(new Set(titles).size, paths.length, `Expected unique titles, got: ${JSON.stringify(titles)}`);
  for (const t of titles) {
    assert.equal(t.includes('Pan-African Learning & Organization Management Platform'), false);
    assert.ok(t.length > 8);
  }
});

test('SuperAdminStudio initial signin screen removes the Google account login button while retaining password signin', () => {
  const studioSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SuperAdminStudio.tsx'),
    'utf-8'
  );
  assert.equal(studioSource.includes('Sign in with Super Admin Google Account'), false);
  assert.ok(studioSource.includes('Unlock Studio'));
  assert.ok(studioSource.includes('Enter Super Admin Password'));
});
