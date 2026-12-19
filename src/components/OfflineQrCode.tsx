import React, { useMemo } from 'react';
import { renderQrDataUrl } from '../utils/qrCodeGenerator';

interface OfflineQrCodeProps {
  value: string;
  size?: number;
  className?: string;
  alt?: string;
}

/**
 * Generates a QR code entirely inside the browser (offline-first, zero external dependencies).
 * Prevents Care Village invite links and `#k=` encryption keys from ever
 * being sent to third-party image APIs such as api.qrserver.com.
 */
export const OfflineQrCode: React.FC<OfflineQrCodeProps> = ({
  value,
  size = 192,
  className = '',
  alt = 'Care Village invite QR code',
}) => {
  const { dataUrl, hasError } = useMemo(() => {
    if (!value || !value.trim()) {
      return { dataUrl: '', hasError: false };
    }
    try {
      const url = renderQrDataUrl(value, {
        size,
        margin: 1,
        dark: '#26231F',
        light: '#FFFFFF',
      });
      return { dataUrl: url, hasError: false };
    } catch {
      return { dataUrl: '', hasError: true };
    }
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

  if (hasError || !dataUrl) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 text-center p-3 ${className}`}
        style={{ width: size, height: size }}
      >
        Could not render QR code. Please copy the invite link instead.
      </div>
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
