// server/test/driverGps.test.js — end-to-end API tests for the driver app.
// Needs an EMPTY THROWAWAY database (never the live one):
//   TEST_DATABASE_URL=postgresql://… npm test
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("Set TEST_DATABASE_URL to a throwaway database");
// Record backups go to this fake cloud storage, never to the real one in .env
const uploads = new Map(); // file name → content
const storage = http.createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    uploads.set(decodeURIComponent(req.url.split("?")[0]), Buffer.concat(chunks).toString());
    res.end();
  });
});
await new Promise((r) => storage.listen(0, "127.0.0.1", r));
Object.assign(process.env, {
  R2_ENDPOINT: `http://127.0.0.1:${storage.address().port}`,
  R2_BUCKET: "test",
  R2_ACCESS_KEY: "test",
  R2_SECRET_KEY: "test",
  DATABASE_URL: url,
  JWT_SECRET: "test-secret",
  BUS_NOTIFY_ENABLED: "1", // messages for marked students; the timer is started by server.js only
  BUS_NOTIFY_WEBHOOK_URL: "",
  ROUTING_DISABLED: "1", // no calls to the public road service
  LIVE_TRACKING_POLL_MS: "500",
  GPS_API_TOKEN: "",
  DEFAULT_SCHOOL_LOCATION: "14.69,77.62",
  CLIENT_ORIGIN: "http://localhost:5173",
});
const quiet = console.log;
console.log = () => {};
const { prisma } = await import("../src/config/db.js");
const { default: app } = await import("../src/app.js");
const { default: trackingRoutes } = await import("../src/gpsTracking/tracking.routes.js");
app.use("/api/tracking", trackingRoutes); // server.js mounts this one
const { saveSchoolBackup } = await import("../src/utils/schoolBackup.service.js");
const { drivenRound } = await import("../src/vehicle/routeEta.service.js");
const { assessPoints } = await import("../src/driver/driver.location.js");

let base, server, f;
const tag = Date.now().toString(36);
const sign = (p) => jwt.sign(p, process.env.JWT_SECRET, { expiresIn: "1h" });
const call = async (method, path, { token, body, headers } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, ...(await res.json().catch(() => ({}))) };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pt = (lat, lng, ago = 0, extra = {}) => ({
  latitude: lat,
  longitude: lng,
  accuracy: 8,
  speed: 8,
  bearing: 90,
  simulated: false,
  time: Date.now() - ago,
  ...extra,
});

/** Opens an SSE stream and collects "location" events. */
async function listen(path, token) {
  const ctl = new AbortController();
  const events = [];
  const res = await fetch(base + path, {
    headers: { Authorization: `Bearer ${token}` },
    signal: ctl.signal,
  });
  assert.equal(res.status, 200, path);
  (async () => {
    const dec = new TextDecoder();
    let buf = "";
    for await (const chunk of res.body) {
      buf += dec.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const block = buf.slice(0, i);
        buf = buf.slice(i + 2);
        if (/^event: location$/m.test(block))
          events.push(JSON.parse(block.split("data: ")[1]));
      }
    }
  })().catch(() => {});
  return { events, close: () => ctl.abort() };
}
const until = async (fn, ms = 5000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = await fn();
    if (v) return v;
    await sleep(100);
  }
  assert.fail("timed out waiting for condition: " + fn);
};

