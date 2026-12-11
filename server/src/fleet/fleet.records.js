// server/src/fleet/fleet.records.js — ERP: KM, fuel, weekly checks and expenses of the buses.
// Super Admin, Admin and Bus Head see the records of their schools. Only Admin and
// Super Admin approve money and change records; every change is kept.
import { randomUUID } from "node:crypto";
import ExcelJS from "exceljs";
import { prisma } from "../config/db.js";
import { photoUrl, publicRecord, withDetails } from "../driver/driver.records.js";
import { CATEGORIES, CHECKS, TYPES, checkDate, cleanValues, isDay, onceKeyOf, sameValues, totalKm, valuesOf } from "../driver/records.rules.js";
import { handle } from "./fleet.controller.js";
import { schoolIdsInScope } from "./fleet.scope.js";

const PAGE = 50;
const roleOf = (user) => (user.userType === "busHead" ? "BUS_HEAD" : user.role);
const canReview = (user) => user.userType !== "busHead";
const requireReview = (user) => {
  if (!canReview(user)) throw { status: 403, message: "Only an Admin or Super Admin can do this" };
};
const note = (v) => String(v || "").trim().slice(0, 300) || null;

const OPEN_PROBLEMS = { type: "CHECK", problems: { gt: 0 }, solvedAt: null, status: "SAVED" };
const OPEN = {
  EXPENSES: { type: "EXPENSE", status: "PENDING" },
  CORRECTIONS: { changes: { some: { status: "PENDING" } } },
  PROBLEMS: OPEN_PROBLEMS,
};

async function whereOf(req) {
  const { schoolId, vehicleId, driverId, type, status, open, from, to, category } = req.query;
  const and = [{ schoolId: { in: await schoolIdsInScope(req.user, schoolId) } }];
  if (vehicleId) and.push({ vehicleId: String(vehicleId) });
  if (driverId) and.push({ driverId: String(driverId) });
  if (type) {
    if (!TYPES.includes(type)) throw { status: 400, message: "Choose a valid type" };
    and.push({ type });
  }
  if (category) and.push({ category: String(category) });
  if (status) and.push({ status: String(status) });
  if (open) and.push(OPEN[open] || { OR: Object.values(OPEN) });
  for (const [key, value] of [["gte", from], ["lte", to]]) {
    if (!value) continue;
    if (!isDay(value)) throw { status: 400, message: "Choose a valid date" };
    and.push({ date: { [key]: value } });
  }
  return { AND: and };
}

// GET /api/fleet/records?schoolId&vehicleId&driverId&type&category&status&open&from&to&page
export const listRecords = handle("[fleet records]", async (req, res) => {
  const where = await whereOf(req);
  const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
  const [total, rows] = await Promise.all([
    prisma.vehicleRecord.count({ where }),
    prisma.vehicleRecord.findMany({
      where,
      include: { ...withDetails, school: { select: { name: true } } },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * PAGE,
      take: PAGE,
    }),
  ]);
  res.json({
    success: true,
    data: rows.map(({ school, ...r }) => ({ ...publicRecord(r), schoolName: school.name })),
    total, page, pageSize: PAGE, canReview: canReview(req.user),
  });
});

// GET /api/fleet/records/open?schoolId= — how many wait for somebody (menu badge)
export const countOpen = handle("[fleet records open]", async (req, res) => {
  const ids = await schoolIdsInScope(req.user, req.query.schoolId);
  const count = (more) => prisma.vehicleRecord.count({ where: { schoolId: { in: ids }, ...more } });
  const [expenses, corrections, problems, newest] = await Promise.all([
    count(OPEN.EXPENSES),
    count(OPEN.CORRECTIONS),
    count(OPEN_PROBLEMS),
    prisma.vehicleRecord.findFirst({
      where: { schoolId: { in: ids }, ...OPEN_PROBLEMS },
      orderBy: { createdAt: "desc" },
      select: { id: true, regNo: true, driverName: true, checks: true, createdAt: true },
    }),
  ]);
  const newestProblem = newest && { ...newest, checks: undefined, items: problemItems(newest.checks) };
  res.json({ success: true, data: { expenses, corrections, problems, newestProblem } });
});
const problemItems = (checks) => Object.keys(CHECKS).filter((k) => checks?.[k] && checks[k].value !== CHECKS[k][0]);

