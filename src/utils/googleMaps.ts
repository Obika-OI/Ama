import type { GlobalLocation } from '../components/GlobalLocationPickerModal';

export const loadGoogleMapsScript = (apiKey: string): Promise<void> => {
  return new Promise((resolve, reject) => {
    if (typeof window !== 'undefined' && (window as any).google?.maps) {
      resolve();
      return;
    }
    const existingScript = document.getElementById('google-maps-js-sdk');
    if (existingScript) {
      if ((window as any).google?.maps) {
        resolve();
      } else {
        existingScript.addEventListener('load', () => resolve());
        existingScript.addEventListener('error', () => reject(new Error('Failed to load Google Maps script.')));
      }
      return;
    }
    const script = document.createElement('script');
    script.id = 'google-maps-js-sdk';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google Maps script.'));
    document.head.appendChild(script);
  });
};

function deriveCurrencyAndFlag(countryName: string, useGlobeDefault = false): {
  currency: string;
  currencyCode: string;
  flag: string;
} {
  const lower = countryName.toLowerCase();
  if (lower.includes('nigeria')) {
    return { currency: '₦', currencyCode: 'NGN', flag: '🇳🇬' };
  }
  if (lower.includes('ghana')) {
    return { currency: 'GH₵', currencyCode: 'GHS', flag: '🇬🇭' };
  }
  if (lower.includes('kenya')) {
    return { currency: 'KSh', currencyCode: 'KES', flag: '🇰🇪' };
  }
  if (lower.includes('united kingdom') || lower === 'uk' || lower.includes('britain')) {
    return { currency: '£', currencyCode: 'GBP', flag: '🇬🇧' };
  }
  if (lower.includes('united states') || lower.includes('usa')) {
    return { currency: '$', currencyCode: 'USD', flag: '🇺🇸' };
  }
  return { currency: '$', currencyCode: 'USD', flag: useGlobeDefault ? '🌍' : '📍' };
}

function mapGeocodeResultToLocation(
  result: any,
  overrideCoords?: { lat: number; lng: number },
  useGlobeDefault = false
): GlobalLocation {
  const addressComp = Array.isArray(result?.address_components) ? result.address_components : [];
  let city = '';
  let country = '';
  for (const comp of addressComp) {
    const types = Array.isArray(comp?.types) ? comp.types : [];
    if (types.includes('locality') || types.includes('administrative_area_level_2')) {
      city = comp.long_name || city;
    }
    if (types.includes('country')) {
      country = comp.long_name || country;
    }
  }
  const formatted = typeof result?.formatted_address === 'string' ? result.formatted_address : '';
  const locName = city
    ? `${city}, ${country}`.replace(/,\s*$/, '')
    : formatted.split(',').slice(-2).join(', ').trim() || formatted;
  const resolvedCountry = country || 'Global';
  const meta = deriveCurrencyAndFlag(resolvedCountry, useGlobeDefault);

  return {
    name: locName || 'Grounded Market City',
    lat: overrideCoords?.lat ?? Number(result?.geometry?.location?.lat || 0),
    lng: overrideCoords?.lng ?? Number(result?.geometry?.location?.lng || 0),
    country: resolvedCountry,
    currency: meta.currency,
    currencyCode: meta.currencyCode,
    flag: meta.flag
  };
}

export async function geocodeAddressList(query: string, apiKey: string): Promise<GlobalLocation[]> {
  if (!apiKey || !query.trim()) return [];
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.searchParams.set('address', query.trim().slice(0, 200));
  url.searchParams.set('key', apiKey.trim());
  const res = await fetch(url.toString(), { credentials: 'omit' });
  if (!res.ok) return [];
  const data = await res.json();
  if (!Array.isArray(data?.results)) return [];
  return data.results.map((r: any) => mapGeocodeResultToLocation(r, undefined, true));
}

export async function reverseGeocodeCoords(
  lat: number,
  lng: number,
  apiKey: string
): Promise<GlobalLocation | null> {
  if (!apiKey || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const clampedLat = Math.max(-90, Math.min(90, lat));
  const clampedLng = Math.max(-180, Math.min(180, lng));
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.searchParams.set('latlng', `${clampedLat},${clampedLng}`);
  url.searchParams.set('key', apiKey.trim());
  const res = await fetch(url.toString(), { credentials: 'omit' });
  if (!res.ok) return null;
  const data = await res.json();
  if (!Array.isArray(data?.results) || !data.results[0]) return null;
  return mapGeocodeResultToLocation(data.results[0], { lat: clampedLat, lng: clampedLng }, false);
}
