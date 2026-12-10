// server/src/fleet/fleet.controller.js
// Drivers + GPS source switch, shared by the Super Admin, Admin and Bus Head
// screens. Every query is limited to the caller's schools (fleet.scope.js).
import bcrypt from "bcrypt";
import { prisma } from "../config/db.js";
import { normalizeDriverPhone } from "../driver/driver.auth.js";
import { closeTrip } from "../driver/driver.trip.js";
import { schoolsInScope, schoolIdsInScope } from "./fleet.scope.js";
import {
  getActiveTrips,
  getLatestHardwarePoint,
  getLatestPhonePoint,
  publishSourceChange,
} from "../vehicle/liveTracking.service.js";
import { forgetTrackingSource } from "../vehicle/trackingSource.service.js";
import { invalidateVehicleEta } from "../vehicle/routeEta.service.js";

export const handle = (tag, fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (!err?.status) console.error(tag, err);
    if (!res.headersSent)
      res.status(err?.status || 500).json({
        success: false,
        message: err?.status ? err.message : "Server error",
      });
  }
};

const canManageDrivers = (user) => user.userType !== "busHead";
const requireManage = (user) => {
  if (!canManageDrivers(user))
    throw { status: 403, message: "Only an Admin or Super Admin can change drivers" };
};

// GET /api/fleet/schools
export const listSchools = handle("[fleet schools]", async (req, res) => {
  res.json({
    success: true,
    data: await schoolsInScope(req.user),
    canManageDrivers: canManageDrivers(req.user),
  });
});

// ── Buses + GPS source ───────────────────────────────────────────────────────
const health = (p) =>
  p && { ts: p.ts, ageSec: p.ageSec, isStale: p.isStale, speed: p.speed };

// GET /api/fleet/vehicles?schoolId=
export const listVehicles = handle("[fleet vehicles]", async (req, res) => {
  const ids = await schoolIdsInScope(req.user, req.query.schoolId);
  const vehicles = await prisma.schoolVehicle.findMany({
    where: { schoolId: { in: ids }, isActive: true },
    select: {
      id: true,
      regNo: true,
      vehicleName: true,
      vehicleType: true,
      schoolId: true,
      deviceId: true,
      trackingSource: true,
      school: { select: { name: true } },
      drivers: { where: { isActive: true }, select: { id: true, name: true } },
    },
    orderBy: [{ schoolId: "asc" }, { regNo: "asc" }],
  });
  const trips = await getActiveTrips(vehicles.map((v) => v.id));
  const data = await Promise.all(
    vehicles.map(async ({ deviceId, school, ...v }) => {
      const [hardware, phone] = await Promise.all([
        getLatestHardwarePoint({ id: v.id, deviceId }).catch(() => null),
        getLatestPhonePoint(v).catch(() => null),
      ]);
      return {
        ...v,
        schoolName: school.name,
        trip: trips.get(v.id) || null,
        hardware: health(hardware),
        phone: health(phone),
      };
    }),
  );
  res.json({ success: true, data, serverTime: new Date().toISOString() });
});

// PATCH /api/fleet/vehicles/:id/source { source: HARDWARE|PHONE, reason? }
export const switchSource = handle("[fleet source]", async (req, res) => {
  const source = req.body?.source;
  if (source !== "HARDWARE" && source !== "PHONE")
    throw { status: 400, message: "source must be HARDWARE or PHONE" };
  const ids = await schoolIdsInScope(req.user);
  const vehicle = await prisma.schoolVehicle.findFirst({
    where: { id: req.params.id, schoolId: { in: ids } },
    select: { id: true, schoolId: true, deviceId: true, trackingSource: true },
  });
  if (!vehicle) throw { status: 404, message: "Bus not found" };

  if (vehicle.trackingSource !== source) {
    await prisma.$transaction(async (tx) => {
      // guarded by the old value, so two people switching at once log it once
      const { count } = await tx.schoolVehicle.updateMany({
        where: { id: vehicle.id, trackingSource: vehicle.trackingSource },
        data: { trackingSource: source },
      });
      if (!count) throw { status: 409, message: "Someone else just changed this bus. Refresh and try again" };
      await tx.vehicleSourceLog.create({
        data: {
          vehicleId: vehicle.id,
          schoolId: vehicle.schoolId,
          previousSource: vehicle.trackingSource,
          newSource: source,
          changedById: req.user.id,
          changedByRole: req.user.role,
          reason: String(req.body.reason || "").slice(0, 200) || null,
        },
      });
    });
    forgetTrackingSource(vehicle.id);
    invalidateVehicleEta(vehicle.id);
    await publishSourceChange(vehicle, source);
  }
  res.json({ success: true, data: { id: vehicle.id, trackingSource: source } });
});

// ── Drivers ──────────────────────────────────────────────────────────────────
const DRIVER_SELECT = {
  id: true,
  name: true,
  phone: true,
  schoolId: true,
  vehicleId: true,
  isActive: true,
  deviceName: true,
  lastLoginAt: true,
  createdAt: true,
  school: { select: { name: true } },
  vehicle: { select: { regNo: true, vehicleName: true } },
  trips: {
    orderBy: { startedAt: "desc" },
    take: 1,
    select: { id: true, status: true, session: true, startedAt: true, endedAt: true, lastPointAt: true },
  },
};

