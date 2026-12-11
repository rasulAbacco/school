// server/test/roundTrip.test.js — school → stops → school, morning and evening.
// Needs a THROWAWAY database, like driverGps.test.js.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("Set TEST_DATABASE_URL to a throwaway database");
Object.assign(process.env, {
  DATABASE_URL: url,
  R2_ENDPOINT: "http://127.0.0.1:9", // record backups go nowhere
  R2_BUCKET: "test",
  R2_ACCESS_KEY: "test",
  R2_SECRET_KEY: "test",
  REDIS_URL: "",
  ROUTING_DISABLED: "1",
  GPS_API_TOKEN: "",
});
const { prisma } = await import("../src/config/db.js");
const { matchVisits, computeVehicleEta, computeTripHistory, getTripPlan, invalidateVehicleEta, istDateString } =
  await import("../src/vehicle/routeEta.service.js");
const { roundFinished, endForgottenTrips } = await import("../src/driver/driver.autoEnd.js");
const { coversPoints } = await import("../src/vehicle/roadRouting.service.js");
const { alertText } = await import("../src/vehicle/busAlertI18n.js");

const tag = `rt${Date.now().toString(36)}`;
const lng = 77.6;
// School in the south, stop 1 the furthest away
const SCHOOL = 14.57;
const LAT = { "Stop 1": 14.6, "Stop 2": 14.59, "Stop 3": 14.58 };
/** every 250 m from one latitude to the next, 15 s apart */
const drive = (...lats) => {
  const out = [lats[0]];
  for (const to of lats.slice(1)) {
    const from = out.at(-1);
    const n = Math.max(1, Math.round(Math.abs(to - from) / 0.00225));
    for (let i = 1; i <= n; i++) out.push(from + ((to - from) * i) / n);
  }
  return out;
};
const states = (eta) => eta.stops.map((s) => `${s.name}:${s.state}`);
let school, route, bus, driver;

before(async () => {
  const uni = await prisma.university.create({ data: { name: tag, code: tag } });
  school = await prisma.school.create({
    data: { name: "School", code: tag, type: "SCHOOL", universityId: uni.id, latitude: SCHOOL, longitude: lng },
  });
  route = await prisma.transportRoute.create({
    data: { schoolId: school.id, name: "R", code: "R", vehicleNumber: "AP39RT0001" },
  });
  let stopOrder = 0;
  for (const [name, latitude] of Object.entries(LAT)) {
    const stop = await prisma.transportStop.create({ data: { schoolId: school.id, name, latitude, longitude: lng } });
    await prisma.transportRouteStop.create({ data: { routeId: route.id, stopId: stop.id, stopOrder: stopOrder++ } });
  }
  bus = await prisma.schoolVehicle.create({
    data: { schoolId: school.id, regNo: "AP39RT0001", trackingSource: "PHONE" },
  });
  driver = await prisma.driver.create({
    data: { name: "D", phone: `7${String(Date.now()).slice(-9)}`, password: "x", schoolId: school.id, vehicleId: bus.id },
  });
});
after(async () => {
  await prisma.$disconnect();
});

/** A running trip with this GPS trail, ending now */
async function running(session, lats, endedAt = Date.now(), active = true) {
  await prisma.driverTrip.deleteMany({ where: { vehicleId: bus.id } });
  const t0 = endedAt - lats.length * 15000;
  const trip = await prisma.driverTrip.create({
    data: {
      driverId: driver.id, vehicleId: bus.id, schoolId: school.id, routeId: route.id, session,
      startedAt: new Date(t0),
      ...(active
        ? { activeVehicleKey: bus.id, activeDriverKey: driver.id }
        : { status: "COMPLETED", endedAt: new Date(endedAt) }),
    },
  });
  await prisma.driverLocation.createMany({
    data: lats.map((latitude, i) => ({
      tripId: trip.id, driverId: driver.id, vehicleId: bus.id, schoolId: school.id,
      latitude, longitude: lng, accuracy: 8, speed: 30, eventId: String(i),
      recordedAt: new Date(t0 + (i + 1) * 15000 - 1000),
    })),
  });
  invalidateVehicleEta(bus.id);
  return trip;
}

