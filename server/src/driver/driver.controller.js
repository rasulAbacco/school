// server/src/driver/driver.controller.js — API used by the driver app
import bcrypt from "bcrypt";
import { prisma } from "../config/db.js";
import { normalizeDriverPhone, signDriverToken } from "./driver.auth.js";
import { ingestPoints, MAX_BATCH } from "./driver.location.js";
import { activeTripOf, closeTrip, publicTrip, startTrip } from "./driver.trip.js";
import {
  findRouteForVehicle,
  getTripPlan,
  tripProgress,
} from "../vehicle/routeEta.service.js";
import { markStudents, notComingCounts, studentsOfTrip } from "./driver.students.js";
import { reportDelay } from "./driver.delay.js";
import { raiseAlert, cancelAlert, openAlertOf, publicAlert } from "./driver.alert.js";
import { addPhoto, addRecord, askCorrection, listRecords, photoFor } from "./driver.records.js";
import { getRoadGeometry } from "../vehicle/roadRouting.service.js";

const RENEW_BEFORE_SEC = 15 * 24 * 3600;
const LATE_SYNC_MS = 48 * 60 * 60 * 1000; // offline points accepted this long after a trip
const LINE_WAIT_MS = 4000;
const DUMMY_HASH = bcrypt.hashSync("no-such-driver", 10);

const handle = (tag, fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (!err?.status) console.error(tag, err);
    if (!res.headersSent)
      res.status(err?.status || 500).json({
        success: false,
        code: err?.code && err.status ? err.code : undefined,
        message: err?.status ? err.message : "Server error",
      });
  }
};

// POST /api/driver/login { phone, password, deviceId, deviceName }
export const login = handle("[driver login]", async (req, res) => {
  const phone = normalizeDriverPhone(req.body?.phone);
  const password = String(req.body?.password || "");
  const driver = phone
    ? await prisma.driver.findUnique({ where: { phone } })
    : null;
  const ok = await bcrypt.compare(password, driver?.password || DUMMY_HASH);
  if (!driver || !ok)
    throw { status: 401, message: "Wrong mobile number or password" };
  if (!driver.isActive)
    throw { status: 403, message: "Your account is inactive. Contact your school" };

  // One phone per driver: logging in here logs the previous phone out
  const updated = await prisma.driver.update({
    where: { id: driver.id },
    data: {
      tokenVersion: { increment: 1 },
      lastLoginAt: new Date(),
      deviceId: String(req.body.deviceId || "").slice(0, 100) || null,
      deviceName: String(req.body.deviceName || "").slice(0, 100) || null,
    },
  });
  res.json({ success: true, token: signDriverToken(updated) });
});

// POST /api/driver/logout
export const logout = handle("[driver logout]", async (req, res) => {
  if (await activeTripOf(req.driver.id))
    throw { status: 409, message: "End the trip before logging out" };
  await prisma.driver.updateMany({
    where: { id: req.driver.id },
    data: { tokenVersion: { increment: 1 } },
  });
  res.json({ success: true });
});

// GET /api/driver/my-bus — everything the home screen needs
export const myBus = handle("[driver my-bus]", async (req, res) => {
  const d = req.driver;
  const trip = await activeTripOf(d.id);
  const bus = d.vehicle?.isActive ? d.vehicle : null;
  const route = bus ? await findRouteForVehicle(bus).catch(() => null) : null;
  const plan = route
    ? await getTripPlan(bus, { session: trip?.session }).catch(() => null)
    : null;
  // start / destination / stops are for app versions before 1.1
  const names = plan?.stops?.filter((s) => !s.isDepot).map((s) => s.name) || [];
  const rounds = {};
  if (route)
    for (const session of ["PICKUP", "DROP"])
      rounds[session] = await getTripPlan(bus, { session }).then(
        (p) => p?.stops.map((s) => ({ name: s.name, isSchool: s.isSchool })) || [],
        () => [],
      );
  const expiresSoon =
    req.driverTokenExp - Date.now() / 1000 < RENEW_BEFORE_SEC;
  res.json({
    success: true,
    ...(expiresSoon ? { token: signDriverToken(d) } : {}),
    data: {
      driver: { id: d.id, name: d.name, phone: d.phone, deviceName: d.deviceName },
      school: { name: d.school.name },
      bus: bus && {
        id: bus.id,
        regNo: bus.regNo,
        name: bus.vehicleName,
        type: bus.vehicleType,
        trackingSource: bus.trackingSource,
      },
      route: route && {
        id: route.id,
        name: route.name,
        code: route.code,
        session: plan?.session || null,
        start: names[0] || null,
        destination: names[names.length - 1] || null,
        stops: names,
        rounds, // both trips from start to end, the school included
        notComing: await notComingCounts(route.id), // { PICKUP: n, DROP: n } today
      },
      trip: publicTrip(trip),
    },
    serverTime: new Date().toISOString(),
  });
});