async function findRecord(req) {
  const ids = await schoolIdsInScope(req.user);
  const record = await prisma.vehicleRecord.findFirst({ where: { id: req.params.id, schoolId: { in: ids } }, include: withDetails });
  if (!record) throw { status: 404, message: "Record not found" };
  return record;
}
/** Login tokens hold no name */
async function staffName(role, id) {
  if (!id) return null;
  const table = role === "SUPER_ADMIN" ? prisma.superAdmin : role === "BUS_HEAD" ? prisma.busHead : prisma.user;
  return (await table.findUnique({ where: { id }, select: { name: true } }))?.name || null;
}
async function fullRecord(id) {
  const { school, photos, ...record } = await prisma.vehicleRecord.findUniqueOrThrow({
    where: { id },
    include: { ...withDetails, photos: { orderBy: { createdAt: "asc" } }, school: { select: { name: true } } },
  });
  return {
    ...publicRecord({ ...record, photos: undefined }),
    schoolName: school.name,
    reviewedBy: await staffName(record.reviewedByRole, record.reviewedById),
    solvedBy: await staffName(record.solvedByRole, record.solvedById),
    changes: record.changes.map(({ byId: _b, reviewedById: _r, ...c }) => c),
    photos: await Promise.all(photos.map(async (p) => ({ id: p.id, slot: p.slot, url: await photoUrl(p.key) }))),
  };
}

// GET /api/fleet/records/:id
export const getRecord = handle("[fleet record]", async (req, res) => {
  const { id } = await findRecord(req);
  res.json({ success: true, data: await fullRecord(id), canReview: canReview(req.user) });
});

// POST /api/fleet/records/:id/review { status: APPROVED | REJECTED, note }
// REJECTED takes any record out of the totals; a KM reading or check can then be entered again
export const reviewRecord = handle("[fleet record review]", async (req, res) => {
  requireReview(req.user);
  const { status } = req.body || {};
  if (!["APPROVED", "REJECTED"].includes(status)) throw { status: 400, message: "Choose approve or reject" };
  const record = await findRecord(req);
  const ok = status === "APPROVED";
  try {
    await prisma.vehicleRecord.update({
      where: { id: record.id },
      data: {
        status: ok && record.type !== "EXPENSE" ? "SAVED" : status,
        onceKey: ok ? onceKeyOf(record.type, record.vehicleId, record.date) : null,
        reviewedAt: new Date(), reviewedByRole: roleOf(req.user), reviewedById: req.user.id, reviewNote: note(req.body.note),
      },
    });
  } catch (err) {
    if (err?.code !== "P2002") throw err;
    throw { status: 409, message: "There is already a newer record for this bus and time" };
  }
  res.json({ success: true, data: await fullRecord(record.id) });
});

// POST /api/fleet/records/:id/solved { note } — the problems of a weekly check are repaired
export const solveProblems = handle("[fleet record solved]", async (req, res) => {
  const record = await findRecord(req);
  if (record.type !== "CHECK" || !record.problems) throw { status: 400, message: "This record has no problems" };
  await prisma.vehicleRecord.updateMany({
    where: { id: record.id, solvedAt: null },
    data: { solvedAt: new Date(), solvedByRole: roleOf(req.user), solvedById: req.user.id, solvedNote: note(req.body?.note) },
  });
  res.json({ success: true, data: await fullRecord(record.id) });
});