const publicDriver = ({ school, vehicle, trips, ...d }) => ({
  ...d,
  schoolName: school.name,
  busRegNo: vehicle?.regNo || null,
  busName: vehicle?.vehicleName || null,
  lastTrip: trips[0] || null,
});

const cleanName = (v) => String(v || "").trim().slice(0, 100);
const checkPassword = (v) => {
  const s = String(v || "");
  if (s.length < 8 || s.length > 72)
    throw { status: 400, message: "Password must be at least 8 characters" };
  return s;
};

async function checkBus(vehicleId, schoolId) {
  if (!vehicleId) return null;
  const bus = await prisma.schoolVehicle.findFirst({
    where: { id: vehicleId, schoolId, isActive: true },
    select: { id: true },
  });
  if (!bus) throw { status: 400, message: "Choose an active bus of the same school" };
  return bus.id;
}

async function findDriver(req) {
  const ids = await schoolIdsInScope(req.user);
  const driver = await prisma.driver.findFirst({
    where: { id: req.params.id, schoolId: { in: ids } },
  });
  if (!driver) throw { status: 404, message: "Driver not found" };
  return driver;
}

const sendDriver = async (res, id, status = 200) =>
  res.status(status).json({
    success: true,
    data: publicDriver(
      await prisma.driver.findUnique({ where: { id }, select: DRIVER_SELECT }),
    ),
  });

const phoneTaken = (err) => {
  if (err?.code === "P2002")
    throw { status: 409, message: "A driver with this mobile number already exists" };
  throw err;
};

// GET /api/fleet/drivers?schoolId=
export const listDrivers = handle("[fleet drivers]", async (req, res) => {
  const ids = await schoolIdsInScope(req.user, req.query.schoolId);
  const rows = await prisma.driver.findMany({
    where: { schoolId: { in: ids } },
    select: DRIVER_SELECT,
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });
  res.json({ success: true, data: rows.map(publicDriver) });
});

// POST /api/fleet/drivers { schoolId, name, phone, password, vehicleId? }
export const createDriver = handle("[fleet create driver]", async (req, res) => {
  requireManage(req.user);
  const b = req.body || {};
  if (!b.schoolId) throw { status: 400, message: "Choose a school" };
  const [schoolId] = await schoolIdsInScope(req.user, b.schoolId);
  const name = cleanName(b.name);
  const phone = normalizeDriverPhone(b.phone);
  if (!name) throw { status: 400, message: "Enter the driver's name" };
  if (!phone) throw { status: 400, message: "Enter a valid 10-digit mobile number" };
  const password = await bcrypt.hash(checkPassword(b.password), 12);
  const vehicleId = await checkBus(b.vehicleId, schoolId);
  const driver = await prisma.driver
    .create({ data: { name, phone, password, schoolId, vehicleId } })
    .catch(phoneTaken);
  await sendDriver(res, driver.id, 201);
});

// PATCH /api/fleet/drivers/:id { name?, phone?, vehicleId?, isActive? }
export const updateDriver = handle("[fleet update driver]", async (req, res) => {
  requireManage(req.user);
  const driver = await findDriver(req);
  const b = req.body || {};
  const data = {};
  if (b.name !== undefined) {
    data.name = cleanName(b.name);
    if (!data.name) throw { status: 400, message: "Enter the driver's name" };
  }
  if (b.phone !== undefined) {
    data.phone = normalizeDriverPhone(b.phone);
    if (!data.phone) throw { status: 400, message: "Enter a valid 10-digit mobile number" };
  }
  const active = await prisma.driverTrip.findUnique({
    where: { activeDriverKey: driver.id },
  });
  if (b.vehicleId !== undefined && (b.vehicleId || null) !== driver.vehicleId) {
    if (active)
      throw { status: 409, message: "End the running trip before changing the bus" };
    data.vehicleId = await checkBus(b.vehicleId, driver.schoolId);
  }
  if (b.isActive !== undefined && !!b.isActive !== driver.isActive) {
    data.isActive = !!b.isActive;
    if (!data.isActive) {
      data.tokenVersion = { increment: 1 };
      if (active)
        await closeTrip(active.id, { status: "INTERRUPTED", endReason: "DEACTIVATED" });
    }
  }
  if (Object.keys(data).length)
    await prisma.driver.update({ where: { id: driver.id }, data }).catch(phoneTaken);
  await sendDriver(res, driver.id);
});

// POST /api/fleet/drivers/:id/reset-password { password } — also logs the phone out
export const resetPassword = handle("[fleet reset password]", async (req, res) => {
  requireManage(req.user);
  const driver = await findDriver(req);
  const password = await bcrypt.hash(checkPassword(req.body?.password), 12);
  await prisma.driver.update({
    where: { id: driver.id },
    data: { password, tokenVersion: { increment: 1 } },
  });
  await sendDriver(res, driver.id);
});

// POST /api/fleet/drivers/:id/end-trip — recovery when a phone is lost or dead
export const endDriverTrip = handle("[fleet end trip]", async (req, res) => {
  const driver = await findDriver(req); // Bus Heads may do this as well
  const trip = await prisma.driverTrip.findUnique({
    where: { activeDriverKey: driver.id },
  });
  if (!trip) throw { status: 409, message: "This driver has no running trip" };
  await closeTrip(trip.id, { status: "INTERRUPTED", endReason: "STAFF" });
  await sendDriver(res, driver.id);
});
