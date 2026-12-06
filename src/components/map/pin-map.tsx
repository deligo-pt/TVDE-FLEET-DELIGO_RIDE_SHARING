"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { MapPin } from "lucide-react";
import { setWorkerUrl } from "maplibre-gl";
import Map, { Marker, NavigationControl, type MapRef } from "react-map-gl/maplibre";
import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import type { GeoPoint } from "@/types/common";

/**
 * One draggable pin (onboarding step 5: the head office). Click the map or
 * drag the pin to move it; `center` moves the camera (e.g. "find on map").
 * MapLibre + the free Carto basemap, as the admin. Only `lazy-map.tsx`
 * imports this file, so maplibre loads on demand.
 */
const STYLE = {
  light: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
} as const;

// The worker files are copied to /public/maplibre by scripts/copy-maplibre-worker.mjs.
setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

export type PinMapProps = {
  pin?: GeoPoint;
  /** Where the camera goes (and flies to when it changes). */
  center: GeoPoint;
  zoom?: number;
  onChange: (pin: GeoPoint) => void;
  label: string;
};

const round = (n: number) => Math.round(n * 1e6) / 1e6;

export default function PinMap({ pin, center, zoom = 13, onChange, label }: PinMapProps) {
  const { resolvedTheme } = useTheme();
  const ref = useRef<MapRef>(null);

  useEffect(() => {
    ref.current?.flyTo({ center: [center.lng, center.lat], zoom, duration: 600 });
  }, [center.lat, center.lng, zoom]);

  return (
    <Map
      ref={ref}
      initialViewState={{ longitude: center.lng, latitude: center.lat, zoom }}
      mapStyle={resolvedTheme === "dark" ? STYLE.dark : STYLE.light}
      scrollZoom={false}
      attributionControl={{ compact: true }}
      aria-label={label}
      style={{ width: "100%", height: "100%" }}
      cursor="crosshair"
      onClick={(e) => onChange({ lat: round(e.lngLat.lat), lng: round(e.lngLat.lng) })}
    >
      <NavigationControl showCompass={false} position="top-right" />
      {pin && (
        <Marker
          longitude={pin.lng}
          latitude={pin.lat}
          anchor="bottom"
          draggable
          onDragEnd={(e) => onChange({ lat: round(e.lngLat.lat), lng: round(e.lngLat.lng) })}
        >
          <MapPin
            aria-hidden
            className="size-9 fill-primary text-white drop-shadow-md"
            strokeWidth={1.5}
          />
        </Marker>
      )}
    </Map>
  );
}