/** Puts checked values into the record, only while it is still as it was read */
function applyValues(tx, record, after) {
  return tx.vehicleRecord.updateMany({
    where: { id: record.id, updatedAt: record.updatedAt },
    data: {
      ...after,
      // New problems have to be looked at again
      ...(record.type === "CHECK" && after.problems > record.problems ? { solvedAt: null, solvedByRole: null, solvedById: null, solvedNote: null } : {}),
    },
  });
}
const changed = { status: 409, message: "This record was changed in the meantime. Open it again." };

// PATCH /api/fleet/records/:id { values, reason }
export const correctRecord = handle("[fleet record correct]", async (req, res) => {
  requireReview(req.user);
  const record = await findRecord(req);
  const before = valuesOf(record);
  const after = {
    ...before,
    ...cleanValues(record.type, req.body?.values),
    ...("date" in before ? { date: checkDate(req.body?.values?.date ?? record.date) } : {}),
  };
  if (!sameValues(before, after)) {
    const byName = await staffName(roleOf(req.user), req.user.id);
    await prisma.$transaction(async (tx) => {
      const { count } = await applyValues(tx, record, after);
      if (!count) throw changed;
      await tx.vehicleRecordChange.create({
        data: {
          id: randomUUID(), recordId: record.id, byRole: roleOf(req.user), byId: req.user.id, byName,
          reason: note(req.body.reason), before, after,
          status: "APPROVED", reviewedAt: new Date(), reviewedByRole: roleOf(req.user), reviewedById: req.user.id,
        },
      });
    });
  }
  res.json({ success: true, data: await fullRecord(record.id) });
});

// POST /api/fleet/records/:id/corrections/:changeId { status: APPROVED | REJECTED }
export const reviewCorrection = handle("[fleet correction]", async (req, res) => {
  requireReview(req.user);
  const { status } = req.body || {};
  if (!["APPROVED", "REJECTED"].includes(status)) throw { status: 400, message: "Choose approve or reject" };
  const record = await findRecord(req);
  const change = record.changes.find((c) => c.id === req.params.changeId);
  if (!change || change.status !== "PENDING") throw { status: 409, message: "This correction is not open any more" };
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.vehicleRecordChange.updateMany({
      where: { id: change.id, status: "PENDING" },
      data: { status, reviewedAt: new Date(), reviewedByRole: roleOf(req.user), reviewedById: req.user.id },
    });
    if (!count) throw changed;
    if (status !== "APPROVED") return;
    // Only what the driver changed: the rest may have been corrected by the school since
    const wanted = Object.fromEntries(Object.entries(change.after).filter(([k, v]) => !sameValues({ v }, { v: change.before[k] })));
    const next = { ...valuesOf(record), ...wanted };
    const after = { ...next, ...cleanValues(record.type, next) };
    if (!(await applyValues(tx, record, after)).count) throw changed;
  });
  res.json({ success: true, data: await fullRecord(record.id) });
});

// ── Monthly and yearly report ────────────────────────────────────────────────
const round = (n, digits = 2) => Math.round(n * 10 ** digits) / 10 ** digits;
const blank = () => ({
  km: 0, days: 0, litres: 0, fuel: 0, expense: 0, pending: 0, checks: 0, problems: 0, openProblems: 0,
  categories: Object.fromEntries(CATEGORIES.map((c) => [c, 0])),
});
function add(sum, r) {
  if (r.status === "REJECTED") return;
  const amount = Number(r.amount || 0);
  if (r.type === "KM" && totalKm(r) !== null) {
    sum.km += totalKm(r);
    sum.days++;
  } else if (r.type === "FUEL") {
    sum.litres += Number(r.litres);
    sum.fuel += amount;
  } else if (r.type === "EXPENSE" && r.status === "PENDING") sum.pending += amount;
  else if (r.type === "EXPENSE") {
    sum.expense += amount;
    sum.categories[r.category] += amount;
  } else if (r.type === "CHECK") {
    sum.checks++;
    sum.problems += r.problems;
    if (r.problems && !r.solvedAt) sum.openProblems++;
  }
}
/** Approved expenses only; what still waits is shown next to it */
const finish = (s) => ({
  ...s,
  litres: round(s.litres), fuel: round(s.fuel), expense: round(s.expense), pending: round(s.pending),
  total: round(s.fuel + s.expense),
  kmPerLitre: s.litres && s.km ? round(s.km / s.litres) : null,
  costPerKm: s.km ? round((s.fuel + s.expense) / s.km) : null,
  categories: Object.fromEntries(Object.entries(s.categories).map(([k, v]) => [k, round(v)])),
});

