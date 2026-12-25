"use client";
import "leaflet/dist/leaflet.css";
import type { Map as LMap, Marker } from "leaflet";
import { useEffect, useRef, useState } from "react";
import { outletStatus, type OutletState, type PublicHoliday } from "@/lib/hours";
import { prefersReducedMotion } from "@/lib/page-scroll";
import { cx } from "../ui/styles";
import { STATE_STYLE, type StatusInput, type StatusLabels } from "./OutletStatus";
import { track } from "./analytics";

export interface MapOutlet extends StatusInput {
  id: string; slug: string; name: string; shortName: string; address: string; hoursLine: string;
  directionsUrl: string; detailsHref: string; lat: number; lng: number; initial: OutletState;
}
export interface MapLabels extends StatusLabels {
  region: string; showAll: string; directions: string; details: string; tilesFailed: string; attributionNote: string; pinHint: string;
}

// OneMap: the Singapore Land Authority's free base map (no key needed; attribution required).
const TILES = "https://www.onemap.gov.sg/maps/tiles/Default/{z}/{x}/{y}.png";
const ATTRIBUTION = '<a href="https://www.onemap.gov.sg/" target="_blank" rel="noopener noreferrer">OneMap</a> &copy; contributors &#124; <a href="https://www.sla.gov.sg/" target="_blank" rel="noopener noreferrer">Singapore Land Authority</a>';
const SG_BOUNDS: [[number, number], [number, number]] = [[1.144, 103.535], [1.494, 104.502]];

function pinSvg(color: string, label: string) {
  // A plain SVG pin; no external images. The letter is decorative (the marker has a text label).
  return `<svg width="38" height="50" viewBox="0 0 38 50" aria-hidden="true"><path d="M19 49c-1.2-6-16-17.5-16-30a16 16 0 1 1 32 0c0 12.5-14.8 24-16 30z" fill="${color}" stroke="#fff" stroke-width="3"/><circle cx="19" cy="19" r="9.5" fill="#fff"/><text x="19" y="23.5" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" font-weight="700" fill="${color}">${label}</text></svg>`;
}

/**
 * Interactive map with one pin per outlet. Pins are green while the outlet is open and
 * grey otherwise (live, Singapore time); the text label and popup always say the status
 * too. Leaflet and the map tiles only load once the map scrolls into view, and the map is
 * created once. Selecting a pin highlights its card; "Show on map" on a card (or the
 * buttons above the map) opens that pin.
 */
