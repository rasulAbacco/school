// server/src/driver/driver.students.js — who rides this trip, and who was marked
import { prisma } from "../config/db.js";
import {
  ENABLED as ALERTS_ON,
  getParentLanguages,
  ridersForRoute,
  sendBusNotification,
} from "../vehicle/busNotify.service.js";
import { absentStudents } from "../vehicle/busAbsence.service.js";

const MAX_MARKS = 200;
const statusesFor = (session) =>
  session === "DROP" ? ["DROPPED", "ABSENT"] : ["BOARDED", "ABSENT"];

/** Active riders of a route for one session: [{ id, name, stopId, stopName }] */
export async function ridersOf(routeId, session) {
  if (!routeId) return [];
  const rows = await prisma.studentTransport.findMany({
    where: {
      routeId,
      isActive: true,
      pickupType: { in: [session === "DROP" ? "DROP" : "PICKUP", "BOTH"] },
      student: { deletedAt: null, isActive: true },
    },
    select: {
      stopId: true,
      stop: { select: { name: true } },
      student: { select: { id: true, name: true } },
    },
    orderBy: [{ student: { name: "asc" } }, { createdAt: "desc" }],
  });
  const byId = new Map(); // one entry each, also with rows for two academic years
  for (const r of rows)
    if (!byId.has(r.student.id))
      byId.set(r.student.id, {
        id: r.student.id,
        name: r.student.name,
        stopId: r.stopId,
        stopName: r.stop.name,
      });
  return [...byId.values()];
}

/**
 * For the driver's phone: names and stops only, no phone numbers or other
 * details. null = could not be read; the map must work all the same.
 */
export async function studentsOfTrip(trip) {
  try {
    const [riders, marks] = await Promise.all([
      ridersOf(trip.routeId, trip.session),
      prisma.tripStudent.findMany({
        where: { tripId: trip.id },
        select: { studentId: true, status: true },
      }),
    ]);
    const status = new Map(marks.map((m) => [m.studentId, m.status]));
    const away = await absentStudents(riders.map((r) => r.id), trip.session);
    return riders.map((r) => ({
      ...r,
      status: status.get(r.id) || null,
      notComing: away.has(r.id), // the parent said so
    }));
  } catch (err) {
    console.error("[driver students]", err.message);
    return null;
  }
}

/** How many riders do not come today: { PICKUP, DROP } */
export async function notComingCounts(routeId) {
  const count = async (session) =>
    (await absentStudents((await ridersOf(routeId, session)).map((r) => r.id), session)).size;
  try {
    const [PICKUP, DROP] = await Promise.all([count("PICKUP"), count("DROP")]);
    return { PICKUP, DROP };
  } catch (err) {
    console.error("[driver students]", err.message);
    return { PICKUP: 0, DROP: 0 };
  }
}

/**
 * Saves marks and tells the parents. The phone may send the same mark again, or
 * late: an unchanged or older mark changes nothing and sends no message.
 */
export async function markStudents(trip, bus, marks) {
  if (!Array.isArray(marks) || !marks.length || marks.length > MAX_MARKS)
    throw { status: 400, message: `Send 1 to ${MAX_MARKS} students` };
  const riders = new Map((await ridersOf(trip.routeId, trip.session)).map((r) => [r.id, r]));
  const allowed = statusesFor(trip.session);
  const latest = trip.endedAt?.getTime() ?? Date.now();
  const changed = [];
  let ignored = 0;

  for (const m of marks) {
    const rider = riders.get(m?.studentId);
    if (!rider || !allowed.includes(m.status)) {
      ignored++;
      continue;
    }
    // "How long ago" instead of a time: the phone's clock may be wrong
    const at = Date.now() - Math.max(0, Number(m.ago) || 0);
    const markedAt = new Date(Math.min(latest, Math.max(trip.startedAt.getTime(), at)));
    if (await saveMark(trip, rider, m.status, markedAt))
      changed.push({ rider, status: m.status, markedAt });
  }
  // The driver must not wait for push messages
  if (changed.length && ALERTS_ON)
    tellParents(trip, bus, changed).catch((e) => console.error("[driver students] parents:", e.message));
  return { saved: changed.length, ignored };
}

/** true when this changed something */
async function saveMark(trip, rider, status, markedAt) {
  const key = { tripId: trip.id, studentId: rider.id };
  try {
    await prisma.tripStudent.create({
      data: { ...key, schoolId: trip.schoolId, stopId: rider.stopId, status, markedAt },
    });
    return true;
  } catch (err) {
    if (err?.code !== "P2002") throw err;
  }
  const { count } = await prisma.tripStudent.updateMany({
    where: { ...key, status: { not: status }, markedAt: { lte: markedAt } },
    data: { status, markedAt },
  });
  return count > 0;
}

const clock = (d) =>
  d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });

async function tellParents(trip, bus, changed) {
  const byStudent = new Map(changed.map((c) => [c.rider.id, c]));
  const away = await absentStudents([...byStudent.keys()], trip.session);
  const links = (await ridersForRoute(trip.routeId, trip.session)).filter(
    (l) =>
      byStudent.has(l.studentId) &&
      // "Your child is absent" is no news to a parent who said so
      !(byStudent.get(l.studentId).status === "ABSENT" && away.has(l.studentId)),
  );
  const langs = await getParentLanguages(links.map((l) => l.parentId));
  for (const l of links) {
    const { rider, status, markedAt } = byStudent.get(l.studentId);
    await sendBusNotification({
      ...l,
      schoolId: trip.schoolId,
      vehicleId: trip.vehicleId,
      routeId: trip.routeId,
      stopId: rider.stopId,
      session: trip.session,
      lang: langs.get(l.parentId),
      type: `STUDENT_${status}`,
      textKey: `STUDENT_${status}`,
      vars: {
        student: rider.name,
        bus: bus?.regNo || "",
        stop: rider.stopName,
        session: trip.session,
        time: clock(markedAt),
      },
      dedupeKey: `mark|${trip.id}|${l.parentId}|${rider.id}|${status}|${markedAt.getTime()}`,
    }).catch((e) => console.error("[driver students] parent message:", e.message));
  }
}