async function buildReport(req) {
  const period = String(req.query.period || "");
  const year = /^\d{4}$/.test(period);
  if (!year && !isDay(`${period}-01`)) throw { status: 400, message: "Choose a valid month or year" };
  const ids = await schoolIdsInScope(req.user, req.query.schoolId);
  const where = {
    schoolId: { in: ids },
    date: { startsWith: `${period}-` },
    ...(req.query.vehicleId ? { vehicleId: String(req.query.vehicleId) } : {}),
  };
  const [rows, vehicles] = await Promise.all([
    prisma.vehicleRecord.findMany({ where, include: { school: { select: { name: true } } }, orderBy: [{ date: "asc" }, { createdAt: "asc" }] }),
    prisma.schoolVehicle.findMany({
      where: { schoolId: { in: ids }, isActive: true, ...(req.query.vehicleId ? { id: String(req.query.vehicleId) } : {}) },
      select: { id: true, regNo: true, vehicleName: true, schoolId: true, school: { select: { name: true } } },
    }),
  ]);
  const total = blank();
  const buses = new Map(vehicles.map((v) => [v.id, { vehicleId: v.id, regNo: v.regNo, name: v.vehicleName, schoolName: v.school.name, ...blank() }]));
  const periods = new Map();
  if (year) for (let m = 1; m <= 12; m++) periods.set(`${period}-${String(m).padStart(2, "0")}`, blank());
  else for (let d = 1; d <= new Date(Date.UTC(+period.slice(0, 4), +period.slice(5), 0)).getUTCDate(); d++) periods.set(`${period}-${String(d).padStart(2, "0")}`, blank());
  for (const r of rows) {
    const key = r.vehicleId || `${r.schoolId}:${r.regNo}`; // a bus that was removed since
    if (!buses.has(key)) buses.set(key, { vehicleId: r.vehicleId, regNo: r.regNo, name: null, schoolName: r.school.name, ...blank() });
    add(buses.get(key), r);
    add(total, r);
    add(periods.get(year ? r.date.slice(0, 7) : r.date), r);
  }
  return {
    period, year, rows,
    total: finish(total),
    vehicles: [...buses.values()].map(finish).sort((a, b) => a.schoolName.localeCompare(b.schoolName) || a.regNo.localeCompare(b.regNo)),
    periods: [...periods].map(([key, sum]) => ({ key, ...finish(sum) })),
  };
}

// GET /api/fleet/records/report?period=2026-12|2026&schoolId=&vehicleId=
export const report = handle("[fleet report]", async (req, res) => {
  const { rows: _rows, ...data } = await buildReport(req);
  res.json({ success: true, data });
});