export function OutletMap({ outlets, holidays, labels, className }: { outlets: MapOutlet[]; holidays: PublicHoliday[]; labels: MapLabels; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const [ready, setReady] = useState(false);
  const [tilesFailed, setTilesFailed] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const activeRef = useRef<string | null>(null);
  const dropped = useRef(false); // pins drop in only the first time they are drawn, not on every status redraw
  const zooming = useRef(false);
  const waiting = useRef<(() => void) | null>(null); // the view asked for during a zoom (see show)
  const states = useStates(outlets, holidays);

  // Create the map once, when it nears the screen.
  useEffect(() => {
    const el = box.current;
    if (!el || !outlets.length) return;
    let cancelled = false;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting || map.current) return;
      io.disconnect();
      const L = (await import("leaflet")).default;
      if (cancelled || !box.current) return;
      const m = L.map(box.current, { scrollWheelZoom: false, maxBounds: SG_BOUNDS, maxBoundsViscosity: 0.8, minZoom: 11, maxZoom: 19, zoomControl: true, attributionControl: true });
      m.attributionControl.setPrefix(false);
      let failures = 0, loaded = 0;
      L.tileLayer(TILES, { attribution: ATTRIBUTION, detectRetina: true, maxZoom: 19, minZoom: 11, bounds: SG_BOUNDS })
        .on("tileerror", () => { failures++; if (failures >= 6 && loaded === 0) setTilesFailed(true); })
        .on("tileload", () => { loaded++; })
        .addTo(m);
      // Wheel zoom only after the visitor clicks into the map, so scrolling the page never gets stuck.
      m.on("click focus", () => m.scrollWheelZoom.enable());
      m.on("mouseout blur", () => m.scrollWheelZoom.disable());
      m.on("zoomstart", () => { zooming.current = true; });
      m.on("zoomend", () => { zooming.current = false; const go = waiting.current; waiting.current = null; go?.(); });
      map.current = m;
      fitAll(m, outlets);
      setReady(true);
    }, { rootMargin: "300px 0px" });
    io.observe(el);
    const markerMap = markers.current;
    return () => { cancelled = true; io.disconnect(); map.current?.remove(); map.current = null; markerMap.clear(); zooming.current = false; waiting.current = null; };
  }, [outlets]);

  // (Re)draw the pins whenever a status changes.
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    let alive = true;
    void import("leaflet").then(({ default: L }) => {
      if (!alive) return;
      for (const mk of markers.current.values()) mk.remove();
      markers.current.clear();
      outlets.forEach((o, i) => {
        const state = states[o.id] ?? o.initial;
        const color = STATE_STYLE[state].pin;
        const icon = L.divIcon({ html: pinSvg(color, String(i + 1)), className: "a1-pin", iconSize: [38, 50], iconAnchor: [19, 49], popupAnchor: [0, -44] });
        const mk = L.marker([o.lat, o.lng], { icon, title: `${o.name}: ${labels[state]}`, alt: `${o.name}: ${labels[state]}`, keyboard: true, riseOnHover: true });
        // Text labels beside the pins on roomy maps; on narrow ones the numbered buttons above say the same.
        if (wideMap(m)) mk.bindTooltip(`${o.shortName} · ${labels[state]}`, { permanent: true, direction: "top", offset: [0, -50], className: "a1-pin-label" });
        mk.bindPopup(() => popup(o, state, labels), { maxWidth: 260, autoPanPadding: [24, 24] })
          .on("click", () => { track("outlet_select", { outletId: o.id }); select(o.id); })
          .on("popupclose", () => setActive((a) => (a === o.id ? null : a)))
          .addTo(m);
        markers.current.set(o.id, mk);
        const pin = mk.getElement();
        if (pin) {
          if (!dropped.current) { pin.classList.add("a1-pin-drop"); pin.style.setProperty("--pd", `${i * 140}ms`); }
          if (o.id === activeRef.current) pin.classList.add("a1-pin-active");
        }
      });
      dropped.current = true;
    });
    return () => { alive = false; };
  }, [ready, states, outlets, labels]);

  // Tell the cards which outlet is selected, and let its pin show it (the pin element is Leaflet's, so a class toggles the look).
  useEffect(() => {
    activeRef.current = active;
    for (const [id, mk] of markers.current) mk.getElement()?.classList.toggle("a1-pin-active", id === active);
    window.dispatchEvent(new CustomEvent("a1:outlet-selected", { detail: active }));
  }, [active]);

  // The pins drop in once the map is actually on screen (the map itself is built a little earlier, off screen).
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.setAttribute("data-seen", ""); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, [outlets]);

  // Leaflet ignores a new view while it is still zooming to the last one, so a quick second press did nothing. The latest one waits its turn.
  function show(view: () => void) {
    if (zooming.current) waiting.current = view;
    else view();
  }
  function select(id: string) { setActive(id); }
  function focus(id: string, scroll = false) {
    const m = map.current, mk = markers.current.get(id), o = outlets.find((x) => x.id === id);
    if (!m || !mk || !o) return;
    if (scroll) box.current?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
    show(() => m.setView([o.lat, o.lng], Math.max(m.getZoom(), 16)));
    mk.openPopup();
    select(id);
  }

  // "Show on map" buttons on the outlet cards.
  useEffect(() => {
    const on = (e: Event) => focus((e as CustomEvent<string>).detail, true);
    window.addEventListener("a1:outlet-focus", on);
    return () => window.removeEventListener("a1:outlet-focus", on);
  });

  if (!outlets.length) return null;
  return (
    <div className={className}>
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={labels.region}>
        {outlets.map((o, i) => {
          const st = states[o.id] ?? o.initial;
          return (
            <button key={o.id} type="button" onClick={() => focus(o.id)} aria-pressed={active === o.id}
              className={cx("inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition pointer-coarse:min-h-11",
                active === o.id ? "bg-charcoal text-cream" : "bg-paper text-ink ring-1 ring-line hover:ring-charcoal/40")}>
              <span aria-hidden className={cx("flex size-5 items-center justify-center rounded-full text-[0.65rem] font-bold text-white")} style={{ background: STATE_STYLE[st].pin }}>{i + 1}</span>
              <span>{o.shortName}<span className={cx("font-normal", active === o.id ? "text-cream/80" : "text-muted")}> · {labels[st]}</span></span>
            </button>
          );
        })}
      </div>
      <div className="relative">
        <div ref={box} role="region" aria-label={labels.region}
          className="a1-map h-[22rem] w-full overflow-hidden rounded-[var(--radius-card)] bg-cream-deep shadow-[var(--shadow-card)] ring-1 ring-black/5 sm:h-[28rem]" />
        {/* On the map itself, like its zoom buttons: on its own in the row above it wrapped onto a line by itself. */}
        {outlets.length > 1 && (
          <button type="button" onClick={() => { const m = map.current; if (m) { m.closePopup(); show(() => fitAll(m, outlets)); } setActive(null); }}
            className="absolute right-3 top-3 z-10 rounded-full bg-paper px-4 py-2 text-sm font-semibold text-leaf-deep shadow-[var(--shadow-card)] ring-1 ring-line transition-colors hover:bg-charcoal hover:text-cream pointer-coarse:min-h-11">
            {labels.showAll}
          </button>
        )}
        {/* At the bottom, clear of the zoom buttons and of the pins' labels. */}
        {tilesFailed && <p className="absolute inset-x-3 bottom-7 z-10 rounded-xl bg-paper/95 px-3 py-2 text-sm shadow">{labels.tilesFailed}</p>}
      </div>
      <p className="mt-2 text-xs text-muted">{labels.pinHint} {labels.attributionNote}</p>
    </div>
  );
}

