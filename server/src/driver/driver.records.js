// server/src/driver/driver.records.js — KM, fuel, weekly check and expenses from the driver app.
// Phones save first and send later, maybe twice: the ids made on the phone keep records single.
import { prisma } from "../config/db.js";
import { generateSignedUrl, uploadToR2 } from "../lib/r2.js";
import sharp from "sharp";
import { PHOTO_SLOTS, TYPES, bad, checkDate, cleanValues, isDay, onceKeyOf, sameValues, valuesOf } from "./records.rules.js";

const ID = /^[\w-]{10,64}$/;
const MAX_PHOTOS = 20;
const PHOTO_URL_SEC = 600;
const isTaken = (err) => err?.code === "P2002"; // unique index

export const withDetails = {
  photos: { select: { id: true, slot: true }, orderBy: { createdAt: "asc" } },
  changes: { orderBy: { createdAt: "desc" } },
};
const num = (v) => (v === null || v === undefined ? null : Number(v));
/** A record as the app and the ERP get it; `changes` are added by the ERP only */
export function publicRecord({ changes, onceKey: _key, reviewedById: _r, solvedById: _s, schoolId: _school, ...r }) {
  const asked = changes?.find((c) => c.byRole === "DRIVER");
  return {
    ...r,
    litres: num(r.litres),
    amount: num(r.amount),
    correction: asked && asked.status !== "APPROVED" ? { id: asked.id, status: asked.status } : null,
  };
}
const read = async (id) => publicRecord(await prisma.vehicleRecord.findUniqueOrThrow({ where: { id }, include: withDetails }));

/** Records this driver may see: their own, and the KM and checks of their bus */
const visibleTo = (driver) => ({
  schoolId: driver.schoolId,
  OR: [{ driverId: driver.id }, ...(driver.vehicleId ? [{ vehicleId: driver.vehicleId, type: { in: ["KM", "CHECK"] } }] : [])],
});
async function findFor(driver, id) {
  const record = await prisma.vehicleRecord.findFirst({ where: { AND: [{ id: String(id) }, visibleTo(driver)] }, include: withDetails });
  if (!record) throw bad("Record not found", "NOT_FOUND", 404);
  return record;
}

export async function listRecords(driver, month) {
  if (!isDay(`${month}-01`)) throw bad("Choose a valid month", "BAD_DATE");
  const rows = await prisma.vehicleRecord.findMany({
    where: { AND: [visibleTo(driver), { date: { startsWith: `${month}-` } }] },
    include: withDetails,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });
  return rows.map(publicRecord);
}

/** Saves a record; the same one again changes nothing */
export async function addRecord(driver, body = {}) {
  const { type } = body;
  if (!ID.test(body.id || "") || !TYPES.includes(type)) throw bad("This record is not valid");
  const date = checkDate(body.date);
  const values = cleanValues(type, body);
  const again = await prisma.vehicleRecord.findUnique({ where: { id: body.id } });
  if (again) {
    if (again.driverId !== driver.id || again.type !== type) throw bad("This record is not valid");
    if (type === "KM") return addKm(driver, again, values, body);
    // Changed on the phone after the answer to the first try was lost
    const now = { ...valuesOf(again), ...values, ...(type === "CHECK" ? {} : { date }) };
    return sameValues(valuesOf(again), now)
      ? read(again.id)
      : askCorrection(driver, again.id, { id: `${again.id}-2`, values: { ...values, date }, reason: null });
  }
  const vehicle = await prisma.schoolVehicle.findFirst({
    where: { id: String(body.vehicleId || ""), schoolId: driver.schoolId },
    select: { id: true, regNo: true },
  });
  if (!vehicle) throw bad("This bus is not at your school", "NO_BUS", 403);
  const phoneAt = phoneTime(body.createdAt);
  const onceKey = onceKeyOf(type, vehicle.id, date);
  const create = () =>
    prisma.vehicleRecord.create({
      data: {
        ...values,
        id: body.id, type, date, onceKey, phoneAt,
        ...(type === "KM" ? { startAt: values.startKm === null ? null : phoneAt, endAt: values.endKm === null ? null : phoneAt } : {}),
        status: type === "EXPENSE" ? "PENDING" : "SAVED",
        schoolId: driver.schoolId, vehicleId: vehicle.id, regNo: vehicle.regNo, driverId: driver.id, driverName: driver.name,
      },
    });
  for (let attempt = 0; ; attempt++) {
    const day = onceKey && (await prisma.vehicleRecord.findUnique({ where: { onceKey } }));
    if (day && type === "CHECK") throw bad("This week's check was already sent", "CHECK_DONE", 409);
    if (day) return addKm(driver, day, values, body);
    try {
      return await read((await create()).id);
    } catch (err) {
      if (!isTaken(err) || attempt > 1) throw err; // the other driver was a moment faster: look again
    }
  }
}
const phoneTime = (v) => {
  const t = Date.parse(v || "");
  return new Date(Number.isFinite(t) && t < Date.now() ? t : Date.now());
};