// ── Excel ────────────────────────────────────────────────────────────────────
const words = (s) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replaceAll("_", " ") : "");
const NAMES = { TYRE: "Tyre replacement", PUNCTURE: "Puncture repair", WASHING: "Vehicle washing", REPAIR: "General repair", TOLL: "Toll charges", PARKING: "Parking charges", EMERGENCY: "Emergency repair", UPI: "UPI", CHANGE: "Change required" };
const nameOf = (s) => NAMES[s] || words(s);
/** Text a driver typed must never run as a formula in Excel */
const safe = (v) => (typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
const SUMS = [
  ["KM", "km"], ["Days driven", "days"], ["Fuel (litres)", "litres"], ["Fuel (₹)", "fuel"], ["Other expenses, approved (₹)", "expense"],
  ["Total (₹)", "total"], ["KM per litre", "kmPerLitre"], ["Cost per KM (₹)", "costPerKm"], ["Expenses not approved yet (₹)", "pending"],
  ["Weekly checks", "checks"], ["Problems found", "problems"],
];

// GET /api/fleet/records/report.xlsx?period=…
export const reportFile = handle("[fleet report file]", async (req, res) => {
  const { period, year, rows, vehicles, periods, total } = await buildReport(req);
  const book = new ExcelJS.Workbook();
  const sheet = (name, columns, data, sums) => {
    const ws = book.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = columns.map(([header, , width]) => ({ header, width: width || Math.max(12, header.length + 2) }));
    ws.getRow(1).font = { bold: true };
    for (const r of data) ws.addRow(columns.map(([, get]) => safe(typeof get === "function" ? get(r) : r[get]) ?? null));
    if (sums) ws.addRow(["Total", ...columns.slice(1).map(([, get]) => sums[get] ?? null)]).font = { bold: true };
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  };
  const of = (type) => rows.filter((r) => r.type === type);
  const first = [["Date", "date", 12], ["Bus", "regNo", 15], ["School", (r) => r.school.name, 24], ["Driver", "driverName", 20]];
  const statusOf = (r) => ({ SAVED: "", PENDING: "Waiting for approval", APPROVED: "Approved", REJECTED: "Rejected, not counted" })[r.status];
  const amount = (r) => Number(r.amount);
  sheet("By bus", [["Bus", "regNo", 15], ["School", "schoolName", 24], ...SUMS], vehicles, total);
  sheet(year ? "By month" : "By day", [[year ? "Month" : "Date", "key", 12], ...SUMS], periods, total);
  sheet("Expense types", [["Bus", "regNo", 15], ...CATEGORIES.map((c) => [nameOf(c), (v) => v.categories?.[c]])], [...vehicles, { regNo: "Total", categories: total.categories }]);
  sheet("KM", [...first, ["Starting KM", "startKm"], ["Ending KM", "endKm"], ["Total KM", totalKm], ["Remarks", "remarks", 30], ["Status", statusOf, 22]], of("KM"));
  sheet("Fuel", [
    ...first, ["Time", "time"], ["Fuel", (r) => nameOf(r.fuelType)], ["Litres", (r) => Number(r.litres)], ["Amount (₹)", amount],
    ["Price per litre (₹)", (r) => round(r.amount / r.litres)], ["Paid by", (r) => nameOf(r.payment)], ["Petrol pump", "place", 24], ["Meter KM", "odometer"], ["Remarks", "remarks", 30], ["Status", statusOf, 22],
  ], of("FUEL"));
  sheet("Expenses", [
    ...first, ["Time", "time"], ["Type", (r) => nameOf(r.category), 20], ["Amount (₹)", amount], ["Paid by", (r) => nameOf(r.payment)], ["Shop", "place", 24],
    ["Description", "description", 30], ["Meter KM", "odometer"], ["Remarks", "remarks", 30], ["Status", statusOf, 22], ["School's note", "reviewNote", 30],
  ], of("EXPENSE"));
  sheet("Weekly checks", [
    ...first, ["Problems", "problems"], ["Repaired", (r) => (r.problems ? (r.solvedAt ? "Yes" : "No") : "")],
    ...Object.keys(CHECKS).map((k) => [nameOf(k), (r) => [nameOf(r.checks?.[k]?.value), r.checks?.[k]?.note].filter(Boolean).join(": "), 18]),
    ["Remarks", "remarks", 30], ["Status", statusOf, 22],
  ], of("CHECK"));
  const file = await book.xlsx.writeBuffer();
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="bus-report-${period}.xlsx"`);
  res.send(Buffer.from(file));
});
