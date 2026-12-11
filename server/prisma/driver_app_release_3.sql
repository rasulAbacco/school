-- Driver app release 3: "not coming today" + "bus is late". ADDITIVE ONLY: two
-- new tables. No existing table, row or column is changed or removed.
-- Needs release 1 and 2 (driver_gps_release_1.sql, driver_app_release_2.sql) first.
-- Run BEFORE deploying the new server code:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/driver_app_release_3.sql
-- It runs in one transaction: if anything fails, nothing is applied.
BEGIN;

-- CreateTable
CREATE TABLE "bus_absences" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "parentId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "session" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bus_absences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_delays" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "minutes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trip_delays_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bus_absences_studentId_date_session_key" ON "bus_absences"("studentId", "date", "session");

-- CreateIndex
CREATE INDEX "trip_delays_tripId_createdAt_idx" ON "trip_delays"("tripId", "createdAt");

-- AddForeignKey
ALTER TABLE "bus_absences" ADD CONSTRAINT "bus_absences_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_delays" ADD CONSTRAINT "trip_delays_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "driver_trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
