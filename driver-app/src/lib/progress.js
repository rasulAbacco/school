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

/**
 * New progress after one GPS position. Returns the same object if nothing changed.
 * A trip is a round from the school. Driving out empty, the bus often passes
 * later stops before the first one: such a stop is only `pending` until the bus
 * reaches another one further on. The school at the end counts only after a stop.
 */
export function advance(progress, fix, stops) {
  if (!fix || fix.accuracy > MAX_ACCURACY_M) return progress;
  let { next, at, pending = -1 } = progress;
  const first = stops.findIndex((s) => !s.isSchool);
  const school = first > 0 ? stops[0] : null;
  if (at >= 0 && stops[at]) {
    if (distance(fix, stops[at]) <= LEAVE_M) return progress;
    at = -1;
  }
  for (let j = next; j < Math.min(stops.length, next + LOOKAHEAD + 1); j++) {
    if (stops[j].isSchool && j > 0 && next <= first) continue;
    if (distance(fix, stops[j]) > ARRIVE_M) continue;
    const onTheWayOut =
      school && next <= first && j > first && !stops[j].isSchool &&
      distance(school, stops[j]) < distance(school, stops[first]);
    if (onTheWayOut && (pending < 0 || j <= pending)) pending = j;
    else {
      at = j;
      next = j + 1;
      pending = -1;
    }
    break;
  }
  if (next === progress.next && at === progress.at && pending === (progress.pending ?? -1)) return progress;
  return pending < 0 ? { next, at } : { next, at, pending };
}

/** What the driver's screen shows: the stop to look at, and the bus's place on the round */
export function stopView(stops, { next, at }) {
  const here = at >= 0 && stops[at] && !(at === 0 && stops[0].isSchool) ? stops[at] : null;
  const index = here ? at : next;
  const stop = stops[index] || null;
  const real = stops.filter((s) => !s.isSchool).length;
  return {
    stop,
    atStop: !!here,
    toSchool: !!stop?.isSchool && index > 0,
    number: stop && !stop.isSchool ? stops.slice(0, index + 1).filter((s) => !s.isSchool).length : null,
    total: real,
  };
}

/** The server saw stops this phone missed (app closed meanwhile), or the other way round. */
export const furthest = (a, b) => (b && b.next > a.next ? { next: b.next, at: b.at } : a);

/** Every place of the round was reached */
export const roundDone = (stops, { next }) => stops.length > 0 && next >= stops.length;

/** What the voice says now: { key, stop } (key of strings.js), or null */
export function announcement(stops, progress, session) {
  if (!stops.length) return null;
  const { stop, atStop, toSchool } = stopView(stops, progress);
  if (!stop) return stops.at(-1).isSchool ? null : { key: "say_done" };
  if (toSchool) return { key: atStop ? "say_finished" : `say_school_${session}` };
  if (stop.isSchool) return null; // still on the way to the start
  return { key: atStop ? "say_at" : "say_next", stop: stop.name };
}