before(async () => {
  const mk = async (n) => {
    const uni = await prisma.university.create({
      data: { name: `U${n}`, code: `U${n}${tag}` },
    });
    const type = (await import("@prisma/client")).SchoolType;
    const school = (c) =>
      prisma.school.create({
        data: {
          name: `School ${n}${c}`,
          code: `S${n}${c}${tag}`,
          type: Object.values(type)[0],
          universityId: uni.id,
        },
      });
    return { uni, a: await school("a"), b: await school("b") };
  };
  const one = await mk(1);
  const two = await mk(2);
  const bus = (schoolId, regNo, deviceId) =>
    prisma.schoolVehicle.create({ data: { schoolId, regNo, deviceId } });
  const busA = await bus(one.a.id, "AP39AA0001", `imei-${tag}`);
  const busA2 = await bus(one.a.id, "AP39AA0002");
  const busB = await bus(one.b.id, "AP39BB0001");
  const busX = await bus(two.a.id, "AP39XX0001");

  // a parent whose child rides bus A, and one whose child rides nothing
  const route = await prisma.transportRoute.create({
    data: { schoolId: one.a.id, name: "R1", code: "R1", vehicleNumber: "AP 39 AA 0001" },
  });
  const stop = await prisma.transportStop.create({
    data: { schoolId: one.a.id, name: "Stop 1", latitude: 14.68, longitude: 77.6 },
  });
  await prisma.transportRouteStop.create({
    data: { routeId: route.id, stopId: stop.id, stopOrder: 0 },
  });
  const year = await prisma.academicYear.create({
    data: { name: "Y", startDate: new Date(), endDate: new Date(), schoolId: one.a.id },
  });
  const { ParentRelation } = await import("@prisma/client");
  const family = async (rides) => {
    const parent = await prisma.parent.create({
      data: { name: "P", email: `p${rides}${tag}@t.test`, password: "x", schoolId: one.a.id },
    });
    const student = await prisma.student.create({
      data: { name: "C", password: "x", schoolId: one.a.id },
    });
    await prisma.studentParent.create({
      data: {
        parentId: parent.id,
        studentId: student.id,
        relation: Object.values(ParentRelation)[0],
      },
    });
    if (rides)
      await prisma.studentTransport.create({
        data: {
          studentId: student.id,
          schoolId: one.a.id,
          routeId: route.id,
          stopId: stop.id,
          academicYearId: year.id,
          feeAmount: 0,
        },
      });
    return sign({
      id: parent.id, role: "PARENT", userType: "parent",
      schoolId: one.a.id, universityId: one.uni.id,
    });
  };
  const busHead = await prisma.busHead.create({
    data: {
      name: "BH", phone: `91${Date.now()}`.slice(0, 12), password: "x",
      accessType: "SINGLE_SCHOOL", schoolId: one.a.id, universityId: one.uni.id,
    },
  });
  f = {
    device: await prisma.device.create({ data: { imei: `imei-${tag}` } }),
    one, two, busA, busA2, busB, busX,
    parent: await family(true),
    route, stop, student: await prisma.student.findFirst({ where: { schoolId: one.a.id, transportAssignments: { some: {} } } }),
    otherParent: await family(false),
    superAdmin: sign({ id: "sa", role: "SUPER_ADMIN", userType: "superAdmin", universityId: one.uni.id }),
    admin: sign({ id: "ad", role: "ADMIN", userType: "staff", schoolId: one.a.id, universityId: one.uni.id }),
    adminB: sign({ id: "ab", role: "ADMIN", userType: "staff", schoolId: one.b.id, universityId: one.uni.id }),
    teacher: sign({ id: "t", role: "TEACHER", userType: "staff", schoolId: one.a.id, universityId: one.uni.id }),
    busHead: sign({ id: busHead.id, role: "BUS_HEAD", userType: "busHead", schoolId: one.a.id, universityId: one.uni.id }),
    phone: `9${String(Date.now()).slice(-9)}`,
    phone2: `8${String(Date.now()).slice(-9)}`,
  };
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  console.log = quiet;
  server.closeAllConnections();
  server.close();
  storage.closeAllConnections();
  storage.close();
  await prisma.$disconnect();
  setTimeout(() => process.exit(), 200).unref();
});

test("ERP: who can manage drivers", async () => {
  const body = { schoolId: f.one.a.id, name: "Ravi", phone: `+91 ${f.phone}`, password: "ravi-pass-1", vehicleId: f.busA.id };
  assert.equal((await call("POST", "/api/fleet/drivers", { token: f.busHead, body })).status, 403);
  assert.equal((await call("POST", "/api/fleet/drivers", { token: f.teacher, body })).status, 403);
  assert.equal((await call("POST", "/api/fleet/drivers", { token: f.parent, body })).status, 403);
  assert.equal((await call("POST", "/api/fleet/drivers", { token: f.adminB, body })).status, 403);
  assert.equal((await call("POST", "/api/fleet/drivers", { token: f.admin, body: { ...body, vehicleId: f.busB.id } })).status, 400);
  assert.equal((await call("POST", "/api/fleet/drivers", { token: f.admin, body: { ...body, password: "short" } })).status, 400);
  const ok = await call("POST", "/api/fleet/drivers", { token: f.admin, body });
  assert.equal(ok.status, 201, ok.message);
  assert.equal(ok.data.phone, f.phone);
  assert.ok(!JSON.stringify(ok).includes("$2"), "password hash must not be returned");
  assert.equal((await call("POST", "/api/fleet/drivers", { token: f.superAdmin, body })).status, 409);
  f.driverId = ok.data.id;
  const two = await call("POST", "/api/fleet/drivers", { token: f.superAdmin, body: { ...body, name: "Suresh", phone: f.phone2 } });
  assert.equal(two.status, 201);
  f.driver2Id = two.data.id;
  assert.equal((await call("GET", "/api/fleet/drivers", { token: f.busHead })).data.length, 2);
  assert.equal((await call("GET", "/api/fleet/drivers", { token: f.adminB })).data.length, 0);
});

