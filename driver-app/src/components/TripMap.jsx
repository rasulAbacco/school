// The navigation map of a running trip. It follows the bus and turns with it,
// until the driver moves the map; the button brings it back.
import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { LocateFixed, Map as MapIcon } from "lucide-react";
import { loadMapStyle } from "../lib/mapStyle";
import { direction, distance } from "../lib/progress";
import { t } from "../lib/strings";

const FOLLOW = { zoom: 16.5, pitch: 45 };
const NAMES_FROM_ZOOM = 14;
const FRAME_MS = 33;
const JUMP_M = 400; // further than this in one step: go there at once
const EMPTY_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: "bg", type: "background", paint: { "background-color": "#EEF1F6" } }],
};
const CHECK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
const SCHOOL = '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M12 3 1 9l11 6 9-4.9V17h2V9L12 3Zm-7 10.2V17l7 4 7-4v-3.8l-7 3.8-7-3.8Z"/></svg>';
const ARROW = '<svg viewBox="0 0 48 48" width="52" height="52"><circle cx="24" cy="24" r="21" fill="#fff"/><circle cx="24" cy="24" r="18" fill="var(--bus-dot)"/><path d="M24 11 34 35l-10-5-10 5Z" fill="#fff"/></svg>';

const el = (className, html = "") => {
  const e = document.createElement("div");
  e.className = className;
  e.innerHTML = html;
  return e;
};
const turn = (from, to) => ((to - from + 540) % 360) - 180; // shortest way round

