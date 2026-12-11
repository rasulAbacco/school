// Keeps the moving bus and its trail ON the road line of the route. GPS gives a
// point every few seconds (or once a minute); a straight line between two of
// them would cut through buildings.
// points: { lat, lng, … }   line: [[lat, lng], …] along the roads
const NEAR_M = 45; // further away than this: the bus left the route
const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;
const metres = (a, b) => {
  const x = rad(b.lng - a.lng) * Math.cos(rad((a.lat + b.lat) / 2));
  return R * Math.hypot(x, rad(b.lat - a.lat));
};

const prepared = new WeakMap(); // line → vertices with their distance from the start
function prepare(line) {
  if (!prepared.has(line)) {
    let sum = 0;
    const v = line.map(([lat, lng]) => ({ lat, lng, at: 0 }));
    for (let i = 1; i < v.length; i++) v[i].at = sum += metres(v[i - 1], v[i]);
    prepared.set(line, v);
  }
  return prepared.get(line);
}

/** Places on the line close to p. A round trip passes many roads twice, so there can be several. */
function places(p, v) {
  const out = [];
  let best = null;
  const k = Math.cos(rad(p.lat));
  for (let i = 1; i < v.length; i++) {
    const a = v[i - 1];
    const dx = (v[i].lng - a.lng) * k;
    const dy = v[i].lat - a.lat;
    const len = dx * dx + dy * dy;
    const t = len ? Math.min(1, Math.max(0, ((p.lng - a.lng) * k * dx + (p.lat - a.lat) * dy) / len)) : 0;
    const c = { lat: a.lat + (v[i].lat - a.lat) * t, lng: a.lng + (v[i].lng - a.lng) * t };
    c.off = metres(p, c);
    c.at = a.at + (v[i].at - a.at) * t;
    if (c.off <= NEAR_M) {
      if (!best || c.off < best.off) best = c;
    } else if (best) {
      out.push(best);
      best = null;
    }
  }
  if (best) out.push(best);
  return out;
}

/** Corners of the road between a and b, then b itself (moved onto the road) */
function between(a, b, v) {
  const direct = metres(a, b);
  let pick = null;
  for (const from of places(a, v))
    for (const to of places(b, v)) {
      const along = Math.abs(to.at - from.at);
      if (along < direct * 0.7 || along > direct * 2.5 + 150) continue;
      const score = along + 3 * (from.off + to.off);
      if (!pick || score < pick.score) pick = { from, to, score };
    }
  if (!pick) return null;
  const { from, to } = pick;
  const [lo, hi] = from.at <= to.at ? [from.at, to.at] : [to.at, from.at];
  const corners = v.filter((x) => x.at > lo + 1 && x.at < hi - 1).map(({ lat, lng }) => ({ lat, lng }));
  if (from.at > to.at) corners.reverse();
  return [...corners, { ...b, lat: to.lat, lng: to.lng }];
}

/** The way through all points: along the line where the bus is on it, straight where it is not */
export function followRoad(start, points, line) {
  if (!line || line.length < 2) return points;
  const v = prepare(line);
  const out = [];
  let from = start;
  for (const p of points) {
    out.push(...((from && between(from, p, v)) || [p]));
    from = out[out.length - 1];
  }
  return out;
}