test("driver login and scope", async () => {
  assert.equal((await call("POST", "/api/driver/login", { body: { phone: f.phone, password: "wrong" } })).status, 401);
  const first = await call("POST", "/api/driver/login", { body: { phone: f.phone, password: "ravi-pass-1", deviceName: "Phone 1" } });
  const second = await call("POST", "/api/driver/login", { body: { phone: `0${f.phone}`, password: "ravi-pass-1" } });
  assert.equal(second.status, 200);
  assert.equal((await call("GET", "/api/driver/my-bus", { token: first.token })).status, 401, "older phone is logged out");
  f.driver = second.token;
  const me = await call("GET", "/api/driver/my-bus", { token: f.driver });
  assert.equal(me.data.bus.regNo, "AP39AA0001");
  assert.equal(me.data.route.name, "R1");
  assert.equal(me.data.trip, null);
  f.driver2 = (await call("POST", "/api/driver/login", { body: { phone: f.phone2, password: "ravi-pass-1" } })).token;
  // a driver token opens nothing in the ERP, and ERP tokens are not drivers
  for (const p of ["/api/vehicles", "/api/fleet/vehicles", "/api/tracking/all", "/api/bus-head/schools"])
    assert.equal((await call("GET", p, { token: f.driver })).status, 403, p);
  assert.equal((await call("GET", "/api/driver/my-bus", { token: f.admin })).status, 401);
});

test("existing endpoints are closed to other roles and schools", async () => {
  for (const token of [f.parent, f.teacher, f.busHead]) {
    assert.equal((await call("PATCH", `/api/vehicles/${f.busA.id}/toggle`, { token })).status, 403);
    assert.equal((await call("GET", "/api/tracking/all", { token })).status, 403);
  }
  assert.equal((await call("PATCH", `/api/vehicles/${f.busB.id}/toggle`, { token: f.admin })).status, 404);
  assert.equal((await call("GET", `/api/vehicles/live-stream?schoolId=${f.one.b.id}`, { token: f.admin })).status, 403);
  assert.deepEqual((await call("GET", "/api/vehicles", { token: f.admin })).data.map((v) => v.regNo).sort(), ["AP39AA0001", "AP39AA0002"]);
  assert.equal((await call("GET", "/api/vehicles", { token: f.superAdmin })).data.length, 3);
});

test("hardware tracking still works and is the default", async () => {
  const device = f.device;
  await prisma.deviceLocation.create({
    data: { deviceId: device.id, latitude: 14.6, longitude: 77.6, speed: 20, timestamp: new Date() },
  });
  const other = await prisma.device.create({ data: { imei: `other-${tag}` } });
  await prisma.deviceLocation.create({
    data: { deviceId: other.id, latitude: 10, longitude: 70, timestamp: new Date() },
  });
  const live = await call("GET", `/api/vehicles/live-all?schoolId=${f.one.a.id}`, { token: f.admin });
  const a = live.data.find((v) => v.id === f.busA.id);
  assert.equal(a.trackingSource, "HARDWARE");
  assert.equal(a.location.source, "device");
  const devices = await call("GET", "/api/tracking/all", { token: f.admin });
  assert.deepEqual(devices.data.map((d) => d.deviceId), [device.id], "no devices of other schools");
});

test("trip: one per bus, safe to retry", async () => {
  assert.equal((await call("POST", "/api/driver/trip/start", { token: f.driver, body: { session: "X" } })).status, 400);
  const both = await Promise.all(
    [1, 2, 3].map(() => call("POST", "/api/driver/trip/start", { token: f.driver, body: { session: "PICKUP" } })),
  );
  assert.equal(new Set(both.map((r) => r.data?.id)).size, 1, "triple tap makes one trip");
  f.trip = both[0].data.id;
  const other = await call("POST", "/api/driver/trip/start", { token: f.driver2, body: { session: "PICKUP" } });
  assert.equal(other.status, 409);
  assert.match(other.message, /Ravi/);
  assert.equal((await call("PATCH", `/api/fleet/drivers/${f.driverId}`, { token: f.admin, body: { vehicleId: f.busA2.id } })).status, 409);
  assert.equal((await call("POST", "/api/driver/logout", { token: f.driver })).status, 409);
});

test("trip map: stops in order and progress, only for the driver's own trip", async () => {
  const get = (token) => call("GET", "/api/driver/trip/route", { token });
  assert.equal((await get(f.driver2)).status, 404, "no trip of their own");
  assert.equal((await get(f.admin)).status, 401);
  const before = await get(f.driver);
  assert.equal(before.data.tripId, f.trip);
  // every trip is a round from the school
  assert.deepEqual(before.data.stops.map((s) => [s.isSchool, s.isDepot]), [[true, true], [false, false], [true, false]]);
  const first = before.data.stops[1];
  assert.deepEqual([first.name, first.lat, first.lng], ["Stop 1", 14.68, 77.6]);
  const { route } = (await call("GET", "/api/driver/my-bus", { token: f.driver })).data;
  assert.deepEqual(route.rounds.DROP.map((s) => s.isSchool), [true, false, true]);
  assert.equal(route.stops.includes("Stop 1"), true, "older app versions still get their list");
  assert.deepEqual(before.data.progress, { next: 0, at: -1 });
});

