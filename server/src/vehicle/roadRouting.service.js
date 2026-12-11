// server/src/vehicle/roadRouting.service.js
// ═══════════════════════════════════════════════════════════════════════════════
// ROAD GEOMETRY — makes map lines follow real roads instead of straight lines.
//
//   getRoadGeometry(stops)     route line through the stops, along roads
//   snapPathToRoads(points)    snaps a recorded GPS path (history) onto roads
//   snapTrail(vehicleId, pts)  the same for the last minutes of a live bus
//
// Free OpenStreetMap services only, no API key. If one is down the next is asked:
//   1. OSRM            router.project-osrm.org   (or your own: ROUTING_URL=…)
//   2. OSRM (FOSSGIS)  routing.openstreetmap.de
//   3. Valhalla        valhalla1.openstreetmap.de
// They are shared by everyone and allow about 1 request per second, so requests
// wait in line and answers are kept for days. With many buses, run your own OSRM.
//
//   ROUTING_DISABLED=1   turn off → clients draw smooth curves
//
// Every call is best-effort: on timeout/error it returns null, so tracking never
// breaks because of routing.
// ═══════════════════════════════════════════════════════════════════════════════

// Only an own OSRM server is asked to snap GPS paths: the public ones take just
// 10 points per request. Valhalla takes a whole trip.
const trim = (u) => String(u || "").trim().replace(/\/+$/, "");
const PUBLIC_OSRM = [
  "https://router.project-osrm.org",
  "https://routing.openstreetmap.de/routed-car",
];
const OWN_OSRM = [trim(process.env.ROUTING_URL)].filter((u) => u && !PUBLIC_OSRM.includes(u));
const OSRM = [...OWN_OSRM, ...PUBLIC_OSRM];
const VALHALLA = "https://valhalla1.openstreetmap.de";
const DISABLED = process.env.ROUTING_DISABLED === "1";
const TIMEOUT_MS = Number(process.env.ROUTING_TIMEOUT_MS || 6000);
const OK_TTL_MS = 7 * 24 * 3600 * 1000;
const FAIL_TTL_MS = 60 * 1000;
const PUBLIC_GAP_MS = 1100;
const MAX_WAITING = 8; // live trails are skipped when the line is this long
const MATCH_CHUNK = 100;
const MATCH_MAX_POINTS = 320;
const MATCH_RADIUS_M = 45;

const cache = new Map(); // key → { at, ttl, promise }

const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;
function dist(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// One line of requests per server, with a pause after each
const lines = new Map(); // host → { waiting, last }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isBusy = (url) => (lines.get(new URL(url).host)?.waiting || 0) >= MAX_WAITING;

function getJson(url, body) {
  const { host, hostname } = new URL(url);
  const isOwn = !/(project-osrm|openstreetmap)\.(org|de)$/.test(hostname);
  if (isOwn) return request(url, body);
  const line = lines.get(host) || { waiting: 0, last: Promise.resolve() };
  lines.set(host, line);
  line.waiting++;
  const answer = line.last.then(() => request(url, body)).finally(() => line.waiting--);
  line.last = answer.then(() => sleep(PUBLIC_GAP_MS), () => sleep(PUBLIC_GAP_MS));
  return answer;
}

async function request(url, body) {
  const res = await fetch(url, {
    method: body ? "POST" : "GET",
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      "User-Agent": "school-bus-tracking/1.0",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
  });
  if (!res.ok) throw new Error(`${new URL(url).host}: HTTP ${res.status}`);
  return res.json();
}

/** The first service that gives an answer wins; null when none does. */
async function firstAnswer(attempts) {
  for (const attempt of attempts) {
    try {
      const line = await attempt();
      if (line?.length > 1) return line;
    } catch (e) {
      console.warn("[roadRouting]", e.message);
    }
  }
  return null;
}

/** Valhalla sends its line packed as text, 6 decimals */
function unpack(text) {
  const out = [];
  let i = 0;
  const sum = [0, 0];
  while (i < text.length) {
    for (const k of [0, 1]) {
      let shift = 0;
      let value = 0;
      let byte;
      do {
        byte = text.charCodeAt(i++) - 63;
        value |= (byte & 31) << shift;
        shift += 5;
      } while (byte >= 32);
      sum[k] += value & 1 ? ~(value >> 1) : value >> 1;
    }
    out.push([sum[0] / 1e6, sum[1] / 1e6]);
  }
  return out;
}
const valhallaLine = (j) => (j?.trip?.legs || []).flatMap((l, i) => unpack(l.shape).slice(i ? 1 : 0));

function cached(key, fn, ttl = OK_TTL_MS) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.promise;
  const entry = { at: Date.now(), ttl, promise: null };
  entry.promise = fn()
    .then((v) => {
      if (!v) entry.ttl = FAIL_TTL_MS;
      return v;
    })
    .catch((e) => {
      console.warn("[roadRouting]", e.message);
      entry.ttl = FAIL_TTL_MS;
      return null;
    });
  cache.set(key, entry);
  if (cache.size > 2000) cache.delete(cache.keys().next().value);
  return entry.promise;
}