// POST /api/driver/trip/start { session, latitude?, longitude? }
export const tripStart = handle("[driver trip start]", async (req, res) => {
  const { trip, resumed } = await startTrip(req.driver, req.body || {});
  res.status(resumed ? 200 : 201).json({
    success: true,
    resumed,
    data: publicTrip(trip),
  });
});

// POST /api/driver/trip/end { tripId, latitude?, longitude? }
export const tripEnd = handle("[driver trip end]", async (req, res) => {
  const trip = await prisma.driverTrip.findFirst({
    where: { id: String(req.body?.tripId || ""), driverId: req.driver.id },
  });
  if (!trip) throw { status: 404, message: "Trip not found" };
  // Already closed (retry after a lost reply, or closed by staff) is fine too
  await closeTrip(trip.id, {
    status: "COMPLETED",
    endReason: "DRIVER",
    latitude: req.body.latitude,
    longitude: req.body.longitude,
  });
  const fresh = await prisma.driverTrip.findUnique({ where: { id: trip.id } });
  res.json({ success: true, data: publicTrip(fresh) });
});

// GET /api/driver/trip/active
export const tripActive = handle("[driver trip active]", async (req, res) => {
  res.json({
    success: true,
    data: publicTrip(await activeTripOf(req.driver.id)),
  });
});

// GET /api/driver/trip/route — what the map of the running trip shows: the stops
// in travel order, the line along the roads, and how far the bus has come
export const tripRoute = handle("[driver trip route]", async (req, res) => {
  const trip = await activeTripOf(req.driver.id);
  if (!trip) throw { status: 404, code: "TRIP_NOT_FOUND", message: "No trip is running" };
  const bus = req.driver.vehicle;
  const plan = bus && (await getTripPlan(bus, { session: trip.session }));
  const stops = plan?.stops || [];
  const points = stops.length
    ? await prisma.driverLocation.findMany({
        where: { tripId: trip.id, rejectReason: null },
        orderBy: { recordedAt: "asc" },
        select: { latitude: true, longitude: true, recordedAt: true },
      })
    : [];
  const [students, alert] = await Promise.all([
    studentsOfTrip(trip),
    openAlertOf(trip.id),
  ]);
  // The road line comes from another service: never let the map wait for it
  const line = await Promise.race([
    getRoadGeometry(stops.map((s) => ({ latitude: s.lat, longitude: s.lng }))).catch(() => null),
    new Promise((r) => setTimeout(() => r(null), LINE_WAIT_MS)),
  ]);
  res.json({
    success: true,
    data: {
      tripId: trip.id,
      name: plan?.routeName || null,
      stops,
      line,
      students,
      alert: publicAlert(alert),
      schoolPhone: req.driver.school.phone || null,
      progress: tripProgress(
        points.map((p) => ({ lat: p.latitude, lng: p.longitude, t: p.recordedAt.getTime() })),
        stops,
      ),
    },
  });
});

// POST /api/driver/trip/students { tripId, marks: [{ studentId, status, ago }] } (ago = ms since the tap)
export const tripStudents = handle("[driver students]", async (req, res) => {
  const { tripId, marks } = req.body || {};
  const trip = await tripForUpload(req.driver, tripId);
  res.json({ success: true, ...(await markStudents(trip, req.driver.vehicle, marks)) });
});

// POST /api/driver/trip/delay { id, tripId, reason, minutes? } — "Bus is late"
export const tripDelay = handle("[driver delay]", async (req, res) => {
  const trip = await tripForUpload(req.driver, req.body?.tripId);
  await reportDelay(trip, req.driver.vehicle, req.body);
  res.json({ success: true });
});