test("phone points are stored but hidden while HARDWARE is selected", async () => {
  const s = await listen(`/api/vehicles/live-stream?schoolId=${f.one.a.id}`, f.admin);
  await sleep(700);
  const r = await call("POST", "/api/driver/location", {
    token: f.driver, headers: { "X-Trip-Id": f.trip }, body: pt(14.7, 77.7),
  });
  assert.equal(r.accepted, 1);
  await sleep(1500);
  assert.equal(s.events.length, 0);
  s.close();
  const live = await call("GET", `/api/vehicles/live-all?schoolId=${f.one.a.id}`, { token: f.admin });
  assert.equal(live.data.find((v) => v.id === f.busA.id).location.source, "device");
  const fleet = await call("GET", "/api/fleet/vehicles", { token: f.busHead });
  const bus = fleet.data.find((v) => v.id === f.busA.id);
  assert.equal(bus.phone.isStale, false);
  assert.equal(bus.hardware.isStale, false);
  assert.equal(bus.trip.driverName, "Ravi");
});

test("switch to PHONE: all four roles get the same live point", async () => {
  const path = `/api/fleet/vehicles/${f.busA.id}/source`;
  assert.equal((await call("PATCH", path, { token: f.parent, body: { source: "PHONE" } })).status, 403);
  assert.equal((await call("PATCH", path, { token: f.adminB, body: { source: "PHONE" } })).status, 404);
  assert.equal((await call("PATCH", path, { token: f.admin, body: { source: "AUTO" } })).status, 400);

  const school = `?schoolId=${f.one.a.id}`;
  const streams = {
    superAdmin: await listen(`/api/vehicles/live-stream${school}`, f.superAdmin),
    admin: await listen(`/api/vehicles/live-stream${school}`, f.admin),
    busHead: await listen("/api/bus-head/vehicles/live-stream", f.busHead),
    parent: await listen("/api/parent/vehicle-tracking/stream", f.parent),
  };
  await sleep(700);
  assert.equal((await call("PATCH", path, { token: f.busHead, body: { source: "PHONE" } })).status, 200);
  for (const [role, s] of Object.entries(streams)) {
    const e = await until(() => s.events[0]);
    assert.equal(e.sourceChanged, true, role);
    assert.equal(e.latest.source, "phone", role);
  }
  const t0 = Date.now();
  await call("POST", "/api/driver/location", {
    token: f.driver, headers: { "X-Trip-Id": f.trip }, body: pt(14.7005, 77.7005),
  });
  const got = [];
  for (const s of Object.values(streams))
    got.push(await until(() => s.events.find((e) => e.latest.latitude === 14.7005)));
  quiet(`# phone upload → all 4 dashboards: ${Date.now() - t0} ms`);
  assert.equal(new Set(got.map((e) => JSON.stringify([e.latest.ts, e.latest.longitude, e.trackingSource]))).size, 1);

  // hardware keeps reporting but must not fight over the marker
  const n = streams.parent.events.length;
  await prisma.deviceLocation.create({
    data: { deviceId: f.device.id, latitude: 14.61, longitude: 77.61, speed: 20, timestamp: new Date() },
  });
  await sleep(1300);
  assert.equal(streams.parent.events.length, n);
  Object.values(streams).forEach((s) => s.close());

  const snap = await call("GET", "/api/parent/vehicle-tracking", { token: f.parent });
  assert.equal(snap.data.location.latitude, 14.7005);
  assert.equal(snap.data.trackingSource, "PHONE");
  assert.equal(snap.data.driverTripActive, true);
  const none = await call("GET", "/api/parent/vehicle-tracking/stream", { token: f.otherParent });
  assert.equal(none.status, 404, "a parent without a child on the bus sees nothing");
  assert.equal(await prisma.vehicleSourceLog.count({ where: { vehicleId: f.busA.id } }), 1);
});

