import { prisma } from "../config/db.js";
import { staffSchoolWhere } from "../fleet/fleet.scope.js";

/** Devices worn by students, or fitted to buses, of the user's schools. */
const devicesInScope = async (user) => {
  const school = staffSchoolWhere(user);
  const buses = await prisma.schoolVehicle.findMany({
    where: { school, deviceId: { not: null } },
    select: { deviceId: true },
  });
  const imeis = buses.map((b) => b.deviceId.trim()).filter(Boolean);
  return { OR: [{ student: { school } }, { imei: { in: imeis } }] };
};

/*
   GET latest location
   for single device
*/

export const getLatestLocationService =
  async (deviceId, user) => {

    const location =
      await prisma.deviceLocation.findFirst({
        where: {
          deviceId,
          device: await devicesInScope(user),
        },

        orderBy: {
          timestamp: "desc",
        },
      });

    if (!location) {
      return null;
    }

    return {
      id: location.id.toString(),

      deviceId:
        location.deviceId,

      latitude: Number(
        location.latitude
      ),

      longitude: Number(
        location.longitude
      ),
    };

  };

/*
   GET latest location
   for ALL devices
*/

export const getAllLocationsService = async (user) => {
  const grouped = await prisma.deviceLocation.groupBy({
    by: ["deviceId"],
    where: { device: await devicesInScope(user) },
    _max: { timestamp: true },
  });

  const locations = await Promise.all(
    grouped.map((item) =>
      prisma.deviceLocation.findFirst({
        where: {
          deviceId: item.deviceId,
          timestamp: item._max.timestamp,
          // ✅ FIX: Only fetch rows where lat/lng are NOT null
          latitude: { not: null },
          longitude: { not: null },
        },
      })
    )
  );

  // ✅ FIX: Filter out nulls (devices that had NO valid location at all)
  return locations
    .filter(
      (location) =>
        location !== null &&
        location.latitude !== null &&
        location.longitude !== null
    )
    .map((location) => ({
      id: location.id.toString(),
      deviceId: location.deviceId,
      latitude: Number(location.latitude),
      longitude: Number(location.longitude),
      battery: location.battery,
      speed: location.speed,
      timestamp: location.timestamp,
    }));
};