// ── KM, fuel, weekly check and expenses ──────────────────────────────────────
// GET /api/driver/records?month=YYYY-MM
export const recordList = handle("[driver records]", async (req, res) => {
  res.json({ success: true, data: await listRecords(req.driver, String(req.query.month || "")) });
});
// POST /api/driver/records { id, type, date, vehicleId, ... }
export const recordAdd = handle("[driver record]", async (req, res) => {
  res.json({ success: true, data: await addRecord(req.driver, req.body) });
});
// POST /api/driver/records/:id/corrections { id, values, reason }
export const recordCorrect = handle("[driver record correction]", async (req, res) => {
  res.json({ success: true, data: await askCorrection(req.driver, req.params.id, req.body) });
});
// POST /api/driver/records/:id/photos?id=&slot= — the JPEG itself is the body
export const recordPhoto = handle("[driver record photo]", async (req, res) => {
  res.json({ success: true, data: await addPhoto(req.driver, req.params.id, req.query, req.body) });
});
// GET /api/driver/records/photos/:id → { url } that works for a few minutes
export const recordPhotoUrl = handle("[driver record photo url]", async (req, res) => {
  res.json({ success: true, data: await photoFor(req.driver, req.params.id) });
});

// POST /api/driver/sos { id, tripId, latitude?, longitude? }
export const sos = handle("[driver sos]", async (req, res) => {
  const trip = await tripForUpload(req.driver, req.body?.tripId);
  res.json({ success: true, data: publicAlert(await raiseAlert(trip, req.body)) });
});

// GET /api/driver/sos/:id — has the school seen it?
export const sosStatus = handle("[driver sos status]", async (req, res) => {
  const alert = await prisma.driverAlert.findFirst({
    where: { id: req.params.id, driverId: req.driver.id },
  });
  if (!alert) throw { status: 404, message: "SOS not found" };
  res.json({ success: true, data: publicAlert(alert) });
});

// POST /api/driver/sos/:id/cancel — sent by mistake, or help is no longer needed
export const sosCancel = handle("[driver sos cancel]", async (req, res) => {
  await cancelAlert(req.params.id, req.driver.id);
  res.json({ success: true });
});

async function tripForUpload(driver, tripId) {
  const trip = await prisma.driverTrip.findFirst({
    where: { id: String(tripId || ""), driverId: driver.id },
  });
  if (!trip) throw { status: 404, code: "TRIP_NOT_FOUND", message: "Trip not found" };
  if (trip.endedAt && Date.now() - trip.endedAt.getTime() > LATE_SYNC_MS)
    throw { status: 410, code: "TRIP_CLOSED", message: "Trip is closed" };
  return trip;
}

// POST /api/driver/location — one point, sent by the phone's native service.
// Header X-Trip-Id names the trip. 410 tells the app that staff ended the trip.
export const locationSingle = handle("[driver location]", async (req, res) => {
  const trip = await tripForUpload(req.driver, req.headers["x-trip-id"]);
  const result = await ingestPoints({
    trip,
    driver: req.driver,
    points: [req.body],
  });
  // Say so at once, even if this last point was still saved: the app then stops
  if (trip.status !== "ACTIVE")
    throw { status: 410, code: "TRIP_CLOSED", message: "Trip has ended" };
  res.json({ success: true, ...result });
});

// POST /api/driver/location/batch { tripId, points: [...] } — offline sync
export const locationBatch = handle("[driver batch]", async (req, res) => {
  const { tripId, points } = req.body || {};
  if (!Array.isArray(points) || !points.length || points.length > MAX_BATCH)
    throw { status: 400, message: `Send 1 to ${MAX_BATCH} points` };
  const trip = await tripForUpload(req.driver, tripId);
  const result = await ingestPoints({ trip, driver: req.driver, points });
  res.json({ success: true, ...result, tripStatus: trip.status });
});

// GET /api/driver/location/status
export const locationStatus = handle("[driver status]", async (req, res) => {
  const trip = await activeTripOf(req.driver.id);
  const last = trip
    ? await prisma.driverLocation.findFirst({
        where: { tripId: trip.id },
        orderBy: { recordedAt: "desc" },
        select: { recordedAt: true, receivedAt: true, accuracy: true, rejectReason: true },
      })
    : null;
  res.json({
    success: true,
    data: {
      trip: publicTrip(trip),
      last,
      trackingSource: req.driver.vehicle?.trackingSource || null,
    },
    serverTime: new Date().toISOString(),
  });
});