/** The start or end reading joins the record of the day */
async function addKm(driver, day, values, body) {
  for (const [field, at] of [["startKm", "startAt"], ["endKm", "endAt"]]) {
    const value = values[field];
    if (value === null) continue;
    const now = await prisma.vehicleRecord.findUniqueOrThrow({ where: { id: day.id } });
    if (now[field] === value) continue; // sent before
    if (now[field] !== null) throw bad("This KM was already entered for this day", "KM_DONE", 409);
    cleanValues("KM", { ...now, [field]: value }); // the end is not below the start
    const { count } = await prisma.vehicleRecord.updateMany({
      where: { id: day.id, [field]: null },
      data: {
        [field]: value,
        [at]: phoneTime(body.createdAt),
        ...(values.remarks && values.remarks !== now.remarks ? { remarks: [now.remarks, values.remarks].filter(Boolean).join(" · ").slice(0, 400) } : {}),
      },
    });
    if (!count) throw bad("This KM was already entered for this day", "KM_DONE", 409);
  }
  return read(day.id);
}

/** A sent record is changed only after the school agrees */
export async function askCorrection(driver, recordId, body = {}) {
  if (!ID.test(body.id || "")) throw bad("This correction is not valid");
  const record = await findFor(driver, recordId);
  if (record.changes.some((c) => c.id === body.id)) return publicRecord(record);
  if (record.status === "REJECTED") throw bad("The school has rejected this record");
  const before = valuesOf(record);
  const after = {
    ...before,
    ...cleanValues(record.type, body.values),
    ...("date" in before ? { date: checkDate(body.values?.date ?? record.date) } : {}),
  };
  await prisma.$transaction([
    // Only the newest question counts
    prisma.vehicleRecordChange.deleteMany({ where: { recordId: record.id, status: "PENDING" } }),
    ...(sameValues(before, after)
      ? []
      : [
          prisma.vehicleRecordChange.create({
            data: {
              id: body.id, recordId: record.id, byRole: "DRIVER", byId: driver.id, byName: driver.name,
              reason: String(body.reason || "").trim().slice(0, 200) || null, before, after,
            },
          }),
        ]),
  ]);
  return read(record.id);
}

export async function addPhoto(driver, recordId, { id, slot }, bytes) {
  const record = await findFor(driver, recordId);
  if (!ID.test(id || "") || !PHOTO_SLOTS[record.type].includes(slot)) throw bad("This photo is not valid");
  if (record.photos.some((p) => p.id === id)) return publicRecord(record);
  if (record.photos.length >= MAX_PHOTOS) throw bad("Too many photos");
  // Made new from its pixels: only a real picture passes, without the phone's hidden data
  const image = await sharp(Buffer.isBuffer(bytes) ? bytes : Buffer.alloc(0), { limitInputPixels: 50e6 })
    .rotate()
    .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 75 })
    .toBuffer()
    .catch(() => {
      throw bad("This photo cannot be read");
    });
  const key = `vehicle-records/${record.schoolId}/${record.id}/${id}.jpg`;
  await uploadToR2(key, image, "image/jpeg");
  await prisma.vehicleRecordPhoto
    .create({ data: { id, recordId: record.id, slot, key } })
    .catch((err) => {
      if (!isTaken(err)) throw err;
    });
  return read(record.id);
}

export const photoUrl = (key) => generateSignedUrl(key, PHOTO_URL_SEC);
export async function photoFor(driver, id) {
  const photo = await prisma.vehicleRecordPhoto.findFirst({ where: { id: String(id), record: visibleTo(driver) } });
  if (!photo) throw bad("Photo not found", "NOT_FOUND", 404);
  return { url: await photoUrl(photo.key) };
}
