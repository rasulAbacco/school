// server/src/driver/driver.delay.js — "Bus is late": the driver taps a reason,
// the parents still waiting for the bus get a message.
import { prisma } from "../config/db.js";
import { getTripPlan, tripProgress } from "../vehicle/routeEta.service.js";
import { absentStudents } from "../vehicle/busAbsence.service.js";
import {
  ENABLED as ALERTS_ON,
  getParentLanguages,
  ridersForRoute,
  sendBusNotification,
} from "../vehicle/busNotify.service.js";

const REASONS = ["TRAFFIC", "BREAKDOWN", "ROAD", "WEATHER", "OTHER"];
const SHOWN_MS = 60 * 60 * 1000;
const MAX_PER_TRIP = 10;

/** Newest delay of a running trip, for the parents' page and the ERP. Never throws. */
export async function currentDelay(tripId) {
  if (!tripId) return null;
  try {
    return await prisma.tripDelay.findFirst({
      where: { tripId, createdAt: { gte: new Date(Date.now() - SHOWN_MS) } },
      orderBy: { createdAt: "desc" },
      select: { reason: true, minutes: true, createdAt: true },
    });
  } catch (err) {
    console.warn("[trip delay]", err.message);
    return null;
  }
}

export async function reportDelay(trip, bus, { id, reason, minutes }) {
  if (typeof id !== "string" || !/^[\w-]{16,64}$/.test(id) || !REASONS.includes(reason))
    throw { status: 400, message: "Choose a reason" };
  if (trip.status !== "ACTIVE") throw { status: 410, code: "TRIP_CLOSED", message: "Trip has ended" };
  const late = Number.isInteger(minutes) && minutes > 0 && minutes <= 180 ? minutes : null;
  if ((await prisma.tripDelay.count({ where: { tripId: trip.id } })) >= MAX_PER_TRIP)
    throw { status: 429, message: "Parents were already told many times on this trip" };
  try {
    await prisma.tripDelay.create({ data: { id, tripId: trip.id, reason, minutes: late } });
  } catch (err) {
    if (err?.code === "P2002") return; // sent twice: parents already know
    throw err;
  }
  // The driver must not wait for push messages
  if (ALERTS_ON)
    tellParents(trip, bus, { id, reason, late }).catch((e) => console.error("[trip delay] parents:", e.message));
}

/** Stops the bus has already left: their parents do not wait any more. */
async function stopsDone(trip, bus) {
  const [plan, points] = await Promise.all([
    getTripPlan(bus, { routeId: trip.routeId, session: trip.session }),
    prisma.driverLocation.findMany({
      where: { tripId: trip.id, rejectReason: null },
      orderBy: { recordedAt: "asc" },
      select: { latitude: true, longitude: true, recordedAt: true },
    }),
  ]);
  const stops = plan?.stops || [];
  const { next, at } = tripProgress(
    points.map((p) => ({ lat: p.latitude, lng: p.longitude, t: p.recordedAt.getTime() })),
    stops,
  );
  return new Set(stops.filter((s, i) => i < next && i !== at).map((s) => s.stopId));
}

async function tellParents(trip, bus, { id, reason, late }) {
  if (!trip.routeId || !bus) return;
  const [all, done] = await Promise.all([
    ridersForRoute(trip.routeId, trip.session),
    stopsDone(trip, bus).catch(() => new Set()),
  ]);
  const absent = await absentStudents(all.map((r) => r.studentId), trip.session);
  const riders = all.filter((r) => !done.has(r.stopId) && !absent.has(r.studentId));
  const langs = await getParentLanguages(riders.map((r) => r.parentId));
  const told = new Set(); // two children on one bus: one message
  for (const r of riders) {
    if (told.has(r.parentId)) continue;
    told.add(r.parentId);
    await sendBusNotification({
      ...r,
      schoolId: trip.schoolId,
      vehicleId: trip.vehicleId,
      routeId: trip.routeId,
      session: trip.session,
      lang: langs.get(r.parentId),
      type: "BUS_LATE",
      textKey: "BUS_LATE",
      vars: { bus: bus.regNo, stop: r.stopName, session: trip.session, reason, late },
      dedupeKey: `late|${id}|${r.parentId}`,
    }).catch((e) => console.error("[trip delay] parent message:", e.message));
  }
}