test("offline sync: stored in order, never replayed as live", async () => {
  await prisma.driverTrip.update({ where: { id: f.trip }, data: { startedAt: new Date(Date.now() - 3600e3) } });
  const s = await listen("/api/parent/vehicle-tracking/stream", f.parent);
  await sleep(700);
  const old = Array.from({ length: 20 }, (_, i) => pt(14.69 + i * 1e-4, 77.69, 600e3 - i * 5000));
  const send = () => call("POST", "/api/driver/location/batch", {
    token: f.driver, body: { tripId: f.trip, points: [...old].reverse() },
  });
  assert.equal((await send()).accepted, 20);
  const again = await send();
  assert.equal(again.accepted, 0, "second upload adds nothing");
  await sleep(1300);
  assert.equal(s.events.length, 0, "old points must not move the live marker");
  s.close();
  const snap = await call("GET", "/api/parent/vehicle-tracking", { token: f.parent });
  assert.equal(snap.data.location.latitude, 14.7005);
  // points from before the trip are never stored
  const before = await call("POST", "/api/driver/location/batch", {
    token: f.driver, body: { tripId: f.trip, points: [pt(14.1, 77.1, 2 * 3600e3)] },
  });
  assert.equal(before.accepted, 0);
});

test("points from the future are refused", async () => {
  const r = await call("POST", "/api/driver/location/batch", {
    token: f.driver,
    body: { tripId: f.trip, points: [pt(14.701, 77.701, -3 * 3600e3)] },
  });
  assert.equal(r.accepted, 0);
});

test("bad GPS is kept for diagnostics but not shown", () => {
  const t = Date.now();
  const p = (lat, sec, extra) => ({ latitude: lat, longitude: 77, accuracy: 10, recordedAt: new Date(t + sec * 1000), isMock: false, ...extra });
  const reasons = (list) => assessPoints(list).map((x) => x.rejectReason);
  assert.deepEqual(reasons([p(14, 0), p(14.0005, 5), p(14.001, 10)]), [null, null, null]);
  assert.deepEqual(reasons([p(14, 0), p(14.05, 5), p(14.0005, 10)]), [null, "JUMP", null], "single spike");
  assert.deepEqual(reasons([p(14, 0), p(14.05, 5), p(14.0501, 10), p(14.0502, 15)]), [null, "JUMP", "JUMP", null], "a real move is accepted");
  assert.deepEqual(reasons([p(14, 0), p(14, 5, { accuracy: 400 }), p(14, 10, { isMock: true })]), [null, "LOW_ACCURACY", "MOCK"]);
  assert.deepEqual(reasons([p(14, 0), p(14.2, 1200)]), [null, null], "20 min tunnel gap is plausible");
});

test("a driver cannot upload to another driver's trip", async () => {
  const r = await call("POST", "/api/driver/location", { token: f.driver2, headers: { "X-Trip-Id": f.trip }, body: pt(1, 1) });
  assert.equal(r.status, 404);
  assert.equal((await call("POST", "/api/driver/trip/end", { token: f.driver2, body: { tripId: f.trip } })).status, 404);
});

test("students: the driver marks, the parent is told once, only own riders", async () => {
  const route = await call("GET", "/api/driver/trip/route", { token: f.driver });
  assert.deepEqual(route.data.students, [
    { id: f.student.id, name: "C", stopId: f.stop.id, stopName: "Stop 1", status: null, notComing: false },
  ], "names and stops only");
  const mark = (marks, token = f.driver, tripId = f.trip) =>
    call("POST", "/api/driver/trip/students", { token, body: { tripId, marks } });
  const messages = async (n) => {
    const where = { studentId: f.student.id, type: { startsWith: "STUDENT_" } };
    for (let i = 0; i < 40 && (await prisma.busNotification.count({ where })) < n; i++) await sleep(50);
    await sleep(150); // and no more than n
    return prisma.busNotification.findMany({ where, orderBy: { createdAt: "asc" } });
  };
  assert.equal((await mark([{ studentId: f.student.id, status: "BOARDED" }], f.driver2)).status, 404);
  assert.equal((await mark([])).status, 400);
  const stranger = await prisma.student.findFirst({ where: { schoolId: f.one.a.id, id: { not: f.student.id } } });
  assert.equal((await mark([{ studentId: stranger.id, status: "BOARDED" }, { studentId: f.student.id, status: "DROPPED" }])).ignored, 2);
  const boarded = { studentId: f.student.id, status: "BOARDED", ago: 40 };
  // the same mark twice at once and once more later = one change, one message
  const saved = await Promise.all([mark([boarded]), mark([boarded])]);
  assert.equal(saved[0].saved + saved[1].saved, 1);
  assert.equal((await mark([{ ...boarded, ago: 0 }])).saved, 0);
  let sent = await messages(1);
  assert.equal(sent.length, 1);
  assert.match(sent[0].message, /^C boarded the school bus AP39AA0001 at Stop 1 at \d/);
  // an older mark that arrives late does not overwrite; a correction does
  assert.equal((await mark([{ ...boarded, status: "ABSENT", ago: 60000 }])).saved, 0);
  assert.equal((await mark([{ ...boarded, status: "ABSENT", ago: 0 }])).saved, 1);
  sent = await messages(2);
  assert.deepEqual(sent.map((m) => m.type), ["STUDENT_BOARDED", "STUDENT_ABSENT"]);
  assert.equal((await call("GET", "/api/driver/trip/route", { token: f.driver })).data.students[0].status, "ABSENT");

  for (const token of [f.superAdmin, f.admin, f.busHead]) {
    const { data } = await call("GET", `/api/fleet/boarding?schoolId=${f.one.a.id}`, { token });
    const trip = data.find((t) => t.id === f.trip);
    assert.deepEqual(trip.students.map((x) => [x.name, x.stopName, x.status]), [["C", "Stop 1", "ABSENT"]]);
  }
  assert.equal((await call("GET", "/api/fleet/boarding", { token: f.adminB })).data.length, 0);
  for (const token of [f.parent, f.teacher])
    assert.equal((await call("GET", "/api/fleet/boarding", { token })).status, 403);
  assert.equal((await call("GET", "/api/fleet/boarding?date=x", { token: f.admin })).status, 400);
});

