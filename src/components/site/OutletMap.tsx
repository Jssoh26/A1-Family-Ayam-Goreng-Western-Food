"use client";
import { useEffect, useRef, useState } from "react";
import { track } from "./analytics";

interface Pin { id: string; name: string; lat: number; lng: number; directionsUrl: string }

declare global {
  interface Window { google?: any; __a1MapsReady?: () => void } // eslint-disable-line @typescript-eslint/no-explicit-any
}

/**
 * Interactive Google Map with a pin per outlet. Only loads when a browser
 * Maps key (referrer-restricted, NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) is set
 * and at least one outlet has verified coordinates.
 */
export function OutletMap({ pins, apiKey }: { pins: Pin[]; apiKey: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!apiKey || !pins.length || !ref.current) return;
    const init = () => {
      const g = window.google;
      if (!g?.maps || !ref.current) return;
      const map = new g.maps.Map(ref.current, { center: { lat: pins[0].lat, lng: pins[0].lng }, zoom: 15, mapTypeControl: false, streetViewControl: false });
      const bounds = new g.maps.LatLngBounds();
      const info = new g.maps.InfoWindow();
      for (const p of pins) {
        const marker = new g.maps.Marker({ position: { lat: p.lat, lng: p.lng }, map, title: p.name });
        bounds.extend(marker.getPosition());
        marker.addListener("click", () => {
          track("outlet_select", { outletId: p.id });
          const div = document.createElement("div");
          const strong = document.createElement("strong");
          strong.textContent = p.name;
          const a = document.createElement("a");
          a.href = p.directionsUrl;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.textContent = "Get directions";
          a.style.display = "block";
          div.append(strong, a);
          info.setContent(div);
          info.open({ map, anchor: marker });
        });
      }
      if (pins.length > 1) map.fitBounds(bounds, 60);
    };
    if (window.google?.maps) return init();
    window.__a1MapsReady = init;
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&callback=__a1MapsReady&loading=async`;
    s.async = true;
    s.onerror = () => setFailed(true);
    document.head.appendChild(s);
  }, [apiKey, pins]);

  if (!apiKey || !pins.length || failed) return null;
  return <div ref={ref} className="h-80 w-full overflow-hidden rounded-[var(--radius-card)] bg-cream-deep shadow-[var(--shadow-card)] sm:h-[26rem]" role="region" aria-label="Map of A1 Family outlets" />;
}
