// server/src/vehicle/busAbsence.service.js
// "Not coming today": a parent tells the bus that the child does not ride.
import { prisma } from "../config/db.js";

const SESSIONS = ["PICKUP", "DROP"];
const DAY_MS = 24 * 60 * 60 * 1000;
export const istDay = (ms = Date.now()) => new Date(ms + 330 * 60 * 1000).toISOString().slice(0, 10);
const openDays = () => [istDay(), istDay(Date.now() + DAY_MS)]; // today and tomorrow

/**
 * Ids of the students who do not ride, as a Set. Never throws: without this
 * table the trip, the list and the alerts must work as before.
 */
export async function absentStudents(studentIds, session, date = istDay()) {
  if (!studentIds.length) return new Set();
  try {
    const rows = await prisma.busAbsence.findMany({
      where: { studentId: { in: studentIds }, date, session },
      select: { studentId: true },
    });
    return new Set(rows.map((r) => r.studentId));
  } catch (err) {
    console.warn("[busAbsence]", err.message);
    return new Set();
  }
}

/** [{ date, PICKUP: bool, DROP: bool }] for today and tomorrow */
export async function absencesOf(studentId) {
  const days = openDays();
  const rows = await prisma.busAbsence.findMany({
    where: { studentId, date: { in: days } },
    select: { date: true, session: true },
  });
  return days.map((date) => ({
    date,
    ...Object.fromEntries(
      SESSIONS.map((s) => [s, rows.some((r) => r.date === date && r.session === s)]),
    ),
  }));
}

export async function setAbsence({ studentId, schoolId, parentId, date, session, notComing }) {
  if (!SESSIONS.includes(session)) throw { status: 400, message: "Choose morning or evening" };
  if (!openDays().includes(date)) throw { status: 400, message: "Choose today or tomorrow" };
  if (typeof notComing !== "boolean") throw { status: 400, message: "notComing must be true or false" };
  const key = { studentId, date, session };
  if (notComing)
    await prisma.busAbsence.upsert({
      where: { studentId_date_session: key },
      create: { ...key, schoolId, parentId },
      update: {},
    });
  else await prisma.busAbsence.deleteMany({ where: key });
  return absencesOf(studentId);
}
