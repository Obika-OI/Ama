import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface OfflineQrCodeProps {
  value: string;
  size?: number;
  className?: string;
  alt?: string;
}

/**
 * Generates a QR code entirely inside the browser (offline-first).
 * Prevents Care Village invite links and `#k=` encryption keys from ever
 * being sent to third-party image APIs such as api.qrserver.com.
 */
export const OfflineQrCode: React.FC<OfflineQrCodeProps> = ({
  value,
  size = 192,
  className = '',
  alt = 'Care Village invite QR code',
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (!value || !value.trim()) {
      setDataUrl('');
      setHasError(false);
      return;
    }

    QRCode.toDataURL(value, {
      width: size,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#26231F',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) {
          setDataUrl(url);
          setHasError(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDataUrl('');
          setHasError(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!value || !value.trim()) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl bg-stone-100 text-xs text-stone-500 text-center p-3 ${className}`}
        style={{ width: size, height: size }}
      >
        Invite link unavailable
      </div>
    );
  }

  if (hasError) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 text-center p-3 ${className}`}
        style={{ width: size, height: size }}
      >
        Could not render QR code. Please copy the invite link instead.
      </div>
    );
  }

  if (!dataUrl) {
    return (
      <div
        className={`animate-pulse rounded-xl bg-stone-100 ${className}`}
        style={{ width: size, height: size }}
        aria-label="Generating QR code"
      />
    );
  }

  return (
    <img
      src={dataUrl}
      width={size}
      height={size}
      alt={alt}
      className={`rounded-xl object-contain ${className}`}
    />
  );
};
