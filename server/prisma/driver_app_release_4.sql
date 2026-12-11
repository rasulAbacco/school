-- Driver app release 4: KM readings, fuel, weekly vehicle check, other expenses.
-- ADDITIVE ONLY: three new tables. No existing table, row or column is changed or
-- removed. Needs release 1 (driver_gps_release_1.sql) first.
-- Run BEFORE deploying the new server code:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/driver_app_release_4.sql
-- It runs in one transaction: if anything fails, nothing is applied.
BEGIN;

-- CreateTable
CREATE TABLE "vehicle_records" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "vehicleId" TEXT,
    "regNo" TEXT NOT NULL,
    "driverId" TEXT,
    "driverName" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "time" TEXT,
    "onceKey" TEXT,
    "startKm" INTEGER,
    "startAt" TIMESTAMP(3),
    "endKm" INTEGER,
    "endAt" TIMESTAMP(3),
    "odometer" INTEGER,
    "fuelType" TEXT,
    "litres" DECIMAL(10,2),
    "amount" DECIMAL(12,2),
    "payment" TEXT,
    "category" TEXT,
    "place" TEXT,
    "description" TEXT,
    "remarks" TEXT,
    "checks" JSONB,
    "problems" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'SAVED',
    "reviewedAt" TIMESTAMP(3),
    "reviewedByRole" TEXT,
    "reviewedById" TEXT,
    "reviewNote" TEXT,
    "solvedAt" TIMESTAMP(3),
    "solvedByRole" TEXT,
    "solvedById" TEXT,
    "solvedNote" TEXT,
    "phoneAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicle_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_record_photos" (
    "id" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "slot" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicle_record_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_record_changes" (
    "id" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "byRole" TEXT NOT NULL,
    "byId" TEXT,
    "byName" TEXT,
    "reason" TEXT,
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewedAt" TIMESTAMP(3),
    "reviewedByRole" TEXT,
    "reviewedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicle_record_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_records_onceKey_key" ON "vehicle_records"("onceKey");

-- CreateIndex
CREATE INDEX "vehicle_records_schoolId_date_idx" ON "vehicle_records"("schoolId", "date");

-- CreateIndex
CREATE INDEX "vehicle_records_vehicleId_date_idx" ON "vehicle_records"("vehicleId", "date");

-- CreateIndex
CREATE INDEX "vehicle_records_driverId_date_idx" ON "vehicle_records"("driverId", "date");

-- CreateIndex
CREATE INDEX "vehicle_record_photos_recordId_idx" ON "vehicle_record_photos"("recordId");

-- CreateIndex
CREATE INDEX "vehicle_record_changes_recordId_createdAt_idx" ON "vehicle_record_changes"("recordId", "createdAt");

-- AddForeignKey
ALTER TABLE "vehicle_records" ADD CONSTRAINT "vehicle_records_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_records" ADD CONSTRAINT "vehicle_records_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "school_vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_records" ADD CONSTRAINT "vehicle_records_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_record_photos" ADD CONSTRAINT "vehicle_record_photos_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "vehicle_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_record_changes" ADD CONSTRAINT "vehicle_record_changes_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "vehicle_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;


COMMIT;