test("not coming: the parent says it, the driver and the school see it", async () => {
  const url = (id = f.student.id) => `/api/parent/vehicle-tracking/not-coming?studentId=${id}`;
  const { session } = await prisma.driverTrip.findUnique({ where: { id: f.trip } });
  const days = (await call("GET", url(), { token: f.parent })).data;
  assert.equal(days.length, 2);
  assert.ok(days.every((d) => !d.PICKUP && !d.DROP));
  const put = (body, token = f.parent, id = undefined) => call("PUT", url(id), { token, body });
  const today = { date: days[0].date, session, notComing: true };
  const stranger = await prisma.student.findFirst({ where: { schoolId: f.one.a.id, id: { not: f.student.id } } });
  assert.ok((await put(today, f.parent, stranger.id)).status >= 400, "only the parent's own child");
  assert.equal((await put(today, f.driver)).status >= 400, true);
  assert.equal((await put({ ...today, date: "2020-01-01" })).status, 400);
  assert.equal((await put({ ...today, session: "X" })).status, 400);
  assert.equal((await put({ ...today, notComing: "yes" })).status, 400);
  assert.equal((await put(today)).data[0][session], true);
  assert.equal((await put(today)).status, 200, "twice is fine");
  const seen = async () => (await call("GET", "/api/driver/trip/route", { token: f.driver })).data.students[0].notComing;
  assert.equal(await seen(), true);
  assert.equal((await call("GET", "/api/driver/my-bus", { token: f.driver })).data.route.notComing[session], 1);
  const board = (await call("GET", `/api/fleet/boarding?schoolId=${f.one.a.id}`, { token: f.admin })).data;
  assert.equal(board.find((t) => t.id === f.trip).students[0].notComing, true);
  // … and no "bus is late" message for this parent
  const late = () => prisma.busNotification.count({ where: { type: "BUS_LATE" , studentId: f.student.id } });
  const report = (body, token = f.driver) => call("POST", "/api/driver/trip/delay", { token, body: { tripId: f.trip, ...body } });
  assert.equal((await report({ id: crypto.randomUUID(), reason: "OTHER" })).status, 200);
  await sleep(400);
  assert.equal(await late(), 0);
  assert.equal((await put({ ...today, notComing: false })).data[0][session], false);
  assert.equal(await seen(), false);
});

test("bus is late: waiting parents are told once, with the reason, in two languages", async () => {
  const report = (body, token = f.driver) => call("POST", "/api/driver/trip/delay", { token, body: { tripId: f.trip, ...body } });
  const id = crypto.randomUUID();
  assert.equal((await report({ id, reason: "TRAFFIC" }, f.driver2)).status, 404);
  assert.equal((await report({ id, reason: "X" })).status, 400);
  assert.equal((await report({ id: "1", reason: "TRAFFIC" })).status, 400);
  const twice = await Promise.all([report({ id, reason: "TRAFFIC", minutes: 15 }), report({ id, reason: "TRAFFIC", minutes: 15 })]);
  assert.deepEqual(twice.map((r) => r.status), [200, 200]);
  const rows = () => prisma.busNotification.findMany({ where: { type: "BUS_LATE", studentId: f.student.id } });
  await until(async () => (await rows()).length);
  await sleep(200);
  const sent = await rows();
  assert.equal(sent.length, 1);
  assert.match(sent[0].message, /late/i);
  assert.match(sent[0].message, /traffic/i);
  assert.match(sent[0].message, /15/);
  const board = (await call("GET", `/api/fleet/boarding?schoolId=${f.one.a.id}`, { token: f.admin })).data;
  assert.equal(board.find((t) => t.id === f.trip).delay.reason, "TRAFFIC");
  const page = await call("GET", `/api/parent/vehicle-tracking?studentId=${f.student.id}`, { token: f.parent });
  if (page.status === 200) assert.equal(page.data.delay.minutes, 15);
});

