-- Driver app release 1. ADDITIVE ONLY: one new column (default HARDWARE) and four
-- new tables. No existing row or column is changed or removed.
-- Run BEFORE deploying the new server code:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/driver_gps_release_1.sql
-- It runs in one transaction: if anything fails, nothing is applied.
BEGIN;

-- CreateEnum
CREATE TYPE "VehicleTrackingSource" AS ENUM ('HARDWARE', 'PHONE', 'AUTO');

-- CreateEnum
CREATE TYPE "DriverTripStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'INTERRUPTED');

-- AlterTable
ALTER TABLE "school_vehicles" ADD COLUMN     "trackingSource" "VehicleTrackingSource" NOT NULL DEFAULT 'HARDWARE';

-- CreateTable
CREATE TABLE "drivers" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "vehicleId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "tokenVersion" INTEGER NOT NULL DEFAULT 0,
    "deviceId" TEXT,
    "deviceName" TEXT,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "drivers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_trips" (
    "id" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "routeId" TEXT,
    "session" TEXT NOT NULL,
    "status" "DriverTripStatus" NOT NULL DEFAULT 'ACTIVE',
    "activeVehicleKey" TEXT,
    "activeDriverKey" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "startLatitude" DOUBLE PRECISION,
    "startLongitude" DOUBLE PRECISION,
    "endLatitude" DOUBLE PRECISION,
    "endLongitude" DOUBLE PRECISION,
    "lastPointAt" TIMESTAMP(3),
    "endReason" TEXT,

    CONSTRAINT "driver_trips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_locations" (
    "id" BIGSERIAL NOT NULL,
    "tripId" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "accuracy" DOUBLE PRECISION,
    "speed" DOUBLE PRECISION,
    "heading" DOUBLE PRECISION,
    "isMock" BOOLEAN NOT NULL DEFAULT false,
    "eventId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isLive" BOOLEAN NOT NULL DEFAULT true,
    "rejectReason" TEXT,

    CONSTRAINT "driver_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_source_logs" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "previousSource" "VehicleTrackingSource" NOT NULL,
    "newSource" "VehicleTrackingSource" NOT NULL,
    "changedById" TEXT,
    "changedByRole" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicle_source_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "drivers_phone_key" ON "drivers"("phone");

-- CreateIndex
CREATE INDEX "drivers_schoolId_idx" ON "drivers"("schoolId");

-- CreateIndex
CREATE INDEX "drivers_vehicleId_idx" ON "drivers"("vehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "driver_trips_activeVehicleKey_key" ON "driver_trips"("activeVehicleKey");

-- CreateIndex
CREATE UNIQUE INDEX "driver_trips_activeDriverKey_key" ON "driver_trips"("activeDriverKey");

-- CreateIndex
CREATE INDEX "driver_trips_vehicleId_startedAt_idx" ON "driver_trips"("vehicleId", "startedAt");

-- CreateIndex
CREATE INDEX "driver_trips_schoolId_startedAt_idx" ON "driver_trips"("schoolId", "startedAt");

-- CreateIndex
CREATE INDEX "driver_trips_driverId_startedAt_idx" ON "driver_trips"("driverId", "startedAt");

-- CreateIndex
CREATE INDEX "driver_locations_vehicleId_recordedAt_idx" ON "driver_locations"("vehicleId", "recordedAt");

-- CreateIndex
CREATE INDEX "driver_locations_tripId_recordedAt_idx" ON "driver_locations"("tripId", "recordedAt");

-- CreateIndex
CREATE INDEX "driver_locations_recordedAt_idx" ON "driver_locations"("recordedAt");

-- CreateIndex
CREATE UNIQUE INDEX "driver_locations_tripId_eventId_key" ON "driver_locations"("tripId", "eventId");

-- CreateIndex
CREATE INDEX "vehicle_source_logs_vehicleId_createdAt_idx" ON "vehicle_source_logs"("vehicleId", "createdAt");

-- CreateIndex
CREATE INDEX "vehicle_source_logs_schoolId_createdAt_idx" ON "vehicle_source_logs"("schoolId", "createdAt");

-- AddForeignKey
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "school_vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_trips" ADD CONSTRAINT "driver_trips_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_trips" ADD CONSTRAINT "driver_trips_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "school_vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_locations" ADD CONSTRAINT "driver_locations_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "driver_trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
