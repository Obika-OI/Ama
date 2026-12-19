import React, { useEffect, useRef } from 'react';

interface AdSenseBannerProps {
  isPremium?: boolean;
  slotId?: string;
  adClient?: string;
  format?: 'auto' | 'horizontal' | 'rectangle';
  className?: string;
}

const PUBLIC_AD_PATH_PREFIXES = [
  '/',
  '/about',
  '/about-us',
  '/contact',
  '/privacy',
  '/terms',
  '/legal',
  '/blog',
  '/articles',
  '/user-manual',
  '/guide',
  '/manual',
  '/safety-guide',
  '/safety-guides',
  '/safety',
  '/food-safety',
];

function isOnPublicContentPath(): boolean {
  if (typeof window === 'undefined') return false;
  const rawPath = (window.location.pathname || '/').toLowerCase();
  let end = rawPath.length;
  while (end > 0 && rawPath.charCodeAt(end - 1) === 47) end--;
  const pathname = rawPath.slice(0, end) || '/';
  if (pathname === '/') return true;
  return PUBLIC_AD_PATH_PREFIXES.some(
    (prefix) => prefix !== '/' && (pathname === prefix || pathname.startsWith(`${prefix}/`))
  );
}

export const AdSenseBanner: React.FC<AdSenseBannerProps> = ({
  isPremium = false,
  slotId,
  adClient = 'ca-pub-5528750606185925',
  format = 'auto',
  className = ''
}) => {
  const adRef = useRef<HTMLDivElement>(null);
  const canRenderPublicAd = !isPremium && Boolean(slotId) && isOnPublicContentPath();

  useEffect(() => {
    if (!canRenderPublicAd) return;
    try {
      if (typeof window !== 'undefined' && (window as any).adsbygoogle) {
        ((window as any).adsbygoogle = (window as any).adsbygoogle || []).push({});
      }
    } catch {
      // Benign catch when running in development sandbox or with ad blockers
    }
  }, [canRenderPublicAd]);

  // Never display ads inside gated app views or when disabled
  if (!canRenderPublicAd) {
    return null;
  }

  return (
    <div className={`w-full overflow-hidden my-4 text-center ${className}`}>
      <div ref={adRef} className="w-full flex justify-center items-center">
        <ins
          className="adsbygoogle"
          style={{ display: 'block', width: '100%' }}
          data-ad-client={adClient}
          data-ad-slot={slotId}
          data-ad-format={format}
          data-full-width-responsive="true"
        />
      </div>
    </div>
  );
};
