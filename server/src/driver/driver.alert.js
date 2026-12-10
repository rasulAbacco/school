// server/src/driver/driver.alert.js — SOS from the driver app
import { prisma } from "../config/db.js";

const num = (v, max) =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= max ? v : null;

export const publicAlert = (a) =>
  a && { id: a.id, createdAt: a.createdAt, seenAt: a.seenAt, resolvedAt: a.resolvedAt };

/** The open SOS of a trip, or null */
export const openAlertOf = (tripId) =>
  prisma.driverAlert
    .findFirst({ where: { tripId, resolvedAt: null }, orderBy: { createdAt: "desc" } })
    .catch((err) => {
      console.error("[sos]", err.message);
      return null; // the map of the trip must work all the same
    });

export async function raiseAlert(trip, { id, latitude, longitude }) {
  if (typeof id !== "string" || !/^[\w-]{16,64}$/.test(id))
    throw { status: 400, message: "Invalid SOS" };
  const again = await prisma.driverAlert.findUnique({ where: { id } });
  if (again) {
    if (again.tripId !== trip.id) throw { status: 409, message: "Invalid SOS" };
    return again;
  }
  // A second press while one is open is the same emergency
  const open = await prisma.driverAlert.findFirst({ where: { tripId: trip.id, resolvedAt: null } });
  if (open) return open;
  let position = { latitude: num(latitude, 90), longitude: num(longitude, 180) };
  if (position.latitude === null || position.longitude === null)
    position = (await prisma.driverLocation.findFirst({
      where: { tripId: trip.id, rejectReason: null },
      orderBy: { recordedAt: "desc" },
      select: { latitude: true, longitude: true },
    })) || { latitude: null, longitude: null };
  try {
    return await prisma.driverAlert.create({
      data: {
        id,
        tripId: trip.id,
        driverId: trip.driverId,
        vehicleId: trip.vehicleId,
        schoolId: trip.schoolId,
        ...position,
      },
    });
  } catch (err) {
    if (err?.code !== "P2002") throw err;
    return prisma.driverAlert.findUnique({ where: { id } }); // sent twice at once
  }
}

export async function cancelAlert(id, driverId) {
  await prisma.driverAlert.updateMany({
    where: { id, driverId, resolvedAt: null },
    data: { resolvedAt: new Date(), resolvedByRole: "DRIVER", resolvedById: driverId },
  });
}
