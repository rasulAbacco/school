// server/src/driver/driver.trip.js — trip lifecycle (used by driver app + ERP)
import { prisma } from "../config/db.js";
import { findRouteForVehicle } from "../vehicle/routeEta.service.js";

// A trip with no GPS for this long is treated as abandoned when someone else
// needs the bus.
const ABANDONED_MS =
  Number(process.env.DRIVER_TRIP_ABANDONED_MIN || 60) * 60 * 1000;
const MAX_TRIP_MS = 12 * 60 * 60 * 1000;

const coord = (v, max) =>
  v !== null && v !== undefined && Number.isFinite(Number(v)) &&
  Math.abs(Number(v)) <= max
    ? Number(v)
    : null;

export const publicTrip = (t) =>
  t && {
    id: t.id,
    session: t.session,
    status: t.status,
    startedAt: t.startedAt,
    endedAt: t.endedAt,
    lastPointAt: t.lastPointAt,
    vehicleId: t.vehicleId,
  };

/** Closes a trip once. Returns false when it was already closed. */
export async function closeTrip(tripId, { status, endReason, latitude, longitude }) {
  const { count } = await prisma.driverTrip.updateMany({
    where: { id: tripId, status: "ACTIVE" },
    data: {
      status,
      endReason,
      endedAt: new Date(),
      endLatitude: coord(latitude, 90),
      endLongitude: coord(longitude, 180),
      activeVehicleKey: null,
      activeDriverKey: null,
    },
  });
  return count > 0;
}

/** Running trip of a driver; one left open for over 12 h is closed here. */
export async function activeTripOf(driverId) {
  const trip = await prisma.driverTrip.findUnique({
    where: { activeDriverKey: driverId },
  });
  if (trip && Date.now() - trip.startedAt.getTime() > MAX_TRIP_MS) {
    await closeTrip(trip.id, { status: "INTERRUPTED", endReason: "TIMEOUT" });
    return null;
  }
  return trip;
}

export async function startTrip(driver, { session, latitude, longitude }) {
  const vehicle = driver.vehicle;
  if (!vehicle || !vehicle.isActive || vehicle.schoolId !== driver.schoolId)
    throw { status: 409, message: "No active bus is assigned to you. Contact your school" };
  if (session !== "PICKUP" && session !== "DROP")
    throw { status: 400, message: "Choose morning pickup or evening drop" };

  const mine = await activeTripOf(driver.id);
  if (mine) return { trip: mine, resumed: true };

  const other = await prisma.driverTrip.findUnique({
    where: { activeVehicleKey: vehicle.id },
    include: { driver: { select: { name: true } } },
  });
  // Started by this same driver a moment ago (double tap)
  if (other?.driverId === driver.id) return { trip: other, resumed: true };
  if (other) {
    const seen = (other.lastPointAt || other.startedAt).getTime();
    if (Date.now() - seen < ABANDONED_MS)
      throw {
        status: 409,
        message: `${other.driver.name} is already running a trip on this bus`,
      };
    await closeTrip(other.id, { status: "INTERRUPTED", endReason: "TIMEOUT" });
  }

  const route = await findRouteForVehicle(vehicle).catch(() => null);
  try {
    const trip = await prisma.driverTrip.create({
      data: {
        driverId: driver.id,
        vehicleId: vehicle.id,
        schoolId: driver.schoolId,
        routeId: route?.id || null,
        session,
        activeVehicleKey: vehicle.id,
        activeDriverKey: driver.id,
        startLatitude: coord(latitude, 90),
        startLongitude: coord(longitude, 180),
      },
    });
    return { trip, resumed: false };
  } catch (err) {
    if (err?.code !== "P2002") throw err;
    // Double tap or two phones at the same moment: the unique index decided
    const again = await activeTripOf(driver.id);
    if (again) return { trip: again, resumed: true };
    throw { status: 409, message: "A trip is already running on this bus" };
  }
}