export default function TripMap({ fix, stale, route, progress, online, onFail }) {
  const box = useRef(null);
  const m = useRef(null); // everything that belongs to the map instance
  const [following, setFollowing] = useState(true);
  const [ready, setReady] = useState(false);
  const fail = useRef(onFail);
  fail.current = onFail;

  // ── Create the map once ────────────────────────────────────────────────────
  useEffect(() => {
    let map;
    try {
      map = new maplibregl.Map({
        container: box.current,
        style: EMPTY_STYLE,
        center: [78.5, 17.4],
        zoom: 5,
        attributionControl: false,
        maxZoom: 19,
        fadeDuration: 0,
      });
    } catch {
      fail.current(); // no WebGL on this phone
      return;
    }
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
    const s = (m.current = { map, follow: true, touching: false, pos: null, bearing: 0, stops: [], frame: 0, styled: false, broken: false });

    const release = (e) => {
      if (!e.originalEvent) return;
      s.follow = false;
      setFollowing(false);
    };
    map.on("dragstart", release);
    map.on("rotatestart", release);
    // Moving the camera would cancel the driver's two-finger zoom
    const hold = () => (s.touching = true);
    const letGo = () => (s.touching = false);
    map.on("touchstart", hold);
    map.on("touchend", (e) => !e.originalEvent.touches.length && letGo());
    map.on("touchcancel", letGo);
    const names = () => box.current?.classList.toggle("far", map.getZoom() < NAMES_FROM_ZOOM);
    map.on("zoom", names);
    map.on("error", () => (s.broken = true)); // tiles missing, try again when online
    map.on("style.load", () => drawLine(s));
    setReady(true);
    return () => {
      cancelAnimationFrame(s.frame);
      m.current = null;
      map.remove();
      setReady(false);
    };
  }, []);

  // ── Background: load it, and again when the internet comes back ────────────
  useEffect(() => {
    const s = m.current;
    if (!s || !online || (s.styled && !s.broken)) return;
    let timer;
    const attempt = () =>
      loadMapStyle().then(
        (style) => {
          if (m.current !== s) return;
          s.styled = true;
          s.broken = false;
          s.map.setStyle(style, { diff: false });
        },
        () => {
          if (m.current === s) timer = setTimeout(attempt, 15000);
        },
      );
    attempt();
    return () => clearTimeout(timer);
  }, [online, ready]);

  // ── Route line and stops ───────────────────────────────────────────────────
  useEffect(() => {
    const s = m.current;
    if (!s || !route) return;
    s.line = route.line?.length > 1 ? route.line : route.stops.map((x) => [x.lat, x.lng]);
    s.direct = !(route.line?.length > 1);
    drawLine(s);
  }, [route?.line, route?.stops, ready]);

  useEffect(() => {
    const s = m.current;
    if (!s || !route) return;
    // The school is start and end of the round, but gets only one pin
    const round = route.stops.length > 1 && route.stops[0].isSchool && route.stops.at(-1).isSchool;
    let count = 0;
    const markers = route.stops.map((stop, i) => ({ stop, i, number: stop.isSchool ? null : ++count })).filter(({ i }) => !(round && i === 0)).map(({ stop, i, number }) => {
      const root = el("stop");
      const pin = el("stop-pin");
      const name = el("stop-name");
      name.textContent = stop.name;
      root.append(pin, name);
      return { root, pin, stop, i, number, marker: new maplibregl.Marker({ element: root, anchor: "top", offset: [0, -15] }).setLngLat([stop.lng, stop.lat]).addTo(s.map) };
    });
    s.stops = markers;
    if (!s.pos && route.stops.length) showAll(s, false);
    return () => {
      markers.forEach((x) => x.marker.remove());
      s.stops = [];
    };
  }, [route?.stops, ready]);

  useEffect(() => {
    const standing = progress.at > 0 || (progress.at === 0 && !route?.stops[0]?.isSchool);
    for (const { root, pin, stop, i, number } of m.current?.stops || []) {
      const here = i === progress.at;
      const state = here ? "here" : i < progress.next ? "done" : i === progress.next && !standing ? "next" : "later";
      root.className = `${root.className.replace(/\bstop-(here|done|next|later|school)\b/g, "").trim()} stop-${state}${stop.isSchool ? " stop-school" : ""}`;
      pin.innerHTML = state === "done" ? CHECK : stop.isSchool ? SCHOOL : String(number);
      root.style.zIndex = here || state === "next" ? 2 : 1;
    }
  }, [route?.stops, progress, ready]);

  // ── The bus ────────────────────────────────────────────────────────────────
  useEffect(() => {
    const s = m.current;
    if (!s || !fix) return;
    if (!s.bus) {
      s.bus = new maplibregl.Marker({ element: el("bus-dot", ARROW), rotationAlignment: "map", pitchAlignment: "map" });
      s.bus.getElement().style.zIndex = 3;
    }
    const to = { lat: fix.lat, lng: fix.lng };
    const first = !s.pos;
    const from = s.pos || to;
    const moved = distance(from, to);
    // Standing still, the GPS direction is random: keep the last one
    let heading = s.bearing;
    if (moved > 15) heading = direction(from, to);
    else if (fix.speed > 1.5 && fix.bearing) heading = fix.bearing;
    const wait = Math.min(5000, Math.max(800, fix.at - (s.lastAt || 0)));
    s.lastAt = fix.at;

    const put = (pos, bearing) => {
      s.pos = pos;
      s.bearing = bearing;
      s.bus.setLngLat([pos.lng, pos.lat]).setRotation(bearing);
      if (s.follow && !s.touching && !s.map.isEasing())
        s.map.jumpTo({ center: [pos.lng, pos.lat], bearing, padding: followPadding(s.map) });
    };
    cancelAnimationFrame(s.frame);
    if (first || moved > JUMP_M || document.hidden) {
      put(to, heading);
      if (first) {
        s.bus.addTo(s.map);
        if (s.follow) s.map.jumpTo({ center: [to.lng, to.lat], bearing: heading, padding: followPadding(s.map), ...FOLLOW });
      }
      return;
    }
    const b0 = s.bearing;
    const spin = turn(b0, heading);
    const t0 = performance.now();
    let last = 0;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / wait);
      if (now - last >= FRAME_MS || k === 1) {
        last = now;
        const r = Math.min(1, ((now - t0) / 900)); // turn faster than it moves
        put({ lat: from.lat + (to.lat - from.lat) * k, lng: from.lng + (to.lng - from.lng) * k }, b0 + spin * Math.max(0, r));
      }
      if (k < 1) s.frame = requestAnimationFrame(step);
    };
    s.frame = requestAnimationFrame(step);
  }, [fix, ready]);

  useEffect(() => {
    m.current?.bus?.getElement().classList.toggle("stale", stale);
  }, [stale, fix]);

  const follow = () => {
    const s = m.current;
    if (!s) return;
    s.follow = true;
    setFollowing(true);
    if (s.pos)
      s.map.easeTo({ center: [s.pos.lng, s.pos.lat], bearing: s.bearing, padding: followPadding(s.map), duration: 500, ...FOLLOW });
  };
  const overview = () => {
    const s = m.current;
    if (!s) return;
    s.follow = false;
    setFollowing(false);
    showAll(s, true);
  };

  const round = "grid size-14 place-items-center rounded-full bg-white text-ink shadow-[0_2px_10px_rgba(20,33,61,.3)] active:bg-paper";
  return (
    <div className="absolute inset-0 isolate">
      <div ref={box} className="trip-map size-full" aria-label={t("mapLabel")} role="region" />
      <div className="absolute right-4 bottom-12 z-10 grid justify-items-end gap-3">
        {route?.stops.length > 0 && following && (
          <button type="button" className={round} onClick={overview} aria-label={t("wholeRoute")}><MapIcon size={26} /></button>
        )}
        {!following && (
          <button type="button" className="flex min-h-14 items-center gap-2 rounded-full bg-ink px-5 text-base font-bold text-white shadow-[0_2px_10px_rgba(20,33,61,.3)]" onClick={follow}>
            <LocateFixed size={22} aria-hidden /> {t("recentre")}
          </button>
        )}
      </div>
    </div>
  );
}

