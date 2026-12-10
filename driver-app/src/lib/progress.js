// Which stop comes next. Same rules as the server (server/src/vehicle/routeEta.service.js),
// done on the phone too so that it also works without internet.
// No Capacitor imports: this file is tested with plain Node.
const ARRIVE_M = 150;
const LEAVE_M = 210; // further out than arriving, so GPS jitter is not a departure
const LOOKAHEAD = 3; // a bus may skip up to 3 stops
const MAX_ACCURACY_M = 100;

const rad = (d) => (d * Math.PI) / 180;
export function distance(a, b) {
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** Direction of travel from a to b, 0–360, 0 = north */
export function direction(a, b) {
  const dLng = rad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(rad(b.lat));
  const x =
    Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
    Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export const START = { next: 0, at: -1 }; // at = stop the bus is standing at, or -1

/** New progress after one GPS position. Returns the same object if nothing changed. */
export function advance(progress, fix, stops) {
  if (!fix || fix.accuracy > MAX_ACCURACY_M) return progress;
  let { next, at } = progress;
  if (at >= 0 && stops[at]) {
    if (distance(fix, stops[at]) <= LEAVE_M) return progress;
    at = -1;
  }
  for (let j = next; j < Math.min(stops.length, next + LOOKAHEAD + 1); j++)
    if (distance(fix, stops[j]) <= ARRIVE_M) {
      at = j;
      next = j + 1;
      break;
    }
  return next === progress.next && at === progress.at ? progress : { next, at };
}

/** The server saw stops this phone missed (app closed meanwhile), or the other way round. */
export const furthest = (a, b) => (b && b.next > a.next ? { next: b.next, at: b.at } : a);
