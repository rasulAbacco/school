// client/src/shared/liveTracking/MapPicker.jsx
// Choose a place by tapping the map, dragging the pin, searching for a name
// (OpenStreetMap, free), pasting "lat, lng" / a Google Maps link, or standing there.
import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, Tooltip, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { LocateFixed, Search } from "lucide-react";
import BaseMap from "./BaseMap";

const INDIA = { lat: 20.6, lng: 78.9 };
const pin = L.divIcon({
  className: "",
  iconSize: [34, 44],
  iconAnchor: [17, 43],
  html: '<svg viewBox="0 0 34 44" width="34" height="44"><path d="M17 1C8 1 1 8 1 16.8 1 28 17 43 17 43s16-15 16-26.2C33 8 26 1 17 1Z" fill="#DC2626" stroke="#fff" stroke-width="2"/><circle cx="17" cy="16.5" r="6" fill="#fff"/></svg>',
});
const round = (n) => Math.round(n * 1e6) / 1e6;
const valid = (p) =>
  p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 && !!(p.lat || p.lng);

/** "14.68, 77.61" or a Google Maps link with the position in it */
export function parsePlace(text) {
  const m =
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(text) ||
    /[@=](-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/.exec(text) ||
    /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(text);
  const p = m && { lat: Number(m[1]), lng: Number(m[2]) };
  return valid(p) ? p : null;
}

function Clicks({ onPick }) {
  useMapEvents({ click: (e) => onPick({ lat: round(e.latlng.lat), lng: round(e.latlng.lng) }) });
  return null;
}
function Move({ to }) {
  const map = useMap();
  useEffect(() => {
    if (to) map.setView([to.lat, to.lng], to.zoom || Math.max(map.getZoom(), 16));
  }, [to, map]);
  // Opened inside a dialog or tab: the size is only known afterwards
  useEffect(() => {
    const id = setTimeout(() => map.invalidateSize(), 150);
    return () => clearTimeout(id);
  }, [map]);
  return null;
}

const box = { border: "1.5px solid #D1D5DB", borderRadius: 10, background: "#fff", color: "#111827", fontSize: 14 };

/**
 * value   { lat, lng } | null          onPick({ lat, lng })
 * center  shown first when there is no value yet, e.g. the school
 * others  [{ lat, lng, name }] for orientation
 */
export default function MapPicker({ value, onPick, center = null, others = [], height = 300 }) {
  const has = valid(value);
  const [start] = useState(() => (has ? value : valid(center) ? center : null));
  const [target, setTarget] = useState(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const go = (p) => {
    setResults(null);
    setError("");
    setTarget({ ...p });
    onPick({ lat: round(p.lat), lng: round(p.lng) });
  };
  const search = async () => {
    const place = parsePlace(query);
    if (place) return go(place);
    if (query.trim().length < 3) return;
    setBusy("search");
    setError("");
    try {
      const q = new URLSearchParams({ q: query.trim(), format: "json", limit: "5", countrycodes: "in" });
      const near = has ? value : center;
      if (valid(near))
        q.set("viewbox", [near.lng - 0.5, near.lat + 0.5, near.lng + 0.5, near.lat - 0.5].join(","));
      const res = await fetch(`https://nominatim.openstreetmap.org/search?${q}`);
      if (!res.ok) throw new Error();
      const list = await res.json();
      setResults(list);
      if (!list.length) setError("Nothing found. Move the map and tap the place.");
    } catch {
      setError("Search is not available now. Move the map and tap the place.");
    }
    setBusy("");
  };
  const here = () => {
    setBusy("here");
    setError("");
    navigator.geolocation?.getCurrentPosition(
      (p) => {
        setBusy("");
        go({ lat: p.coords.latitude, lng: p.coords.longitude });
      },
      () => {
        setBusy("");
        setError("Your position is not available. Allow location for this page.");
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  };
  const drag = useMemo(
    () => ({
      dragend: (e) => {
        const { lat, lng } = e.target.getLatLng();
        onPick({ lat: round(lat), lng: round(lng) });
      },
    }),
    [onPick],
  );

  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <input
          aria-label="Search place"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            search();
          }}
          placeholder="Search a place, or paste a Google Maps link"
          style={{ ...box, flex: 1, minWidth: 0, padding: "9px 12px" }}
        />
        <button type="button" onClick={search} disabled={!!busy} aria-label="Search" title="Search" style={{ ...box, padding: "0 13px", cursor: "pointer" }}>
          <Search size={17} />
        </button>
        <button type="button" onClick={here} disabled={!!busy} aria-label="I am there now" title="I am there now" style={{ ...box, padding: "0 13px", cursor: "pointer" }}>
          <LocateFixed size={17} />
        </button>
      </div>
      {results?.length > 0 && (
        <ul style={{ ...box, listStyle: "none", margin: "0 0 8px", padding: 4 }}>
          {results.map((r) => (
            <li key={r.place_id}>
              <button
                type="button"
                onClick={() => go({ lat: Number(r.lat), lng: Number(r.lon) })}
                style={{ width: "100%", textAlign: "left", border: 0, background: "none", padding: "8px 10px", fontSize: 13, cursor: "pointer", color: "#111827" }}
              >
                {r.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p style={{ margin: "0 0 8px", fontSize: 13, color: "#B45309" }}>{error}</p>}
      <div style={{ position: "relative", zIndex: 0, borderRadius: 12, overflow: "hidden", border: "1px solid #E5E7EB" }}>
        <MapContainer center={start || INDIA} zoom={start ? 15 : 5} style={{ height, width: "100%", cursor: "crosshair" }}>
          <BaseMap />
          <Clicks onPick={onPick} />
          <Move to={target} />
          {others.filter(valid).map((o, i) => (
            <Marker key={i} position={o} opacity={0.75} icon={L.divIcon({ className: "", iconSize: [14, 14], html: '<div style="width:14px;height:14px;border-radius:50%;background:#4285F4;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)"></div>' })}>
              <Tooltip direction="top">{o.name}</Tooltip>
            </Marker>
          ))}
          {has && <Marker position={value} icon={pin} draggable eventHandlers={drag} />}
        </MapContainer>
      </div>
      <p style={{ margin: "6px 0 0", fontSize: 12.5, color: "#6B7280" }}>
        {has ? `Chosen: ${value.lat}, ${value.lng}. Drag the pin to correct it.` : "Tap the map to place the pin."}
      </p>
    </div>
  );
}
