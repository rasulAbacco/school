// server/test/records.test.js — KM, fuel, weekly checks and expenses, end to end.
// Needs an EMPTY THROWAWAY database (never the live one):
//   TEST_DATABASE_URL=postgresql://… npm test
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import sharp from "sharp";
import ExcelJS from "exceljs";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("Set TEST_DATABASE_URL to a throwaway database");
const uploads = new Map(); // fake cloud storage, never the real one
let cloudDown = false;
const storage = http.createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    if (cloudDown) return res.writeHead(403).end();
    uploads.set(decodeURIComponent(req.url.split("?")[0]), Buffer.concat(chunks));
    res.end();
  });
});
await new Promise((r) => storage.listen(0, "127.0.0.1", r));
Object.assign(process.env, {
  R2_ENDPOINT: `http://127.0.0.1:${storage.address().port}`,
  R2_BUCKET: "test", R2_ACCESS_KEY: "test", R2_SECRET_KEY: "test",
  DATABASE_URL: url, JWT_SECRET: "test-secret", ROUTING_DISABLED: "1", GPS_API_TOKEN: "", CLIENT_ORIGIN: "http://localhost:5173",
});
console.log = () => {};
console.error = () => {};
const { prisma } = await import("../src/config/db.js");
const { default: app } = await import("../src/app.js");
const rules = await import("../src/driver/records.rules.js");

