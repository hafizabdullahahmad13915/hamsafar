/**
 * HumSafar Geo, Nominatim Search, OSRM Routing & Dynamic Fare Service
 * Default center: Peshawar, KP (34.0151, 71.5249) — Scalable across all of Pakistan (countrycodes=pk)
 */

export type GeoPoint = {
  lat: number;
  lng: number;
  label: string;
  subtitle?: string;
};

export type RouteResult = {
  coordinates: [number, number][]; // Leaflet [lat, lng] tuples
  distanceKm: number;
  durationMin: number;
  isFallback: boolean;
};

export type FareVehicleKey = "mini" | "bike" | "ev" | "ac" | "parcel";

export type FareEstimate = {
  suggestedOffer: number;
  minFare: number;
  maxFare: number;
  rangeLabel: string;
};

export const PESHAWAR_CENTER: [number, number] = [34.0151, 71.5249];
export const DEFAULT_MAP_ZOOM = 13;

export const PESHAWAR_PRESETS: GeoPoint[] = [
  {
    lat: 33.9906,
    lng: 71.4416,
    label: "Hayatabad Phase 3, Peshawar",
    subtitle: "Hayatabad · Residential & Medical Hub",
  },
  {
    lat: 34.0321,
    lng: 71.5948,
    label: "City University / Dalazak Road, Peshawar",
    subtitle: "Dalazak Road · Campus Corridor",
  },
  {
    lat: 34.0086,
    lng: 71.4876,
    label: "University Road, Peshawar",
    subtitle: "University Town & Tehkal Main Spine",
  },
  {
    lat: 34.0001,
    lng: 71.5419,
    label: "Saddar Bazaar, Peshawar",
    subtitle: "Cantt · Commercial Center",
  },
  {
    lat: 34.0029,
    lng: 71.4718,
    label: "Board Bazar, Peshawar",
    subtitle: "University Road · Transit Hub",
  },
  {
    lat: 34.0385,
    lng: 71.5094,
    label: "Warsak Road, Peshawar",
    subtitle: "North Peshawar Residential Corridor",
  },
  {
    lat: 33.9802,
    lng: 71.5642,
    label: "Kabootar Chowk, Peshawar",
    subtitle: "Ring Road · Southern Interchange",
  },
  {
    lat: 34.0020,
    lng: 71.4235,
    label: "Karkhano Market, Peshawar",
    subtitle: "Hayatabad · Trade & Shopping Hub",
  },
];

export const DEFAULT_PICKUP_POINT: GeoPoint = PESHAWAR_PRESETS[0]; // Hayatabad Phase 3
export const DEFAULT_DROPOFF_POINT: GeoPoint = PESHAWAR_PRESETS[2]; // University Road

const EXTRA_KNOWN_POINTS: GeoPoint[] = [
  { lat: 33.9939, lng: 71.5146, label: "Bacha Khan International Airport, Peshawar" },
  { lat: 34.0151, lng: 71.5249, label: "Peshawar City Center" },
  { lat: 34.1986, lng: 72.0404, label: "Mardan, KP" },
  { lat: 34.1688, lng: 73.2215, label: "Abbottabad, KP" },
  { lat: 34.7717, lng: 72.3602, label: "Mingora, Swat" },
  { lat: 33.6844, lng: 73.0479, label: "Islamabad, Pakistan" },
  { lat: 31.5204, lng: 74.3587, label: "Lahore, Pakistan" },
  { lat: 24.8607, lng: 67.0011, label: "Karachi, Pakistan" },
  { lat: 30.1575, lng: 71.5249, label: "Multan, Pakistan" },
  { lat: 30.1798, lng: 66.9750, label: "Quetta, Pakistan" },
];

/**
 * Synchronously resolves a location label string to known coordinates when rendering
 * saved DB rides or when Nominatim is unavailable.
 */
export function resolveKnownPoint(locationText?: string | null, fallbackIndex = 0): GeoPoint {
  const cleaned = (locationText || "").trim().toLowerCase();
  if (cleaned) {
    const allKnown = [...PESHAWAR_PRESETS, ...EXTRA_KNOWN_POINTS];
    const match = allKnown.find((p) => {
      const shortName = p.label.split(",")[0].toLowerCase();
      const firstToken = shortName.split("/")[0].trim();
      return (
        cleaned.includes(shortName) ||
        shortName.includes(cleaned) ||
        cleaned.includes(firstToken)
      );
    });
    if (match) {
      return { ...match, label: locationText || match.label };
    }
  }
  const base = PESHAWAR_PRESETS[fallbackIndex % PESHAWAR_PRESETS.length];
  return {
    ...base,
    label: locationText?.trim() || base.label,
  };
}

/**
 * Exact spherical Haversine distance in kilometers.
 */
export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.max(0.3, Number((R * c).toFixed(2)));
}

/**
 * Builds an instant fallback straight-line route using Haversine distance.
 */
export function buildFallbackRoute(pickup: GeoPoint, dropoff: GeoPoint): RouteResult {
  const straightKm = haversineKm(pickup, dropoff);
  // Apply mild urban road multiplier (1.2x) for realistic time/fare estimate when OSRM is offline
  const estRoadKm = Number(Math.max(0.5, straightKm * 1.2).toFixed(1));
  const durationMin = Math.max(3, Math.round((estRoadKm / 26) * 60));
  return {
    coordinates: [
      [pickup.lat, pickup.lng],
      [dropoff.lat, dropoff.lng],
    ],
    distanceKm: estRoadKm,
    durationMin,
    isFallback: true,
  };
}