test("plan: both trips start and end at the school", async () => {
  const names = async (session) => (await getTripPlan(bus, { session })).stops.map((s) => s.name);
  assert.deepEqual(await names("PICKUP"), ["School", "Stop 1", "Stop 2", "Stop 3", "School"]);
  assert.deepEqual(await names("DROP"), ["School", "Stop 3", "Stop 2", "Stop 1", "School"]);
});

test("morning: stops passed on the empty way out stay open", async () => {
  await running("PICKUP", drive(SCHOOL, 14.597));
  const eta = await computeVehicleEta(bus);
  assert.deepEqual(states(eta), ["School:PASSED", "Stop 1:NEXT", "Stop 2:UPCOMING", "Stop 3:UPCOMING", "School:UPCOMING"]);
  assert.equal(eta.tripState, "IN_PROGRESS");
  assert.deepEqual(eta.progress, { passed: 0, skipped: 0, total: 3 });
  const times = eta.stops.slice(1).map((s) => Date.parse(s.expectedArrival));
  assert.deepEqual(times, [...times].sort((a, b) => a - b), "each stop later than the one before");
});

test("morning: on the way back the stops are reached in order, then the school", async () => {
  await running("PICKUP", drive(SCHOOL, 14.6, 14.586));
  assert.deepEqual(states(await computeVehicleEta(bus)), ["School:PASSED", "Stop 1:PASSED", "Stop 2:PASSED", "Stop 3:NEXT", "School:UPCOMING"]);
  await running("PICKUP", drive(SCHOOL, 14.6, SCHOOL));
  const done = await computeVehicleEta(bus);
  assert.equal(done.tripState, "COMPLETED");
  assert.equal(done.progress.passed, 3);
});

test("morning: the bus did not start at the school", async () => {
  await running("PICKUP", drive(14.606, 14.595));
  assert.deepEqual(states(await computeVehicleEta(bus)), ["Stop 1:PASSED", "Stop 2:NEXT", "Stop 3:UPCOMING", "School:UPCOMING"]);
});

test("started just after leaving the school: no stop counts as passed yet", async () => {
  await running("PICKUP", drive(14.5725, 14.5765));
  assert.deepEqual(states(await computeVehicleEta(bus)), ["Stop 1:NEXT", "Stop 2:UPCOMING", "Stop 3:UPCOMING", "School:UPCOMING"]);
  await running("DROP", drive(14.5725, 14.5765));
  assert.deepEqual(states(await computeVehicleEta(bus)).slice(1), ["Stop 3:NEXT", "Stop 2:UPCOMING", "Stop 1:UPCOMING", "School:UPCOMING"]);
  await running("DROP", drive(14.55, 14.565)); // on the way to the school
  assert.equal(states(await computeVehicleEta(bus))[0], "School:NEXT");
});

test("evening: after the last drop the bus goes back to school", async () => {
  await running("DROP", drive(SCHOOL, 14.6, 14.595));
  const back = await computeVehicleEta(bus);
  assert.equal(back.session, "DROP");
  assert.deepEqual(states(back), ["School:PASSED", "Stop 3:PASSED", "Stop 2:PASSED", "Stop 1:PASSED", "School:NEXT"]);
  await running("DROP", drive(SCHOOL, 14.6, SCHOOL));
  assert.equal((await computeVehicleEta(bus)).tripState, "COMPLETED");
});

test("visits: stop 1 left out, the bus turns round at stop 2", () => {
  const pts = drive(SCHOOL, 14.59, SCHOOL).map((lat, i) => ({ lat, lng, t: i * 15000 }));
  const stops = [SCHOOL, 14.6, 14.59, 14.58, SCHOOL].map((lat, i) => ({ lat, lng, isSchool: i === 0 || i === 4 }));
  const { visits } = matchVisits(pts, stops);
  assert.equal(visits[1].skipped, true);
  for (const i of [0, 2, 3, 4]) assert.ok(visits[i].arrivedAt >= 0, `stop ${i}`);
  assert.ok(visits[3].arrivedAt > visits[2].arrivedAt, "stop 3 at its second passing");
});