let base, server, f;
const tag = `r${Date.now().toString(36)}`;
const sign = (p) => jwt.sign(p, process.env.JWT_SECRET, { expiresIn: "1h" });
const call = async (token, method, path, body, type = "application/json") => {
  const res = await fetch(base + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": type } : {}) },
    body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body),
  });
  const buffer = Buffer.from(await res.arrayBuffer());
  const json = res.headers.get("content-type")?.includes("json") ? JSON.parse(buffer) : {};
  return { status: res.status, ...json, buffer };
};
const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.parse(`${today()}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);
const good = () => Object.fromEntries(Object.entries(rules.CHECKS).map(([k, [value]]) => [k, { value }]));
const add = (who, record) => call(f[who], "POST", "/api/driver/records", { id: randomUUID(), date: today(), vehicleId: f.bus.id, createdAt: new Date().toISOString(), ...record });
const fuel = { type: "FUEL", time: "09:30", fuelType: "DIESEL", litres: "30.5", amount: "2800", payment: "CASH", odometer: "45210" };
const toll = { type: "EXPENSE", category: "TOLL", amount: "120", payment: "UPI" };

before(async () => {
  const type = Object.values((await import("@prisma/client")).SchoolType)[0];
  const uni = (n) => prisma.university.create({ data: { name: n, code: `${n}${tag}` } });
  const [u1, u2] = [await uni("A"), await uni("B")];
  const school = (u, c) => prisma.school.create({ data: { name: `School ${c}`, code: `${c}${tag}`, type, universityId: u.id } });
  const [a, b, x] = [await school(u1, "a"), await school(u1, "b"), await school(u2, "x")];
  const bus = (s, regNo) => prisma.schoolVehicle.create({ data: { schoolId: s.id, regNo } });
  const [busA, busB, busX] = [await bus(a, "AP1"), await bus(b, "AP2"), await bus(x, "AP9")];
  let n = 0;
  const driver = async (s, v, name) => {
    const d = await prisma.driver.create({ data: { name, phone: String(7000000000 + (Date.now() % 1e8) * 10 + n++), password: "x", schoolId: s.id, vehicleId: v.id } });
    return { id: d.id, token: sign({ id: d.id, userType: "driver", role: "DRIVER", tv: 0 }) };
  };
  const [d1, d2, dx] = [await driver(a, busA, "Ravi"), await driver(a, busA, "=Suresh"), await driver(x, busX, "Other")];
  const busHead = await prisma.busHead.create({ data: { name: "BH", phone: `92${Date.now()}`.slice(0, 13), password: "x", accessType: "SINGLE_SCHOOL", universityId: u1.id, schoolId: a.id } });
  // The same contents as real login tokens
  const { id: officeId } = await prisma.user.create({ data: { name: "Office", email: `o${tag}@t.test`, password: "x", role: "ADMIN", schoolId: a.id } });
  const staff = (role, s, u) => sign({ id: officeId, role, userType: "staff", schoolId: s.id, universityId: u.id });
  const boss = async (u) => sign({ id: (await prisma.superAdmin.create({ data: { name: "Boss", email: `${u.code}${tag}@t.test`, password: "x", universityId: u.id } })).id, role: "SUPER_ADMIN", userType: "superAdmin", universityId: u.id });
  f = {
    a, b, x, bus: busA, busB, busX, d1Id: d1.id,
    d1: d1.token, d2: d2.token, dx: dx.token,
    admin: staff("ADMIN", a, u1), adminB: staff("ADMIN", b, u1), superAdmin: await boss(u1), otherSuper: await boss(u2),
    teacher: staff("TEACHER", a, u1),
    busHead: sign({ id: busHead.id, role: "BUS_HEAD", userType: "busHead", schoolId: a.id, universityId: u1.id }),
  };
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  storage.close();
  await prisma.$disconnect();
});

test("the driver app and the server have the same lists", async () => {
  const phone = await import("../../driver-app/src/lib/records.js");
  for (const k of ["TYPES", "FUELS", "PAYMENTS", "CATEGORIES", "CHECKS"]) assert.deepEqual(phone[k], rules[k], k);
  assert.equal(phone.weekOf("2026-12-13"), rules.weekOf("2026-12-13"));
});

test("KM: start and end apart, by two drivers, once per day, safe to send twice", async () => {
  const start = { type: "KM", id: randomUUID(), startKm: "45210" };
  const first = await add("d1", start);
  assert.equal(first.status, 200, first.message);
  assert.equal((await add("d1", start)).data.id, first.data.id, "sent twice");
  assert.equal((await add("d2", { type: "KM", endKm: "45200" })).code, "END_LESS");
  const end = await add("d2", { type: "KM", endKm: 45290, remarks: "Long way" });
  assert.deepEqual([end.data.id, end.data.startKm, end.data.endKm, end.data.remarks], [first.data.id, 45210, 45290, "Long way"]);
  const late = await add("d1", { type: "KM", endKm: 45300 });
  assert.deepEqual([late.status, late.code], [409, "KM_DONE"]);
  // both at the same moment: one record
  const both = await Promise.all([add("d1", { type: "KM", date: daysAgo(1), startKm: 45100 }), add("d2", { type: "KM", date: daysAgo(1), endKm: 45210 })]);
  assert.deepEqual(both.map((r) => r.status), [200, 200]);
  assert.equal(await prisma.vehicleRecord.count({ where: { vehicleId: f.bus.id, type: "KM" } }), 2);
});

test("wrong values are refused with a code the app knows", async () => {
  const code = async (r) => (await add("d1", r)).code;
  assert.equal(await code({ ...fuel, date: daysAgo(-2) }), "BAD_DATE");
  assert.equal(await code({ ...fuel, date: "2026-02-31" }), "BAD_DATE");
  assert.equal(await code({ ...fuel, litres: "0" }), "BAD_RECORD");
  assert.equal(await code({ ...fuel, amount: "-5" }), "BAD_RECORD");
  assert.equal(await code({ ...toll, category: "GIFT" }), "BAD_RECORD");
  assert.equal(await code({ type: "KM", startKm: "12.5" }), "BAD_RECORD");
  assert.equal(await code({ type: "CHECK", checks: { TYRES: { value: "GOOD" } } }), "BAD_RECORD");
  assert.equal(await code({ ...fuel, vehicleId: f.busX.id }), "NO_BUS");
  assert.equal(await code({ ...fuel, id: "x" }), "BAD_RECORD");
});

test("fuel: several a day; a photo is stored privately and once", async () => {
  const one = await add("d1", fuel);
  assert.deepEqual([one.data.litres, one.data.amount, one.data.status], [30.5, 2800, "SAVED"]);
  assert.equal((await add("d1", { ...fuel, amount: 500, litres: 5 })).status, 200);
  const jpeg = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#369" } }).withExif({ IFD0: { Copyright: "secret-place" } }).jpeg().toBuffer();
  const id = randomUUID();
  const send = (who, body, slot = "BILL") => call(f[who], "POST", `/api/driver/records/${one.data.id}/photos?id=${id}&slot=${slot}`, body, "image/jpeg");
  cloudDown = true;
  const down = await send("d1", jpeg);
  assert.deepEqual([down.status, down.code], [500, undefined], "no code: the phone tries again");
  cloudDown = false;
  assert.equal((await send("d1", Buffer.from("<script>"))).code, "BAD_RECORD");
  assert.equal((await send("d1", jpeg, "../x")).code, "BAD_RECORD");
  assert.equal((await send("d2", jpeg)).code, "NOT_FOUND", "fuel of another driver");
  assert.equal((await send("d1", jpeg)).data.photos.length, 1);
  assert.equal((await send("d1", jpeg)).data.photos.length, 1);
  const [, file] = [...uploads].find(([k]) => k.includes(id));
  assert.equal((await sharp(file).metadata()).width, 1600);
  assert.ok(!file.includes("secret-place"), "hidden data of the phone is gone");
  const link = await call(f.d1, "GET", `/api/driver/records/photos/${id}`);
  assert.match(link.data.url, /X-Amz-Signature/);
  assert.equal((await call(f.dx, "GET", `/api/driver/records/photos/${id}`)).status, 404);
  const seen = await call(f.admin, "GET", `/api/fleet/records/${one.data.id}`);
  assert.match(seen.data.photos[0].url, /X-Amz-Signature/);
});

test("weekly check: once a week, problems reach the school until they are repaired", async () => {
  const checks = { ...good(), BRAKES: { value: "PROBLEM", note: "Noise" }, HORN: { value: "WORKING", note: "ignored" } };
  const sent = await add("d1", { type: "CHECK", checks });
  assert.deepEqual([sent.status, sent.data.problems, sent.data.checks.BRAKES.note, sent.data.checks.HORN.note], [200, 1, "Noise", undefined]);
  assert.equal((await add("d2", { type: "CHECK", checks: good(), date: rules.weekOf(today()) })).code, "CHECK_DONE");
  assert.equal((await add("d2", { type: "CHECK", checks: good(), date: daysAgo(7) })).status, 200);
  const open = await call(f.busHead, "GET", "/api/fleet/records/open");
  assert.deepEqual([open.data.problems, open.data.newestProblem.items, open.data.newestProblem.regNo], [1, ["BRAKES"], "AP1"]);
  assert.equal((await call(f.busHead, "POST", `/api/fleet/records/${sent.data.id}/solved`, { note: "New pads" })).data.solvedBy, "BH");
  assert.equal((await call(f.admin, "GET", "/api/fleet/records/open")).data.problems, 0);
});

test("expenses: the admin approves or rejects, a Bus Head only looks", async () => {
  const [one, two] = [(await add("d1", toll)).data, (await add("d1", { ...toll, amount: 900, category: "TYRE" })).data];
  assert.equal(one.status, "PENDING");
  const review = (who, id, status, note) => call(f[who], "POST", `/api/fleet/records/${id}/review`, { status, note });
  assert.equal((await review("busHead", one.id, "APPROVED")).status, 403);
  assert.equal((await review("adminB", one.id, "APPROVED")).status, 404);
  assert.equal((await review("teacher", one.id, "APPROVED")).status, 403);
  assert.equal((await review("admin", one.id, "APPROVED")).data.status, "APPROVED");
  assert.equal((await review("superAdmin", two.id, "REJECTED", "No bill")).data.reviewNote, "No bill");
  assert.equal((await call(f.admin, "GET", `/api/fleet/records/${two.id}`)).data.reviewedBy, "Boss");
  const mine = (await call(f.d1, "GET", `/api/driver/records?month=${today().slice(0, 7)}`)).data;
  assert.equal(mine.find((r) => r.id === two.id).reviewNote, "No bill");
  assert.ok(mine.every((r) => !("schoolId" in r) && !("changes" in r) && !("onceKey" in r)));
});

test("corrections: asked by the driver, decided by the school, all kept", async () => {
  const { id } = (await add("d1", { ...fuel, amount: 28000 })).data;
  const ask = (values, who = "d1") => call(f[who], "POST", `/api/driver/records/${id}/corrections`, { id: randomUUID(), values: { ...fuel, ...values }, reason: "One zero too much" });
  assert.equal((await ask({}, "d2")).code, "NOT_FOUND");
  const asked = await ask({ amount: 2700 });
  assert.deepEqual([asked.data.amount, asked.data.correction.status], [28000, "PENDING"], "nothing changes yet");
  await ask({ amount: 2800 }); // the newest question counts
  let full = (await call(f.admin, "GET", `/api/fleet/records/${id}`)).data;
  const pending = full.changes.filter((c) => c.status === "PENDING");
  assert.equal(pending.length, 1);
  // the school corrected something else in the meantime: that stays
  await call(f.admin, "PATCH", `/api/fleet/records/${id}`, { values: { ...fuel, amount: 28000, place: "HP Pump" }, reason: "Pump added" });
  const decide = (who, changeId) => call(f[who], "POST", `/api/fleet/records/${id}/corrections/${changeId}`, { status: "APPROVED" });
  assert.equal((await decide("busHead", pending[0].id)).status, 403);
  full = (await decide("admin", pending[0].id)).data;
  assert.deepEqual([full.amount, full.place, full.correction], [2800, "HP Pump", null]);
  assert.equal((await decide("admin", pending[0].id)).status, 409);
  assert.deepEqual(full.changes.map((c) => [c.byRole, c.byName, c.status, c.before.amount, c.after.amount]), [["ADMIN", "Office", "APPROVED", 28000, 28000], ["DRIVER", "Ravi", "APPROVED", 28000, 2800]]);
  // changed on the phone after the first answer was lost: becomes a question, not a second record
  const r = { ...toll, id: randomUUID(), date: today() };
  await add("d1", r);
  assert.equal((await add("d1", { ...r, amount: 130 })).data.correction.status, "PENDING");
});

test("a rejected KM record is not counted and can be entered again", async () => {
  const date = daysAgo(3);
  const { id } = (await add("d1", { type: "KM", date, startKm: 1, endKm: 999999 })).data;
  const review = (status) => call(f.admin, "POST", `/api/fleet/records/${id}/review`, { status });
  assert.equal((await review("REJECTED")).data.status, "REJECTED");
  const next = await add("d1", { type: "KM", date, startKm: 44900, endKm: 45000 });
  assert.notEqual(next.data.id, id);
  assert.equal((await review("APPROVED")).status, 409);
});

test("every school sees only its own records; filters and pages", async () => {
  const list = (who, q = "") => call(f[who], "GET", `/api/fleet/records?${q}`);
  const all = await list("superAdmin");
  assert.ok(all.total > 8);
  assert.equal((await list("admin")).total, all.total);
  assert.equal((await list("adminB")).total, 0);
  assert.equal((await list("otherSuper")).total, 0);
  assert.equal((await list("otherSuper", `vehicleId=${f.bus.id}`)).total, 0);
  assert.equal((await list("admin", `schoolId=${f.b.id}`)).status, 403);
  assert.equal((await list("teacher")).status, 403);
  assert.equal((await list("d1")).status, 403, "a driver login is useless in the ERP");
  assert.equal((await call(f.admin, "GET", "/api/driver/records?month=2026-12")).status, 401);
  assert.equal((await list("busHead")).canReview, false);
  assert.ok((await list("admin", "type=FUEL")).data.every((r) => r.type === "FUEL"));
  assert.equal((await list("admin", `type=FUEL&driverId=${f.d1Id}&from=${today()}&to=${today()}`)).total, 3);
  assert.equal((await list("admin", "open=CORRECTIONS")).total, 1);
  assert.equal((await list("admin", "category=TOLL&status=APPROVED")).total, 1);
});

test("monthly and yearly report, and the Excel file", async () => {
  const of = async (period, who = "admin") => (await call(f[who], "GET", `/api/fleet/records/report?period=${period}`)).data;
  const years = [...new Set([today(), daysAgo(1), daysAgo(3)].map((d) => d.slice(0, 4)))];
  const sums = await Promise.all(years.map((y) => of(y)));
  const total = (k) => sums.reduce((n, s) => n + s.total[k], 0);
  assert.equal(total("km"), 80 + 110 + 100);
  assert.equal(total("fuel"), 2800 + 500 + 2800);
  assert.equal(total("litres"), 66);
  assert.deepEqual([total("expense"), total("pending")], [120, 120], "the rejected one is in neither");
  assert.equal(sums[0].periods.length, 12);
  assert.equal(sums[0].vehicles.length, 1);
  const month = await of(today().slice(0, 7));
  assert.equal(month.vehicles[0].regNo, "AP1");
  assert.ok(month.periods.length >= 28);
  assert.equal((await call(f.admin, "GET", "/api/fleet/records/report?period=2026-13")).status, 400);
  const empty = await of(years[0], "adminB");
  assert.deepEqual([empty.total.km, empty.total.kmPerLitre, empty.vehicles.length], [0, null, 1]);
  const file = await call(f.admin, "GET", `/api/fleet/records/report.xlsx?period=${years[0]}`);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(file.buffer);
  assert.deepEqual(book.worksheets.map((w) => w.name), ["By bus", "By month", "Expense types", "KM", "Fuel", "Expenses", "Weekly checks"]);
  const drivers = book.getWorksheet("Weekly checks").getColumn(4).values.join();
  assert.ok(drivers.includes("'=Suresh"), "a name is never a formula");
});

test("records stay when the bus is removed", async () => {
  const bus = await prisma.schoolVehicle.create({ data: { schoolId: f.a.id, regNo: "AP7" } });
  const { id } = (await add("d1", { ...toll, vehicleId: bus.id })).data;
  await prisma.schoolVehicle.delete({ where: { id: bus.id } });
  assert.equal((await call(f.admin, "GET", `/api/fleet/records/${id}`)).data.regNo, "AP7");
});
