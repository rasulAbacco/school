// server/src/driver/driver.location.js
// Validates phone GPS points and stores them. Everything measured during the
// trip is kept; points that must not move the map get a rejectReason.
import { prisma } from "../config/db.js";
import { nudgeLiveTracking } from "../vehicle/liveTracking.service.js";

const num = (v) =>
  v === null || v === undefined || v === "" || !Number.isFinite(Number(v))
    ? null
    : Number(v);

const MAX_ACCURACY_M = Number(process.env.DRIVER_MAX_ACCURACY_M || 100);
const LIVE_MAX_AGE_MS =
  Number(process.env.DRIVER_LIVE_MAX_AGE_SEC || 60) * 1000;
const MAX_SPEED_MS = 45; // 162 km/h — no school bus is faster
const MIN_JUMP_M = 150;
const JUMP_CONFIRM = 3; // 3 fixes in a row at the "new" place → it is real
const ALLOW_MOCK = process.env.DRIVER_ALLOW_MOCK === "1"; // tests only
export const MAX_BATCH = 500;

const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;
const distM = (a, b) => {
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

const isJump = (a, b) => {
  const d = distM(a, b);
  const sec = Math.max(1, Math.abs(b.recordedAt - a.recordedAt) / 1000);
  return (
    d > MIN_JUMP_M + (a.accuracy || 0) + (b.accuracy || 0) &&
    d / sec > MAX_SPEED_MS
  );
};

/** Plugin format (speed m/s, bearing, time) → our row, or null if unusable. */
export function parsePoint(p) {
  const latitude = num(p?.latitude);
  const longitude = num(p?.longitude);
  const time = num(p?.time);
  if (
    latitude === null ||
    longitude === null ||
    time === null ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180 ||
    (latitude === 0 && longitude === 0)
  )
    return null;
  const recordedAt = new Date(time);
  if (Number.isNaN(recordedAt.getTime())) return null;
  const speed = num(p.speed);
  const heading = num(p.bearing);
  return {
    latitude,
    longitude,
    accuracy: num(p.accuracy),
    speed: speed === null || speed < 0 ? null : speed * 3.6,
    heading: heading === null || heading < 0 ? null : heading % 360,
    isMock: p.simulated === true,
    // The native upload and the offline sync send the same measurement time
    eventId: String(Math.round(time)),
    recordedAt,
  };
}

/** Sets rejectReason on each point. `context` = earlier points, oldest first. */
export function assessPoints(points, context = []) {
  let last = null;
  let run = []; // consecutive jump points that agree with each other
  for (const p of [...context, ...points]) {
    const known = context.includes(p);
    if (known) {
      if (!p.rejectReason) {
        last = p;
        run = [];
      } else if (p.rejectReason === "JUMP") {
        run = run.length && isJump(run[run.length - 1], p) ? [p] : [...run, p];
      }
      continue;
    }
    p.rejectReason = null;
    if (p.isMock && !ALLOW_MOCK) {
      p.rejectReason = "MOCK";
      continue;
    }
    if (p.accuracy === null || p.accuracy > MAX_ACCURACY_M) {
      p.rejectReason = "LOW_ACCURACY";
      continue;
    }
    if (last && isJump(last, p)) {
      run = run.length && isJump(run[run.length - 1], p) ? [p] : [...run, p];
      if (run.length < JUMP_CONFIRM) {
        p.rejectReason = "JUMP";
        continue;
      }
    }
    last = p;
    run = [];
  }
  return points;
}

/**
 * Save points for one trip. Returns counts; throws nothing for bad points.
 * Measurement times come from the GPS satellites, so a wrong phone clock is harmless.
 */
export async function ingestPoints({ trip, driver, points }) {
  const now = Date.now();

  // Never store positions from outside the trip (driver privacy)
  const from = trip.startedAt.getTime() - 30 * 1000;
  const to = (trip.endedAt?.getTime() ?? now) + 30 * 1000;
  const seen = new Set();
  const rows = points
    .map(parsePoint)
    .filter((p) => {
      if (!p || p.recordedAt < from || p.recordedAt > to) return false;
      if (seen.has(p.eventId)) return false;
      seen.add(p.eventId);
      return true;
    })
    .sort((a, b) => a.recordedAt - b.recordedAt);
  if (!rows.length) return { accepted: 0, ignored: points.length, rejected: 0 };

  const context = await prisma.driverLocation.findMany({
    where: { tripId: trip.id, recordedAt: { lt: rows[0].recordedAt } },
    orderBy: { recordedAt: "desc" },
    take: 8,
    select: {
      latitude: true,
      longitude: true,
      accuracy: true,
      recordedAt: true,
      rejectReason: true,
    },
  });
  assessPoints(rows, context.reverse());

  const { count } = await prisma.driverLocation.createMany({
    data: rows.map((r) => ({
      ...r,
      tripId: trip.id,
      driverId: driver.id,
      vehicleId: trip.vehicleId,
      schoolId: trip.schoolId,
      isLive: now - r.recordedAt.getTime() <= LIVE_MAX_AGE_MS,
    })),
    skipDuplicates: true,
  });

  const newest = rows[rows.length - 1].recordedAt;
  await prisma.driverTrip.updateMany({
    where: {
      id: trip.id,
      OR: [{ lastPointAt: null }, { lastPointAt: { lt: newest } }],
    },
    data: { lastPointAt: newest },
  });
  if (count) nudgeLiveTracking();
  return {
    accepted: count,
    ignored: points.length - count,
    rejected: rows.filter((r) => r.rejectReason).length,
  };
}
