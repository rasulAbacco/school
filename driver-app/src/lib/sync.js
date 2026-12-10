// Sends locations that the native service could not send (no internet).
//
// Android writes every location to a log on the phone and marks it sent or
// failed. Here we read that log, upload what is missing and then clear it.
// The server ignores a location it already has, so sending twice is harmless.
// No Capacitor imports: this file is tested with plain Node.

const PAGE = 500; // the server accepts at most 500 locations per request
const IN_FLIGHT_MS = 60 * 1000; // younger "pending" ones are being sent right now
const COUNT_LIMIT = 2000;
const EARLY_MS = 30 * 1000;

/** The trip a location belongs to. trips = [{ id, from }], oldest first. */
export const tripFor = (trips, time) =>
  [...trips].reverse().find((x) => time >= x.from - EARLY_MS) || null;

// Math.abs: the phone's clock may be behind the GPS time
const inFlight = (e, now) => e.status === "pending" && Math.abs(now - e.time) < IN_FLIGHT_MS;
const isUnsent = (e) => e.status !== "sent";

/**
 * log  = { read({ limit, afterId }), clear(upToId) }
 * post = (tripId, points) => server reply; throws { status, offline }
 * Returns { pending, lastSentAt, closed: [tripIds the server has closed] }
 */
export async function syncLog({ log, post, trips, online = true, now = Date.now }) {
  const closed = new Set();
  let lastSentAt = null;
  const sentAt = (time) => {
    if (time > (lastSentAt || 0)) lastSentAt = time;
  };

  while (online) {
    const page = await log.read({ limit: PAGE });
    const busy = page.findIndex((e) => inFlight(e, now()));
    const take = busy < 0 ? page : page.slice(0, busy);
    if (!take.length) break;

    const groups = new Map();
    for (const e of take) {
      if (!isUnsent(e)) {
        sentAt(e.time);
        continue;
      }
      const trip = tripFor(trips, e.time);
      if (!trip) continue; // not part of any trip: never upload it
      if (!groups.has(trip.id)) groups.set(trip.id, []);
      groups.get(trip.id).push(e);
    }

    let failed = false;
    for (const [tripId, points] of groups) {
      try {
        const reply = await post(tripId, points.map(toPoint));
        sentAt(points[points.length - 1].time);
        if (reply?.tripStatus && reply.tripStatus !== "ACTIVE") closed.add(tripId);
      } catch (e) {
        // The server will never take these: drop them. Anything else: keep, retry.
        if (e.status === 410 || e.status === 404 || e.status === 400) {
          if (e.status !== 400) closed.add(tripId);
        } else {
          failed = true;
          break;
        }
      }
    }
    if (failed) break;
    await log.clear(take[take.length - 1].id);
    if (busy >= 0 || page.length < PAGE) break;
  }

  const rest = await log.read({ limit: COUNT_LIMIT });
  for (const e of rest) if (!isUnsent(e)) sentAt(e.time);
  return {
    pending: rest.filter((e) => isUnsent(e) && !inFlight(e, now())).length,
    lastSentAt,
    closed: [...closed],
  };
}

const toPoint = ({ latitude, longitude, accuracy, speed, bearing, simulated, time }) => ({
  latitude, longitude, accuracy, speed, bearing, simulated, time,
});