/** Live status for every outlet, recomputed every minute in Singapore time. */
function useStates(outlets: MapOutlet[], holidays: PublicHoliday[]) {
  const [states, setStates] = useState<Record<string, OutletState>>(() => Object.fromEntries(outlets.map((o) => [o.id, o.initial])));
  useEffect(() => {
    const tick = () => setStates((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const o of outlets) { const st = outletStatus(o, holidays); if (next[o.id] !== st) { next[o.id] = st; changed = true; } }
      return changed ? next : prev;
    });
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 60_000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [outlets, holidays]);
  return states;
}

const wideMap = (m: LMap) => m.getSize().x >= 520;

function fitAll(m: LMap, outlets: MapOutlet[]) {
  if (outlets.length === 1) m.setView([outlets[0].lat, outlets[0].lng], 16);
  // Room for each pin, plus its text label centred above it on roomy maps.
  else {
    const wide = wideMap(m);
    m.fitBounds(outlets.map((o) => [o.lat, o.lng] as [number, number]), { paddingTopLeft: [wide ? 110 : 40, wide ? 100 : 70], paddingBottomRight: [wide ? 110 : 40, 30], maxZoom: 16 });
  }
}

/** Popup built from DOM nodes (never HTML strings), so outlet text can't inject markup. */
function popup(o: MapOutlet, state: OutletState, labels: MapLabels): HTMLElement {
  const el = (tag: string, cls: string, text?: string) => { const n = document.createElement(tag); n.className = cls; if (text) n.textContent = text; return n; };
  const root = el("div", "a1-popup");
  root.append(el("strong", "a1-popup-name", o.name));
  const pill = el("span", `a1-popup-status a1-${state}`, labels[state]);
  root.append(pill);
  root.append(el("p", "a1-popup-line", o.address));
  root.append(el("p", "a1-popup-line a1-popup-hours", o.hoursLine));
  const links = el("p", "a1-popup-links");
  const dir = el("a", "a1-popup-cta", labels.directions) as HTMLAnchorElement;
  dir.href = o.directionsUrl; dir.target = "_blank"; dir.rel = "noopener noreferrer";
  dir.addEventListener("click", () => track("directions_click", { outletId: o.id }));
  const more = el("a", "a1-popup-more", labels.details) as HTMLAnchorElement;
  more.href = o.detailsHref;
  links.append(dir, more);
  root.append(links);
  return root;
}
