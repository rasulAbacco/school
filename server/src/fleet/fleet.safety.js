// server/src/fleet/fleet.safety.js — ERP: students on the bus + SOS.
// For Super Admin, Admin and Bus Head, limited to their schools.
import { prisma } from "../config/db.js";
import { ridersOf } from "../driver/driver.students.js";
import { currentDelay } from "../driver/driver.delay.js";
import { absentStudents, istDay } from "../vehicle/busAbsence.service.js";
import { getLatestPhonePoint } from "../vehicle/liveTracking.service.js";
import { handle } from "./fleet.controller.js";
import { schoolIdsInScope } from "./fleet.scope.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const today = istDay;

// GET /api/fleet/boarding?schoolId=&date=YYYY-MM-DD — trips of a day with students
export const listBoarding = handle("[fleet boarding]", async (req, res) => {
  const ids = await schoolIdsInScope(req.user, req.query.schoolId);
  const date = String(req.query.date || today());
  const start = Date.parse(`${date}T00:00:00+05:30`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(start))
    throw { status: 400, message: "Choose a valid date" };
  const trips = await prisma.driverTrip.findMany({
    where: {
      schoolId: { in: ids },
      startedAt: { gte: new Date(start), lt: new Date(start + DAY_MS) },
    },
    select: {
      id: true, session: true, status: true, startedAt: true, endedAt: true, routeId: true, schoolId: true,
      driver: { select: { name: true } },
      vehicle: { select: { regNo: true, vehicleName: true, school: { select: { name: true } } } },
      students: {
        select: { studentId: true, stopId: true, status: true, markedAt: true, student: { select: { name: true } } },
      },
    },
    orderBy: { startedAt: "desc" },
  });
  const stops = new Map(
    (
      await prisma.transportStop.findMany({
        where: { id: { in: trips.flatMap((t) => t.students.map((s) => s.stopId)).filter(Boolean) } },
        select: { id: true, name: true },
      })
    ).map((s) => [s.id, s.name]),
  );
  const data = await Promise.all(
    trips.map(async ({ driver, vehicle, students, ...t }) => {
      const list = students.map((s) => ({
        id: s.studentId,
        name: s.student.name,
        stopName: stops.get(s.stopId) || null,
        status: s.status,
        markedAt: s.markedAt,
      }));
      // Riders change over time, so "not marked" is only known for today
      if (date === today()) {
        const marked = new Set(list.map((s) => s.id));
        for (const r of await ridersOf(t.routeId, t.session))
          if (!marked.has(r.id))
            list.push({ id: r.id, name: r.name, stopName: r.stopName, status: null, markedAt: null });
      }
      list.sort((a, b) => a.name.localeCompare(b.name));
      const away = await absentStudents(list.map((s) => s.id), t.session, date);
      for (const s of list) s.notComing = away.has(s.id); // the parent said so
      return {
        ...t,
        delay: t.status === "ACTIVE" ? await currentDelay(t.id) : null,
        driverName: driver.name,
        regNo: vehicle.regNo,
        busName: vehicle.vehicleName,
        schoolName: vehicle.school.name,
        students: list,
      };
    }),
  );
  res.json({ success: true, date, data });
});

// GET /api/fleet/alerts — open SOS alerts
export const listAlerts = handle("[fleet alerts]", async (req, res) => {
  const ids = await schoolIdsInScope(req.user);
  const rows = await prisma.driverAlert.findMany({
    where: { schoolId: { in: ids }, resolvedAt: null },
    include: {
      trip: {
        select: {
          session: true,
          driver: { select: { name: true, phone: true } },
          vehicle: { select: { id: true, regNo: true, vehicleName: true, school: { select: { name: true } } } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  const data = await Promise.all(
    rows.map(async ({ trip, ...a }) => {
      const now = await getLatestPhonePoint(trip.vehicle).catch(() => null);
      const newer = now && now.ts && new Date(now.ts) > a.createdAt;
      return {
        id: a.id,
        createdAt: a.createdAt,
        seenAt: a.seenAt,
        seenByRole: a.seenByRole,
        latitude: newer ? now.latitude : a.latitude,
        longitude: newer ? now.longitude : a.longitude,
        session: trip.session,
        driverName: trip.driver.name,
        driverPhone: trip.driver.phone,
        regNo: trip.vehicle.regNo,
        busName: trip.vehicle.vehicleName,
        schoolName: trip.vehicle.school.name,
      };
    }),
  );
  res.json({ success: true, data });
});

async function findAlert(req) {
  const ids = await schoolIdsInScope(req.user);
  const alert = await prisma.driverAlert.findFirst({
    where: { id: req.params.id, schoolId: { in: ids } },
    select: { id: true },
  });
  if (!alert) throw { status: 404, message: "SOS not found" };
  return alert.id;
}
const roleOf = (user) => (user.userType === "busHead" ? "BUS_HEAD" : user.role);

// POST /api/fleet/alerts/:id/seen — the driver's phone then shows "seen"
export const seeAlert = handle("[fleet alert seen]", async (req, res) => {
  await prisma.driverAlert.updateMany({
    where: { id: await findAlert(req), seenAt: null },
    data: { seenAt: new Date(), seenByRole: roleOf(req.user), seenById: req.user.id },
  });
  res.json({ success: true });
});

// POST /api/fleet/alerts/:id/resolve
export const resolveAlert = handle("[fleet alert resolve]", async (req, res) => {
  await prisma.driverAlert.updateMany({
    where: { id: await findAlert(req), resolvedAt: null },
    data: { resolvedAt: new Date(), resolvedByRole: roleOf(req.user), resolvedById: req.user.id },
  });
  res.json({ success: true });
});