const routeCache = new Map<string, RouteResult>();

/**
 * Fetch actual road driving route from free OSRM public API.
 * Gracefully falls back to Haversine straight-line distance and dashed polyline on failure/timeout.
 */
export async function fetchRoadRoute(
  pickup: GeoPoint,
  dropoff: GeoPoint,
  externalSignal?: AbortSignal
): Promise<RouteResult> {
  const cacheKey = `${pickup.lat.toFixed(4)},${pickup.lng.toFixed(4)}->${dropoff.lat.toFixed(4)},${dropoff.lng.toFixed(4)}`;
  const cached = routeCache.get(cacheKey);
  if (cached) return cached;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 5500);

  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener("abort", onExternalAbort);

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${pickup.lng},${pickup.lat};${dropoff.lng},${dropoff.lat}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);

    const data = await res.json();
    const route = data?.routes?.[0];
    const coords: [number, number][] = (route?.geometry?.coordinates || []).map(
      ([lng, lat]: [number, number]) => [lat, lng]
    );

    if (!route || coords.length < 2) {
      throw new Error("OSRM returned empty geometry");
    }

    const result: RouteResult = {
      coordinates: coords,
      distanceKm: Math.max(0.3, Number((route.distance / 1000).toFixed(1))),
      durationMin: Math.max(2, Math.round(route.duration / 60)),
      isFallback: false,
    };
    routeCache.set(cacheKey, result);
    return result;
  } catch {
    return buildFallbackRoute(pickup, dropoff);
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}

/**
 * Search locations anywhere in Pakistan using free Nominatim geocoding API (countrycodes=pk).
 * Gracefully falls back to matching Peshawar presets if Nominatim is slow/unreachable.
 */
export async function searchPakistanLocations(
  query: string,
  externalSignal?: AbortSignal
): Promise<GeoPoint[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 5000);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener("abort", onExternalAbort);

  try {
    const params = new URLSearchParams({
      format: "json",
      countrycodes: "pk",
      limit: "6",
      addressdetails: "1",
      q: trimmed,
    });
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
      },
    });
    if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);

    const items: any[] = await res.json();
    const mapped: GeoPoint[] = items
      .filter((item) => item?.lat && item?.lon)
      .map((item) => {
        const display: string = item.display_name || trimmed;
        const parts = display.split(",").map((s: string) => s.trim());
        const shortLabel = parts.slice(0, 2).join(", ");
        const subtitle = parts.slice(2, 4).join(", ") || "Pakistan";
        return {
          lat: parseFloat(item.lat),
          lng: parseFloat(item.lon),
          label: shortLabel || display,
          subtitle,
        };
      });

    if (mapped.length > 0) return mapped;
  } catch {
    // Graceful fallback to local presets when offline/slow
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }

  const lower = trimmed.toLowerCase();
  return [...PESHAWAR_PRESETS, ...EXTRA_KNOWN_POINTS].filter(
    (p) =>
      p.label.toLowerCase().includes(lower) ||
      (p.subtitle || "").toLowerCase().includes(lower)
  );
}

/**
 * Reverse geocode a clicked map point anywhere in Pakistan using Nominatim,
 * falling back cleanly to formatted coordinates.
 */
export async function reverseGeocodePoint(lat: number, lng: number): Promise<GeoPoint> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`,
      { signal: controller.signal, headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error("Reverse geocode failed");
    const data = await res.json();
    const display: string = data?.display_name || "";
    if (display) {
      const parts = display.split(",").map((s: string) => s.trim());
      return {
        lat,
        lng,
        label: parts.slice(0, 2).join(", "),
        subtitle: parts.slice(2, 4).join(", "),
      };
    }
  } catch {
    // graceful fallback
  } finally {
    window.clearTimeout(timeoutId);
  }
  return {
    lat,
    lng,
    label: `Pinned (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    subtitle: "Pakistan Map Pin",
  };
}

const VEHICLE_RATES: Record<FareVehicleKey, { base: number; perKm: number; min: number }> = {
  bike: { base: 70, perKm: 22, min: 120 },
  parcel: { base: 120, perKm: 28, min: 180 },
  mini: { base: 150, perKm: 42, min: 220 },
  ev: { base: 180, perKm: 50, min: 280 },
  ac: { base: 220, perKm: 58, min: 320 },
};

function roundTo10(val: number): number {
  return Math.max(100, Math.round(val / 10) * 10);
}

/**
 * Dynamically calculates suggested PKR fare & fair range from real OSRM/Haversine distance.
 */
export function calculateDynamicFare(distanceKm: number, vehicleKey: FareVehicleKey): FareEstimate {
  const rate = VEHICLE_RATES[vehicleKey] || VEHICLE_RATES.mini;
  const km = Math.max(1, distanceKm);
  const raw = Math.max(rate.min, rate.base + km * rate.perKm);
  const suggestedOffer = roundTo10(raw);
  const minFare = roundTo10(suggestedOffer * 0.88);
  const maxFare = roundTo10(suggestedOffer * 1.15);
  return {
    suggestedOffer,
    minFare,
    maxFare,
    rangeLabel: `${minFare}–${maxFare}`,
  };
}
