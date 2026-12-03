import { RouteStartPoint, RouteStop } from '../types';

export interface GeocodeSuggestion {
  id: string;
  displayName: string;
  shortLabel: string;
  lat: number;
  lng: number;
}

const URBAN_ROAD_FACTOR = 1.32;

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function estimatedRoadKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  return Number((haversineKm(lat1, lng1, lat2, lng2) * URBAN_ROAD_FACTOR).toFixed(2));
}

function formatNominatimAddress(item: {
  display_name?: string;
  address?: Record<string, string>;
}): { full: string; short: string } {
  const addr = item.address || {};
  const road =
    addr.road ||
    addr.pedestrian ||
    addr.footway ||
    addr.avenue ||
    addr.residential ||
    '';
  const houseNumber = addr.house_number ? `, ${addr.house_number}` : '';
  const suburb = addr.suburb || addr.neighbourhood || addr.quarter || '';
  const city =
    addr.city || addr.town || addr.village || addr.municipality || '';
  const state = addr.state_code || addr.state || '';

  const parts: string[] = [];
  if (road) parts.push(`${road}${houseNumber}`);
  if (suburb) parts.push(suburb);
  if (city) parts.push(state ? `${city} - ${state}` : city);

  const built = parts.join(', ');
  const fallback = item.display_name || 'Endereço localizado';
  const full = built || fallback;
  const short = road
    ? `${road}${houseNumber}${suburb ? ` · ${suburb}` : ''}`
    : fallback.split(',').slice(0, 2).join(', ');
  return { full, short };
}

export async function searchAddressSuggestions(
  query: string,
  biasLatLng?: { lat: number; lng: number } | null
): Promise<GeocodeSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  try {
    const params = new URLSearchParams({
      format: 'json',
      addressdetails: '1',
      countrycodes: 'br',
      limit: '6',
      q: trimmed,
    });
    if (biasLatLng) {
      const delta = 0.45;
      params.set(
        'viewbox',
        `${biasLatLng.lng - delta},${biasLatLng.lat + delta},${biasLatLng.lng + delta},${biasLatLng.lat - delta}`
      );
    }

    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      {
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'pt-BR,pt;q=0.9',
        },
      }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{
      place_id: number;
      lat: string;
      lon: string;
      display_name: string;
      address?: Record<string, string>;
    }>;

    return data.map((item) => {
      const { full, short } = formatNominatimAddress(item);
      return {
        id: String(item.place_id),
        displayName: full,
        shortLabel: short,
        lat: parseFloat(item.lat),
        lng: parseFloat(item.lon),
      };
    });
  } catch {
    return [];
  }
}

export async function reverseGeocode(
  lat: number,
  lng: number
): Promise<{ full: string; short: string }> {
  try {
    const params = new URLSearchParams({
      format: 'json',
      addressdetails: '1',
      lat: String(lat),
      lon: String(lng),
    });
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
      {
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'pt-BR,pt;q=0.9',
        },
      }
    );
    if (!res.ok) {
      return {
        full: `Minha localização (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        short: 'Localização Atual (GPS)',
      };
    }
    const data = await res.json();
    return formatNominatimAddress(data);
  } catch {
    return {
      full: `Minha localização (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      short: 'Localização Atual (GPS)',
    };
  }
}

/**
 * Nearest-neighbor optimization starting from startPoint (or first pending stop).
 * Completed stops stay in place at the top; pending stops are reordered for minimal travel.
 */
export function optimizeStopsNearestNeighbor(
  startPoint: RouteStartPoint | null,
  stops: RouteStop[]
): RouteStop[] {
  if (stops.length <= 1) return stops.slice();

  const completed = stops.filter((s) => s.completed);
  const pending = stops.filter((s) => !s.completed);
  if (pending.length <= 1) return [...completed, ...pending];

  let currentLat = startPoint
    ? startPoint.lat
    : completed.length > 0
    ? completed[completed.length - 1].lat
    : pending[0].lat;
  let currentLng = startPoint
    ? startPoint.lng
    : completed.length > 0
    ? completed[completed.length - 1].lng
    : pending[0].lng;

  // If no startPoint and no completed stops, keep first stop as anchor or pick nearest?
  // Starting from the first stop keeps user's anchor predictable if startPoint isn't set.
  const remaining = pending.slice();
  const ordered: RouteStop[] = [];

  if (!startPoint && completed.length === 0) {
    const first = remaining.shift()!;
    ordered.push(first);
    currentLat = first.lat;
    currentLng = first.lng;
  } else if (completed.length > 0) {
    currentLat = completed[completed.length - 1].lat;
    currentLng = completed[completed.length - 1].lng;
  }

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineKm(
        currentLat,
        currentLng,
        remaining[i].lat,
        remaining[i].lng
      );
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const chosen = remaining.splice(bestIdx, 1)[0];
    ordered.push(chosen);
    currentLat = chosen.lat;
    currentLng = chosen.lng;
  }

  return [...completed, ...ordered];
}

