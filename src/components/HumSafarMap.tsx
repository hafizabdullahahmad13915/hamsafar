import { useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import {
  DEFAULT_MAP_ZOOM,
  GeoPoint,
  PESHAWAR_CENTER,
  RouteResult,
} from "../services/geo";

function createPinIcon(kind: "pickup" | "dropoff" | "driver" | "sos" | "hub", labelText?: string) {
  if (kind === "pickup") {
    return L.divIcon({
      className: "hs-leaflet-icon-wrapper",
      html: `<div class="hs-pin hs-pin-pickup"><span>A</span></div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
  }
  if (kind === "dropoff") {
    return L.divIcon({
      className: "hs-leaflet-icon-wrapper",
      html: `<div class="hs-pin hs-pin-dropoff"><span>B</span></div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
  }
  if (kind === "driver") {
    return L.divIcon({
      className: "hs-leaflet-icon-wrapper",
      html: `<div class="hs-pin hs-pin-driver" title="Live Driver"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 16 1.5-6h11l1.5 6"/><path d="M3 16h18v4h-3v-2H6v2H3v-4ZM8 13h8"/></svg></div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });
  }
  if (kind === "sos") {
    return L.divIcon({
      className: "hs-leaflet-icon-wrapper",
      html: `<div class="hs-pin hs-pin-sos"><span>SOS</span></div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });
  }
  return L.divIcon({
    className: "hs-leaflet-icon-wrapper",
    html: `<div class="hs-pin hs-pin-hub"><span>${labelText || "HS"}</span></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function MapViewportController({
  pickup,
  dropoff,
  routeCoords,
}: {
  pickup?: GeoPoint | null;
  dropoff?: GeoPoint | null;
  routeCoords?: [number, number][];
}) {
  const map = useMap();

  useEffect(() => {
    const t = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);
    return () => window.clearTimeout(t);
  }, [map]);

  useEffect(() => {
    const pts: [number, number][] = [];
    if (routeCoords && routeCoords.length >= 2) {
      pts.push(...routeCoords);
    } else {
      if (pickup) pts.push([pickup.lat, pickup.lng]);
      if (dropoff) pts.push([dropoff.lat, dropoff.lng]);
    }

    if (pts.length >= 2) {
      const bounds = L.latLngBounds(pts);
      map.fitBounds(bounds, { padding: [46, 46], maxZoom: 15, animate: true });
    } else if (pts.length === 1) {
      map.setView(pts[0], 14, { animate: true });
    } else {
      map.setView(PESHAWAR_CENTER, DEFAULT_MAP_ZOOM, { animate: false });
    }
  }, [map, pickup?.lat, pickup?.lng, dropoff?.lat, dropoff?.lng, routeCoords]);

  return null;
}

function MapClickListener({ onMapClick }: { onMapClick?: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onMapClick?.(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

export type ExtraMapMarker = {
  id: string | number;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  kind?: "hub" | "sos" | "driver";
};

export interface HumSafarMapProps {
  pickup?: GeoPoint | null;
  dropoff?: GeoPoint | null;
  route?: RouteResult | null;
  animateDriver?: boolean;
  driverMode?: boolean;
  label?: string;
  onMapClick?: (lat: number, lng: number) => void;
  extraMarkers?: ExtraMapMarker[];
}

export default function HumSafarMap({
  pickup,
  dropoff,
  route,
  animateDriver = false,
  driverMode = false,
  label,
  onMapClick,
  extraMarkers = [],
}: HumSafarMapProps) {
  const routeCoords = useMemo<[number, number][]>(() => {
    if (route?.coordinates && route.coordinates.length >= 2) {
      return route.coordinates;
    }
    if (pickup && dropoff) {
      return [
        [pickup.lat, pickup.lng],
        [dropoff.lat, dropoff.lng],
      ];
    }
    return [];
  }, [route, pickup?.lat, pickup?.lng, dropoff?.lat, dropoff?.lng]);

  // Smooth animated driver position along the polyline when ACCEPTED / ONGOING
  const [driverProgress, setDriverProgress] = useState(0);

  useEffect(() => {
    if (!animateDriver || routeCoords.length < 2) {
      setDriverProgress(0);
      return;
    }
    setDriverProgress(0);
    const interval = window.setInterval(() => {
      setDriverProgress((prev) => (prev >= 1 ? 0.05 : Number((prev + 0.015).toFixed(4))));
    }, 260);
    return () => window.clearInterval(interval);
  }, [animateDriver, routeCoords.length]);

  const driverPosition = useMemo<[number, number] | null>(() => {
    if (routeCoords.length >= 2 && (animateDriver || driverMode)) {
      if (!animateDriver) {
        // Static nearby driver near pickup when browsing/idle in driver mode
        const [pLat, pLng] = routeCoords[0];
        return [pLat + 0.004, pLng + 0.005];
      }
      const totalSegments = routeCoords.length - 1;
      const scaled = Math.min(totalSegments, Math.max(0, driverProgress * totalSegments));
      const segIdx = Math.min(totalSegments - 1, Math.floor(scaled));
      const localT = scaled - segIdx;
      const [lat1, lng1] = routeCoords[segIdx];
      const [lat2, lng2] = routeCoords[segIdx + 1];
      return [lat1 + (lat2 - lat1) * localT, lng1 + (lng2 - lng1) * localT];
    }
    if (driverMode) {
      return PESHAWAR_CENTER;
    }
    return null;
  }, [routeCoords, animateDriver, driverMode, driverProgress]);

  const pickupIcon = useMemo(() => createPinIcon("pickup"), []);
  const dropoffIcon = useMemo(() => createPinIcon("dropoff"), []);
  const driverIcon = useMemo(() => createPinIcon("driver"), []);

  const pillText =
    label ||
    (route
      ? `${route.distanceKm.toFixed(1)} km · ~${route.durationMin} min${route.isFallback ? " (Est.)" : ""}`
      : undefined);

  return (
    <div className="hs-leaflet-map-root">
      <MapContainer
        center={pickup ? [pickup.lat, pickup.lng] : PESHAWAR_CENTER}
        zoom={DEFAULT_MAP_ZOOM}
        scrollWheelZoom={true}
        zoomControl={false}
        style={{ width: "100%", height: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapViewportController pickup={pickup} dropoff={dropoff} routeCoords={routeCoords} />
        {onMapClick && <MapClickListener onMapClick={onMapClick} />}

        {routeCoords.length >= 2 && (
          <Polyline
            positions={routeCoords}
            pathOptions={{
              color: "#0f8a5f",
              weight: route?.isFallback ? 4 : 5,
              opacity: 0.92,
              dashArray: route?.isFallback ? "9 8" : undefined,
            }}
          />
        )}

        {pickup && (
          <Marker position={[pickup.lat, pickup.lng]} icon={pickupIcon}>
            <Popup>
              <strong>Pickup (A)</strong>
              <br />
              {pickup.label}
            </Popup>
          </Marker>
        )}

        {dropoff && (
          <Marker position={[dropoff.lat, dropoff.lng]} icon={dropoffIcon}>
            <Popup>
              <strong>Drop-off (B)</strong>
              <br />
              {dropoff.label}
            </Popup>
          </Marker>
        )}

        {driverPosition && (
          <Marker position={driverPosition} icon={driverIcon}>
            <Popup>
              <strong>{animateDriver ? "HumSafar Driver (Live)" : "Your Location (Peshawar)"}</strong>
              <br />
              {animateDriver ? "Moving along active route" : "Online & ready for requests"}
            </Popup>
          </Marker>
        )}

        {extraMarkers.map((m) => (
          <Marker
            key={m.id}
            position={[m.lat, m.lng]}
            icon={createPinIcon(m.kind || "hub", m.kind === "sos" ? "SOS" : undefined)}
          >
            <Popup>
              <strong>{m.title}</strong>
              {m.subtitle && (
                <>
                  <br />
                  {m.subtitle}
                </>
              )}
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {pillText && (
        <div className="hs-map-floating-pill">
          <span className="hs-map-live-dot" />
          <span>{pillText}</span>
        </div>
      )}
    </div>
  );
}
