-- Driver app release 2: students on the bus + SOS. ADDITIVE ONLY: two new
-- tables. No existing table, row or column is changed or removed.
-- Needs release 1 (driver_gps_release_1.sql) first.
-- Run BEFORE deploying the new server code:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/driver_app_release_2.sql
-- It runs in one transaction: if anything fails, nothing is applied.
BEGIN;

-- CreateTable
CREATE TABLE "trip_students" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "stopId" TEXT,
    "status" TEXT NOT NULL,
    "markedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trip_students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_alerts" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "seenAt" TIMESTAMP(3),
    "seenByRole" TEXT,
    "seenById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolvedByRole" TEXT,
    "resolvedById" TEXT,

    CONSTRAINT "driver_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "trip_students_studentId_markedAt_idx" ON "trip_students"("studentId", "markedAt");

-- CreateIndex
CREATE UNIQUE INDEX "trip_students_tripId_studentId_key" ON "trip_students"("tripId", "studentId");

-- CreateIndex
CREATE INDEX "driver_alerts_schoolId_resolvedAt_idx" ON "driver_alerts"("schoolId", "resolvedAt");

-- CreateIndex
CREATE INDEX "driver_alerts_tripId_idx" ON "driver_alerts"("tripId");

-- AddForeignKey
ALTER TABLE "trip_students" ADD CONSTRAINT "trip_students_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "driver_trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_students" ADD CONSTRAINT "trip_students_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_alerts" ADD CONSTRAINT "driver_alerts_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "driver_trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;


COMMIT;