test("trip history shows real pickup times, not the empty way out", async () => {
  const date = istDateString(Date.now() - 2 * 86400000);
  const lats = drive(SCHOOL, 14.6, SCHOOL);
  await running("PICKUP", lats, Date.parse(`${date}T08:00:00+05:30`), false);
  const h = await computeTripHistory(bus, { date, session: "PICKUP" });
  assert.deepEqual(h.stops.map((s) => [s.name, s.state]), [["School", "PASSED"], ["Stop 1", "PASSED"], ["Stop 2", "PASSED"], ["Stop 3", "PASSED"], ["School", "PASSED"]]);
  const times = h.stops.map((s) => Date.parse(s.actualArrival));
  assert.deepEqual(times, [...times].sort((a, b) => a - b));
  assert.equal(h.summary.stopsTotal, 4);
});

// ── Forgotten trips ──
const MIN = 60000;
const PLAN = [SCHOOL, 14.6, 14.59, 14.58, SCHOOL].map((lat, i) => ({ lat, lng, latitude: lat, longitude: lng, isSchool: i === 0 || i === 4 }));
const DROP_PLAN = [PLAN[0], PLAN[3], PLAN[2], PLAN[1], PLAN[4]];
/** the drive, then standing for some minutes; the last point is at time 0 */
const parked = (lats, minutes) => {
  const all = [...lats, ...Array(minutes * 4).fill(lats.at(-1))];
  return all.map((lat, i) => ({ lat, lng, t: (i + 1 - all.length) * 15000 }));
};

test("forgotten trip: over only after the round, and never while children may be on board", () => {
  const round = drive(SCHOOL, 14.6, SCHOOL);
  assert.equal(roundFinished(parked(round, 12), PLAN, "PICKUP", 0, 10), true);
  assert.equal(roundFinished(parked(round, 5), PLAN, "PICKUP", 0, 10), false, "too early");
  assert.equal(roundFinished(parked([SCHOOL], 60), PLAN, "PICKUP", 0, 10), false, "has not left yet");
  assert.equal(roundFinished(parked(drive(SCHOOL, 14.6, 14.576), 90), PLAN, "PICKUP", 0, 10), false, "breakdown before the school");
  assert.equal(roundFinished(parked(drive(SCHOOL, 14.6), 40), DROP_PLAN, "DROP", 0, 10), true, "all dropped, parked at home");
  assert.equal(roundFinished(parked(drive(SCHOOL, 14.59), 90), DROP_PLAN, "DROP", 0, 10), false, "one stop still open");
});

test("forgotten trip: the server ends it and the bus is free again", async () => {
  const lats = [...drive(SCHOOL, 14.6, SCHOOL), ...Array(48).fill(SCHOOL)];
  const trip = await running("PICKUP", lats);
  await endForgottenTrips();
  const done = await prisma.driverTrip.findUnique({ where: { id: trip.id } });
  assert.deepEqual([done.status, done.endReason, done.activeVehicleKey, done.activeDriverKey], ["COMPLETED", "AUTO", null, null]);
  const still = await running("PICKUP", drive(SCHOOL, 14.6, 14.59));
  await endForgottenTrips();
  assert.equal((await prisma.driverTrip.findUnique({ where: { id: still.id } })).status, "ACTIVE");
  await prisma.driverTrip.update({ where: { id: still.id }, data: { startedAt: new Date(Date.now() - 13 * 60 * MIN) } });
  await endForgottenTrips();
  assert.equal((await prisma.driverTrip.findUnique({ where: { id: still.id } })).endReason, "TIMEOUT");
});

test("driven line: a part left out by the road service is noticed", () => {
  const line = [[14.57, lng], [14.6, lng]];
  assert.equal(coversPoints(line, [{ lat: 14.575, lng }, { lat: 14.59, lng: lng + 0.0005 }]), true);
  assert.equal(coversPoints(line, [{ lat: 14.575, lng }, { lat: 14.585, lng: lng + 0.004 }]), false);
});

test("voice: English first, then the chosen language", () => {
  for (const key of ["BUS_LATE"])
    for (const lang of ["en", "hi", "te"]) {
      const a = alertText(key, lang, { bus: "AP39", stop: "Clock Tower", session: "PICKUP", reason: "TRAFFIC", late: 15 });
      assert.deepEqual(a.speech.map((x) => x.lang), lang === "en" ? ["en"] : ["en", lang]);
      assert.ok(a.speech.every((x) => x.text && !/undefined|null|NaN/.test(x.text)));
      if (lang === "te") assert.match(a.speech[1].text, /[\u0C00-\u0C7F]/);
      if (lang === "hi") assert.match(a.speech[1].text, /[\u0900-\u097F]/);
    }
});
