import { apiFetch } from './apiClient';
import { reverseGeocodeCoords } from './googleMaps';

export interface ResolvableGlobalLocation {
  name: string;
  lat: number;
  lng: number;
  country: string;
  currency: string;
  currencyCode?: string;
  stateOrRegion?: string;
  flag?: string;
}

export async function fetchLocationRealitiesData(loc: ResolvableGlobalLocation): Promise<any | null> {
  const res = await apiFetch('/api/ai/location-realities', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      locationName: loc.name,
      lat: loc.lat,
      lng: loc.lng,
      country: loc.country,
    }),
  });
  if (!res.ok) return null;
  return res.json();
}

export async function resolveCoordsToGlobalLocation<T extends ResolvableGlobalLocation>(
  lat: number,
  lng: number,
  apiKey: string,
  popularLocations: T[],
  defaultCountry = 'Global'
): Promise<T> {
  let closest = popularLocations[0];
  let minDist = Infinity;
  for (const preset of popularLocations) {
    const d = Math.pow(preset.lat - lat, 2) + Math.pow(preset.lng - lng, 2);
    if (d < minDist) {
      minDist = d;
      closest = preset;
    }
  }

  const fromPreset = (): T => ({
    ...closest,
    name: closest.name,
    lat,
    lng,
    country: closest.country,
    currency: closest.currency,
    currencyCode: closest.currencyCode || 'USD',
    flag: closest.flag || '📍',
  });

  if (minDist < 0.2) {
    return fromPreset();
  }

  try {
    const resolved = await reverseGeocodeCoords(lat, lng, apiKey);
    if (resolved) {
      return {
        ...closest,
        name: resolved.name,
        lat,
        lng,
        country: resolved.country || defaultCountry,
        currency: resolved.currency,
        currencyCode: resolved.currencyCode || 'USD',
        flag: resolved.flag || '📍',
      };
    }
  } catch (err) {
    console.warn('Reverse geocode fallback to closest preset:', err);
  }

  return fromPreset();
}