const fmt = (p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`;
const toLatLng = (coords) => coords.map(([lng, lat]) => [Math.round(lat * 1e6) / 1e6, Math.round(lng * 1e6) / 1e6]);

/**
 * Road path through ordered stops.
 * @param stops [{ latitude, longitude }]  (in travel order)
 * @returns [[lat, lng], ...] | null
 */
export function getRoadGeometry(stops) {
  const pts = (stops || [])
    .map((s) => ({ lat: Number(s.latitude), lng: Number(s.longitude) }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && !(p.lat === 0 && p.lng === 0));
  if (DISABLED || pts.length < 2) return Promise.resolve(null);

  const key = `route|${pts.map(fmt).join(";")}`;
  return cached(key, () => {
    const coords = pts.slice(0, 100).map(fmt).join(";"); // at most 100 per request
    return firstAnswer([
      ...OSRM.map((base) => async () => {
        // continue_straight=false: the bus may turn round at a stop, as buses do
        const j = await getJson(
          `${base}/route/v1/driving/${coords}?overview=full&geometries=geojson&continue_straight=false`,
        );
        return toLatLng(j?.routes?.[0]?.geometry?.coordinates || []);
      }),
      async () =>
        valhallaLine(
          await getJson(`${VALHALLA}/route`, {
            locations: pts.slice(0, 20).map((p) => ({ lat: p.lat, lon: p.lng })),
            costing: "auto",
            directions_type: "none",
          }),
        ),
    ]);
  });
}

/** One piece of a GPS path, on the roads; null when no service could match it */
function matchPiece(chunk) {
  let lastTs = 0;
  const ts = chunk.map((p) => (lastTs = Math.max(lastTs + 1, Math.floor((p.t || 0) / 1000))));
  return firstAnswer([
    ...OWN_OSRM.map((base) => async () => {
      const j = await getJson(
        `${base}/match/v1/driving/${chunk.map(fmt).join(";")}` +
          `?overview=full&geometries=geojson&gaps=ignore&tidy=true` +
          `&timestamps=${ts.join(";")}&radiuses=${chunk.map(() => MATCH_RADIUS_M).join(";")}`,
      );
      return toLatLng((j?.matchings || []).flatMap((m) => m.geometry?.coordinates || []));
    }),
    async () =>
      valhallaLine(
        await getJson(`${VALHALLA}/trace_route`, {
          shape: chunk.map((p) => ({ lat: p.lat, lon: p.lng })),
          costing: "auto",
          shape_match: "map_snap",
          directions_type: "none",
          trace_options: { search_radius: MATCH_RADIUS_M },
        }),
      ),
  ]);
}

/** Is every GPS point close to the line? Map matching sometimes leaves a part out. */
export function coversPoints(line, points, maxM = 120) {
  const k = Math.cos((points[0].lat * Math.PI) / 180);
  return points.every((p) =>
    line.some((b, i) => {
      const a = line[Math.max(0, i - 1)];
      const dx = (b[1] - a[1]) * k;
      const dy = b[0] - a[0];
      const len = dx * dx + dy * dy;
      const t = len
        ? Math.min(1, Math.max(0, ((p.lng - a[1]) * k * dx + (p.lat - a[0]) * dy) / len))
        : 0;
      return dist(p, { lat: a[0] + dy * t, lng: a[1] + (b[1] - a[1]) * t }) <= maxM;
    }),
  );
}

/** One piece along the roads; in two halves if a part of it was left out */
async function matchWhole(chunk, again = true) {
  const line = await matchPiece(chunk);
  if (!line || coversPoints(line, chunk)) return line;
  if (!again || chunk.length < 8) return null;
  const half = chunk.length >> 1;
  const parts = [chunk.slice(0, half + 1), chunk.slice(half)];
  const out = [];
  for (const part of parts)
    out.push(...((await matchWhole(part, false)) || part.map((p) => [p.lat, p.lng])));
  return out;
}

async function snap(points) {
  // thin to a manageable number of points (≥ 40 m apart)
  const thin = [];
  for (const p of points)
    if (!thin.length || dist(thin[thin.length - 1], p) >= 40) thin.push(p);
  if (thin[thin.length - 1] !== points[points.length - 1]) thin.push(points[points.length - 1]);
  let use = thin;
  if (use.length > MATCH_MAX_POINTS) {
    const stride = Math.ceil(use.length / MATCH_MAX_POINTS);
    use = use.filter((_, i) => i % stride === 0 || i === use.length - 1);
  }
  if (use.length < 2) return null;

  const out = [];
  let matchedAny = false;
  for (let i = 0; i < use.length - 1; i += MATCH_CHUNK - 1) {
    const chunk = use.slice(i, i + MATCH_CHUNK);
    const piece = await matchWhole(chunk);
    if (piece) matchedAny = true;
    out.push(...(piece || chunk.map((p) => [p.lat, p.lng])).slice(out.length ? 1 : 0)); // raw if unmatched
  }
  return matchedAny ? out : null;
}

/**
 * Snap a recorded GPS path onto roads (map matching).
 * @param points  [{ lat, lng, t }]  oldest → newest
 * @param cacheKey stable id, e.g. `${vehicleId}|${date}|${session}`
 * @returns [[lat, lng], ...] | null
 */
export function snapPathToRoads(points, cacheKey) {
  if (DISABLED || !points || points.length < 2) return Promise.resolve(null);
  return cached(`match|${cacheKey}|${points.length}`, () => snap(points));
}

/**
 * Last minutes of a live bus, on the roads. Everyone who opens the map within a
 * minute gets the same answer; skipped when the free servers have a long line.
 * @param trail points of getTrail()
 * @param tripId a new trip must not get the line of the last one
 */
export function snapTrail(vehicleId, trail, tripId = "") {
  if (DISABLED || !trail || trail.length < 2) return Promise.resolve(null);
  return cached(
    `trail|${vehicleId}|${tripId}`,
    async () => {
      if (isBusy(OWN_OSRM[0] || VALHALLA)) return null;
      const points = trail.map((p) => ({
        lat: Number(p.latitude),
        lng: Number(p.longitude),
        t: p.ts ? Date.parse(p.ts) : 0,
      }));
      const path = await snap(points.slice(-200));
      // until: a newer part of the trail is drawn by the client itself
      return path && { path, until: points[points.length - 1].t };
    },
    60 * 1000,
  );
}