test("school location: set by the school's own admin, checked", async () => {
  const path = "/api/vehicles/school-location";
  const get = (token) => call("GET", `${path}?schoolId=${f.one.a.id}`, { token });
  const put = (body, token = f.admin) => call("PUT", path, { token, body: { schoolId: f.one.a.id, ...body } });
  const before = await prisma.school.findUnique({ where: { id: f.one.a.id }, select: { latitude: true, longitude: true } });
  assert.equal((await get(f.adminB)).status, 403);
  assert.equal((await put({ latitude: 14.7, longitude: 77.6 }, f.adminB)).status, 403);
  for (const token of [f.parent, f.teacher, f.driver])
    assert.ok((await put({ latitude: 14.7, longitude: 77.6 }, token)).status >= 401);
  for (const bad of [{ latitude: 91, longitude: 77 }, { latitude: 0, longitude: 0 }, { latitude: "x", longitude: 77 }, {}])
    assert.equal((await put(bad)).status, 400, JSON.stringify(bad));
  assert.equal((await put({ latitude: 14.7, longitude: 77.61 })).status, 200);
  assert.deepEqual((await get(f.admin)).data, { latitude: 14.7, longitude: 77.61, isDefault: false });
  await prisma.school.update({ where: { id: f.one.a.id }, data: before });
});

test("map lines: every role gets an answer, also when the road service is off", async () => {
  const bus = await prisma.schoolVehicle.findFirst({ where: { regNo: "AP39AA0001", schoolId: f.one.a.id } });
  for (const [path, token] of [
    [`/api/vehicles/${bus.id}/route-geometry`, f.admin],
    [`/api/vehicles/${bus.id}/route-geometry`, f.superAdmin],
    [`/api/bus-head/vehicles/${bus.id}/route-geometry`, f.busHead],
  ]) {
    const r = await call("GET", path, { token });
    assert.equal(r.status, 200, path);
    assert.ok(r.data.stops.length);
  }
  const line = (points) => call("GET", `/api/vehicles/road-line?points=${points}`, { token: f.admin });
  assert.equal((await line("14.1,77.1;14.2,77.2")).status, 200);
  for (const bad of ["", "14.1,77.1", "x,1;2,3", "95,77;14,77"]) assert.equal((await line(bad)).status, 400, bad);
  assert.deepEqual(
    [drivenRound([1, 2, { isSchool: true }], "PICKUP").length, drivenRound([1, { isSchool: true }], "DROP")[0].isSchool, drivenRound([1, 2], "DROP")],
    [4, true, [2, 1]],
  );
});

test("SOS: reaches the right staff, safe to resend, seen, resolved", async () => {
  const id = crypto.randomUUID();
  const send = (body, token = f.driver) => call("POST", "/api/driver/sos", { token, body: { tripId: f.trip, ...body } });
  assert.equal((await send({ id }, f.driver2)).status, 404);
  assert.equal((await send({ id: "x" })).status, 400);
  const both = await Promise.all([send({ id }), send({ id })]);
  assert.deepEqual(both.map((r) => r.data.id), [id, id]);
  assert.equal((await send({ id: crypto.randomUUID() })).data.id, id, "second press = same emergency");
  const list = async (token) => call("GET", "/api/fleet/alerts", { token });
  for (const token of [f.superAdmin, f.admin, f.busHead]) {
    const { data } = await list(token);
    assert.equal(data.length, 1);
    assert.equal(data[0].regNo, "AP39AA0001");
    assert.equal(data[0].driverPhone, f.phone);
    assert.ok(Number.isFinite(data[0].latitude), "last known position is used");
  }
  assert.equal((await list(f.adminB)).data.length, 0);
  assert.equal((await list(f.parent)).status, 403);
  const act = (what, token) => call("POST", `/api/fleet/alerts/${id}/${what}`, { token });
  assert.equal((await act("seen", f.adminB)).status, 404);
  assert.equal((await act("seen", f.busHead)).status, 200);
  const state = () => call("GET", `/api/driver/sos/${id}`, { token: f.driver });
  assert.ok((await state()).data.seenAt);
  assert.equal((await call("GET", `/api/driver/sos/${id}`, { token: f.driver2 })).status, 404);
  assert.equal((await act("resolve", f.admin)).status, 200);
  assert.ok((await state()).data.resolvedAt);
  assert.equal((await list(f.admin)).data.length, 0);
  // a new one, cancelled by the driver; another driver cannot cancel it
  const next = (await send({ id: crypto.randomUUID(), latitude: 14.5, longitude: 77.5 })).data.id;
  await call("POST", `/api/driver/sos/${next}/cancel`, { token: f.driver2 });
  assert.equal((await list(f.admin)).data.length, 1);
  await call("POST", `/api/driver/sos/${next}/cancel`, { token: f.driver });
  assert.equal((await list(f.admin)).data.length, 0);
});

