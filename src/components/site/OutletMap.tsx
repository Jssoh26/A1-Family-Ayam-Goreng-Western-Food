"use client";
import { useEffect, useRef, useState } from "react";
import { track } from "./analytics";

export interface MapOutlet {
  id: string; name: string; address: string; hours: string; directionsUrl: string;
  lat: number | null; lng: number | null; embedUrl: string | null;
}

declare global {
  interface Window { google?: any; __a1MapsReady?: () => void } // eslint-disable-line @typescript-eslint/no-explicit-any
}

const frame = "h-80 w-full overflow-hidden rounded-[var(--radius-card)] bg-cream-deep shadow-[var(--shadow-card)] sm:h-[28rem]";

/**
 * Outlet map, in order of preference:
 *  1. With a browser Maps key (NEXT_PUBLIC_GOOGLE_MAPS_API_KEY, restricted to this
 *     site's domain in Google Cloud): one interactive map with a pin per outlet.
 *     Outlets without saved coordinates are placed by geocoding their address.
 *  2. Without a key: Google's official "Share → Embed a map" iframe saved for each
 *     outlet, with buttons to switch between outlets. No key involved.
 *  3. Neither: nothing (the outlet cards still have Directions links).
 */
export function OutletMap({ outlets, apiKey }: { outlets: MapOutlet[]; apiKey: string | null }) {
  const embeds = outlets.filter((o) => o.embedUrl);
  if (apiKey) return <JsMap outlets={outlets} apiKey={apiKey} fallback={embeds.length ? <EmbedMap outlets={embeds} /> : null} />;
  if (embeds.length) return <EmbedMap outlets={embeds} />;
  return null;
}

function OutletSwitcher({ outlets, active, onPick }: { outlets: { id: string; name: string }[]; active: string | null; onPick: (id: string) => void }) {
  if (outlets.length < 2) return null;
  return (
    <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Show outlet on map">
      {outlets.map((o) => (
        <button key={o.id} type="button" onClick={() => onPick(o.id)} aria-pressed={active === o.id}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition ${active === o.id ? "bg-charcoal text-cream" : "bg-paper text-ink ring-1 ring-line hover:ring-charcoal/40"}`}>
          {o.name}
        </button>
      ))}
    </div>
  );
}

function EmbedMap({ outlets }: { outlets: MapOutlet[] }) {
  const [active, setActive] = useState(outlets[0].id);
  const o = outlets.find((x) => x.id === active) ?? outlets[0];
  return (
    <div>
      <OutletSwitcher outlets={outlets} active={o.id} onPick={(id) => { setActive(id); track("outlet_select", { outletId: id }); }} />
      <iframe key={o.id} src={o.embedUrl!} title={`Map showing ${o.name}`} className={frame} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
      <p className="mt-2 text-xs text-muted">{o.name}: {o.address}</p>
    </div>
  );
}

function JsMap({ outlets, apiKey, fallback }: { outlets: MapOutlet[]; apiKey: string; fallback: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const markers = useRef(new Map<string, () => void>());
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    if (!ref.current || !outlets.length) return;
    let cancelled = false;
    const init = () => {
      const g = window.google;
      if (cancelled || !g?.maps || !ref.current) return;
      const map = new g.maps.Map(ref.current, { center: { lat: 1.3521, lng: 103.8198 }, zoom: 12, mapTypeControl: false, streetViewControl: false, fullscreenControl: true });
      const bounds = new g.maps.LatLngBounds();
      const info = new g.maps.InfoWindow();
      const geocoder = new g.maps.Geocoder();
      let placed = 0;
      const fit = () => {
        if (placed === 0) return;
        if (placed === 1) { map.setCenter(bounds.getCenter()); map.setZoom(16); } else map.fitBounds(bounds, 64);
      };
      const place = (o: MapOutlet, position: unknown) => {
        const marker = new g.maps.Marker({ position, map, title: o.name });
        bounds.extend(marker.getPosition());
        placed++;
        const open = () => {
          // Built with DOM nodes, never HTML strings.
          const div = document.createElement("div");
          div.style.maxWidth = "240px";
          const name = document.createElement("strong");
          name.textContent = o.name;
          const addr = document.createElement("p");
          addr.textContent = o.address;
          addr.style.margin = "4px 0";
          const hours = document.createElement("p");
          hours.textContent = o.hours;
          hours.style.margin = "0 0 6px";
          const a = document.createElement("a");
          a.href = o.directionsUrl;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.textContent = "Get directions";
          a.style.fontWeight = "600";
          div.append(name, addr, hours, a);
          info.setContent(div);
          info.open({ map, anchor: marker });
          map.panTo(marker.getPosition());
          setActive(o.id);
        };
        marker.addListener("click", () => { track("outlet_select", { outletId: o.id }); open(); });
        markers.current.set(o.id, open);
        fit();
      };
      for (const o of outlets) {
        if (o.lat !== null && o.lng !== null) place(o, { lat: o.lat, lng: o.lng });
        else geocoder.geocode({ address: o.address, region: "sg" }, (res: { geometry: { location: unknown } }[] | null, status: string) => {
          if (!cancelled && status === "OK" && res?.[0]) place(o, res[0].geometry.location);
        });
      }
    };
    if (window.google?.maps) { init(); return () => { cancelled = true; }; }
    window.__a1MapsReady = init;
    if (!document.getElementById("a1-maps-js")) {
      const s = document.createElement("script");
      s.id = "a1-maps-js";
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&callback=__a1MapsReady&loading=async`;
      s.async = true;
      s.onerror = () => setFailed(true);
      document.head.appendChild(s);
    }
    return () => { cancelled = true; };
  }, [apiKey, outlets]);

  if (failed) return <>{fallback}</>;
  return (
    <div>
      <OutletSwitcher outlets={outlets} active={active} onPick={(id) => markers.current.get(id)?.()} />
      <div ref={ref} className={frame} role="region" aria-label="Map of A1 Family outlets" />
    </div>
  );
}