/**
 * Computes leg distances using OSRM driving route when reachable,
 * falling back seamlessly to Haversine * 1.32 road factor.
 */
export async function computeRouteLegsAndTotal(
  startPoint: RouteStartPoint | null,
  stops: RouteStop[]
): Promise<{
  stopsWithDistances: RouteStop[];
  totalKm: number;
  method: 'osrm' | 'haversine';
}> {
  if (stops.length === 0) {
    return { stopsWithDistances: [], totalKm: 0, method: 'haversine' };
  }

  const points: Array<{ lat: number; lng: number }> = [];
  if (startPoint) {
    points.push({ lat: startPoint.lat, lng: startPoint.lng });
  }
  stops.forEach((s) => points.push({ lat: s.lat, lng: s.lng }));

  // Try OSRM road-network distances if >= 2 points
  if (points.length >= 2 && points.length <= 25) {
    try {
      const coordsStr = points.map((p) => `${p.lng},${p.lat}`).join(';');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(
        `https://router.project-osrm.org/route/v1/driving/${coordsStr}?overview=false`,
        { signal: controller.signal }
      );
      clearTimeout(timeout);

      if (res.ok) {
        const data = (await res.json()) as {
          code?: string;
          routes?: Array<{
            distance: number;
            legs: Array<{ distance: number }>;
          }>;
        };
        const route = data.routes?.[0];
        if (data.code === 'Ok' && route && Array.isArray(route.legs)) {
          const updated = stops.map((stop, idx) => {
            const legIndex = startPoint ? idx : idx - 1;
            const legMeters =
              legIndex >= 0 && route.legs[legIndex]
                ? route.legs[legIndex].distance
                : 0;
            return {
              ...stop,
              distanceFromPrevKm: Number((legMeters / 1000).toFixed(2)),
            };
          });
          const totalKm = Number((route.distance / 1000).toFixed(2));
          return { stopsWithDistances: updated, totalKm, method: 'osrm' };
        }
      }
    } catch {
      // Fall back to Haversine road estimate cleanly
    }
  }

  let totalKm = 0;
  const updated = stops.map((stop, idx) => {
    let dist = 0;
    if (idx === 0) {
      if (startPoint) {
        dist = estimatedRoadKm(startPoint.lat, startPoint.lng, stop.lat, stop.lng);
      }
    } else {
      const prev = stops[idx - 1];
      dist = estimatedRoadKm(prev.lat, prev.lng, stop.lat, stop.lng);
    }
    totalKm += dist;
    return {
      ...stop,
      distanceFromPrevKm: dist,
    };
  });

  return {
    stopsWithDistances: updated,
    totalKm: Number(totalKm.toFixed(2)),
    method: 'haversine',
  };
}

export function buildGoogleMapsSingleStopUrl(
  startPoint: RouteStartPoint | null,
  stop: RouteStop
): string {
  const params = new URLSearchParams({
    api: '1',
    destination: `${stop.lat},${stop.lng}`,
    travelmode: 'driving',
  });
  if (startPoint) {
    params.set('origin', `${startPoint.lat},${startPoint.lng}`);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function buildGoogleMapsFullRouteUrl(
  startPoint: RouteStartPoint | null,
  stops: RouteStop[]
): string | null {
  const activeStops = stops.filter((s) => !s.completed);
  const targetList = activeStops.length > 0 ? activeStops : stops;
  if (targetList.length === 0) return null;

  const destination = targetList[targetList.length - 1];
  const params = new URLSearchParams({
    api: '1',
    destination: `${destination.lat},${destination.lng}`,
    travelmode: 'driving',
  });

  if (startPoint) {
    params.set('origin', `${startPoint.lat},${startPoint.lng}`);
    if (targetList.length > 1) {
      const waypoints = targetList
        .slice(0, -1)
        .map((s) => `${s.lat},${s.lng}`)
        .join('|');
      params.set('waypoints', waypoints);
    }
  } else if (targetList.length > 1) {
    const origin = targetList[0];
    params.set('origin', `${origin.lat},${origin.lng}`);
    if (targetList.length > 2) {
      const waypoints = targetList
        .slice(1, -1)
        .map((s) => `${s.lat},${s.lng}`)
        .join('|');
      params.set('waypoints', waypoints);
    }
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