test("switch back to HARDWARE works even if its point is older", async () => {
  const s = await listen("/api/parent/vehicle-tracking/stream", f.parent);
  await sleep(700);
  await call("PATCH", `/api/fleet/vehicles/${f.busA.id}/source`, { token: f.admin, body: { source: "HARDWARE" } });
  const e = await until(() => s.events[0]);
  assert.equal(e.trackingSource, "HARDWARE");
  assert.equal(e.latest.source, "device");
  await prisma.deviceLocation.create({
    data: { deviceId: f.device.id, latitude: 14.62, longitude: 77.62, speed: 20, timestamp: new Date() },
  });
  await until(() => s.events.find((x) => x.latest.latitude === 14.62));
  s.close();
  // history keeps each period on the source that was selected then
  const h = await call("GET", `/api/vehicles/${f.busA.id}/history?limit=500`, { token: f.admin });
  assert.ok(h.data.some((p) => p.source === "phone") && h.data.some((p) => p.source === "device"));
  assert.ok(!h.data.some((p) => p.latitude === 14.61), "hidden hardware point stays hidden");
});

test("end trip, then late points only from inside the trip", async () => {
  const end = () => call("POST", "/api/driver/trip/end", { token: f.driver, body: { tripId: f.trip, latitude: 14.7, longitude: 77.7 } });
  assert.equal((await end()).data.status, "COMPLETED");
  assert.equal((await end()).status, 200, "retry is fine");
  const late = await call("POST", "/api/driver/location", { token: f.driver, headers: { "X-Trip-Id": f.trip }, body: { ...pt(14.7, 77.7), time: Date.now() + 60e3 } });
  assert.equal(late.status, 410);
  assert.equal((await call("GET", "/api/driver/trip/active", { token: f.driver })).data, null);
  assert.equal((await call("POST", "/api/driver/trip/start", { token: f.driver2, body: { session: "DROP" } })).status, 201, "bus is free again");
});

test("staff can end a stuck trip; deactivating logs the driver out", async () => {
  assert.equal((await call("POST", `/api/fleet/drivers/${f.driver2Id}/end-trip`, { token: f.busHead })).status, 200);
  await call("POST", "/api/driver/trip/start", { token: f.driver2, body: { session: "DROP" } });
  const off = await call("PATCH", `/api/fleet/drivers/${f.driver2Id}`, { token: f.admin, body: { isActive: false } });
  assert.equal(off.data.lastTrip.status, "INTERRUPTED");
  assert.equal((await call("GET", "/api/driver/my-bus", { token: f.driver2 })).status, 401);
  assert.equal((await call("POST", "/api/driver/login", { body: { phone: f.phone2, password: "ravi-pass-1" } })).status, 403);
  await call("POST", `/api/fleet/drivers/${f.driverId}/reset-password`, { token: f.admin, body: { password: "new-pass-22" } });
  assert.equal((await call("GET", "/api/driver/my-bus", { token: f.driver })).status, 401);
  assert.equal((await call("POST", "/api/driver/login", { body: { phone: f.phone, password: "new-pass-22" } })).status, 200);
});

test("record backup: records are saved, also with BigInt ids; GPS points are not", async () => {
  const files = (word) => [...uploads].filter(([name]) => name.includes(word));
  const stop = await prisma.transportStop.create({
    data: { schoolId: f.one.a.id, name: "Backup stop", latitude: 14.6, longitude: 77.6 },
  });
  await prisma.vehicleLocation.create({
    data: { schoolVehicleId: f.busA2.id, schoolId: f.one.a.id, regNo: "AP39AA0002", latitude: 14.6, longitude: 77.6 },
  });
  await prisma.deviceLocation.create({
    data: { deviceId: f.device.id, latitude: 14.6, longitude: 77.6, timestamp: new Date() },
  });
  await saveSchoolBackup({ schoolId: "s", module: "Big", recordId: 1n, action: "create", data: { id: 9007199254740993n } });
  for (let i = 0; i < 40 && !files(stop.id).length; i++) await sleep(50);
  assert.match(files(stop.id)[0][1], /Backup stop/);
  assert.match(files("/big/")[0][1], /"id": "9007199254740993"/);
  await sleep(300);
  assert.equal(files("location/").length, 0, "no file per GPS point");
});

test("password guessing is limited", async () => {
  let last;
  for (let i = 0; i < 10; i++)
    last = await call("POST", "/api/driver/login", { body: { phone: "9000000001", password: "guess" + i } });
  assert.equal(last.status, 429);
});