// The bus sits below the middle, so the driver sees more of the road ahead
const followPadding = (map) => ({ top: Math.round(map.getContainer().clientHeight * 0.35), bottom: 0, left: 0, right: 0 });

function showAll(s, animate) {
  const all = [...(s.line || []).map(([lat, lng]) => [lng, lat]), ...s.stops.map((x) => [x.stop.lng, x.stop.lat])];
  if (s.pos) all.push([s.pos.lng, s.pos.lat]);
  if (!all.length) return;
  const bounds = all.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(all[0], all[0]));
  // The room kept for following must not count here
  s.map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
  s.map.fitBounds(bounds, { padding: { top: 50, bottom: 90, left: 50, right: 50 }, bearing: 0, pitch: 0, maxZoom: 16, duration: animate ? 700 : 0 });
}

function drawLine(s) {
  const { map, line, direct } = s;
  if (!line || line.length < 2 || !map.isStyleLoaded() && !map.style?._loaded) return;
  const data = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: line.map(([lat, lng]) => [lng, lat]) } };
  if (map.getSource("route")) map.removeLayer("route").removeLayer("route-edge").removeSource("route");
  map.addSource("route", { type: "geojson", data });
  // Under the names, above the roads
  const below = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
  const layout = { "line-cap": "round", "line-join": "round" };
  const width = (n) => ["interpolate", ["linear"], ["zoom"], 11, n * 0.5, 17, n * 1.6];
  map.addLayer({ id: "route-edge", type: "line", source: "route", layout, paint: { "line-color": "#1B4FB8", "line-width": width(8), "line-opacity": direct ? 0 : 1 } }, below);
  map.addLayer({ id: "route", type: "line", source: "route", layout, paint: { "line-color": "#4285F4", "line-width": width(5.5), ...(direct ? { "line-dasharray": [1, 2] } : {}) } }, below);
}
