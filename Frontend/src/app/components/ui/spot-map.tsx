import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

/**
 * A small map with a blue dot at one spot and a circle for how precise the position is.
 * Library: Leaflet (BSD-2-Clause). Map pictures: OpenStreetMap's public tile server (data © OpenStreetMap contributors),
 * which needs to be told which site is asking, so these pictures alone send the site's address as referrer.
 */
export default function SpotMap({ lat, lng, accuracy, className = "h-48" }: { lat: number; lng: number; accuracy?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const parts = useRef<{ map: L.Map; dot: L.CircleMarker; ring: L.Circle } | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const map = L.map(box.current, { zoomControl: true, attributionControl: true }).setView([lat, lng], 18);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, referrerPolicy: "origin", attribution: "© OpenStreetMap" }).addTo(map);
    const ring = L.circle([lat, lng], { radius: accuracy ?? 0, color: "#2563eb", weight: 1, fillOpacity: 0.12 }).addTo(map);
    const dot = L.circleMarker([lat, lng], { radius: 7, color: "#ffffff", weight: 2, fillColor: "#2563eb", fillOpacity: 1 }).addTo(map);
    parts.current = { map, dot, ring };
    // Inside a dialog the box has no size yet on the first frame.
    const t = setTimeout(() => map.invalidateSize(), 250);
    return () => { clearTimeout(t); map.remove(); parts.current = null; };
    // The map is made once; later positions only move the dot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const p = parts.current;
    if (!p) return;
    p.dot.setLatLng([lat, lng]);
    p.ring.setLatLng([lat, lng]).setRadius(accuracy ?? 0);
    p.map.panTo([lat, lng]);
  }, [lat, lng, accuracy]);

  return <div ref={box} className={`relative z-0 w-full overflow-hidden rounded-field border border-border ${className}`} aria-label="Map of the location" />;
}
