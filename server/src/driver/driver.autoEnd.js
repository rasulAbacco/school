// server/src/driver/driver.autoEnd.js — the driver forgot to press "End trip"
import { prisma } from "../config/db.js";
import { getTripPlan, tripProgress } from "../vehicle/routeEta.service.js";
import { closeTrip } from "./driver.trip.js";

const MIN = 60 * 1000;
const CHECK_MS = MIN;
// Minutes at the school after the round is complete; 0 = never end a trip by itself
const AFTER_FINISH_MIN = Number(process.env.DRIVER_AUTO_END_MIN ?? 10);
const PARKED_MIN = 30; // all stops done, but parked somewhere else than the school
const SILENT_MIN = Number(process.env.DRIVER_TRIP_SILENT_MIN || 180);
const MAX_HOURS = 12;
const SAME_PLACE_M = 200;

const rad = (d) => (d * Math.PI) / 180;
const metres = (a, b) =>
  12742000 *
  Math.asin(
    Math.min(
      1,
      Math.sqrt(
        Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
          Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2,
      ),
    ),
  );

/**
 * Is this trip over, although nobody ended it?
 * A morning bus standing still before the school may have a breakdown with
 * children on board: that trip stays open.
 * @param points [{ lat, lng, t }] oldest → newest   @param stops plan of the trip, travel order
 */
export function roundFinished(points, stops, session, now, afterMin = AFTER_FINISH_MIN) {
  const last = points[points.length - 1];
  const real = stops.map((s, i) => (s.isSchool ? -1 : i)).filter((i) => i >= 0);
  if (!last || !real.length) return false;
  const doneAt = (min, upTo) => {
    const before = points.filter((p) => p.t <= now - min * MIN);
    if (!before.length || tripProgress(before, stops).next < upTo) return false;
    // … and the bus has not driven away since
    return points.every((p) => p.t < now - min * MIN || metres(p, last) <= SAME_PLACE_M);
  };
  const endsAtSchool = stops[stops.length - 1].isSchool;
  return (
    (endsAtSchool && doneAt(afterMin, stops.length)) ||
    ((session === "DROP" || !endsAtSchool) && doneAt(PARKED_MIN, real[real.length - 1] + 1))
  );
}

async function check(trip, now) {
  const quiet = now - (trip.lastPointAt || trip.startedAt).getTime();
  if (now - trip.startedAt.getTime() > MAX_HOURS * 60 * MIN || quiet > SILENT_MIN * MIN)
    return closeTrip(trip.id, { status: "INTERRUPTED", endReason: "TIMEOUT" });
  if (!(AFTER_FINISH_MIN > 0)) return;
  const plan = await getTripPlan(trip.vehicle, { routeId: trip.routeId, session: trip.session });
  if (!plan?.stops.length) return;
  const rows = await prisma.driverLocation.findMany({
    where: { tripId: trip.id, rejectReason: null },
    orderBy: { recordedAt: "asc" },
    select: { latitude: true, longitude: true, recordedAt: true },
  });
  const points = rows.map((r) => ({ lat: r.latitude, lng: r.longitude, t: r.recordedAt.getTime() }));
  if (!roundFinished(points, plan.stops, trip.session, now)) return;
  const last = points[points.length - 1];
  await closeTrip(trip.id, { status: "COMPLETED", endReason: "AUTO", latitude: last.lat, longitude: last.lng });
}

/** One round over all running trips. Safe with several servers: a trip is closed only once. */
export async function endForgottenTrips(now = Date.now()) {
  const trips = await prisma.driverTrip.findMany({
    where: { status: "ACTIVE" },
    include: { vehicle: true },
  });
  for (const trip of trips)
    await check(trip, now).catch((e) => console.error("[auto end]", trip.id, e.message));
}

let timer = null;
export function startAutoEnd() {
  if (timer) return;
  let busy = false;
  timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    await endForgottenTrips().catch((e) => console.error("[auto end]", e.message));
    busy = false;
  }, CHECK_MS);
  timer.unref?.();
}
