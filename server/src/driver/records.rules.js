// server/src/driver/records.rules.js — what a KM, fuel, check or expense record may contain.
// The driver app has the same lists in driver-app/src/lib/records.js (compared by the test).
export const TYPES = ["KM", "FUEL", "CHECK", "EXPENSE"];
export const FUELS = ["DIESEL", "PETROL", "OTHER"];
export const PAYMENTS = ["CASH", "UPI", "CARD", "OTHER"];
export const CATEGORIES = [
  "ENGINE_OIL", "TYRE", "PUNCTURE", "BATTERY", "WASHING", "REPAIR",
  "TOLL", "PARKING", "SPARE_PARTS", "EMERGENCY", "OTHER",
];
// The first answer is the good one, every other answer is a problem
export const CHECKS = {
  TYRES: ["GOOD", "PROBLEM"],
  ENGINE_OIL: ["GOOD", "LOW", "CHANGE"],
  BRAKES: ["GOOD", "PROBLEM"],
  BATTERY: ["GOOD", "PROBLEM"],
  HEADLIGHTS: ["WORKING", "NOT_WORKING"],
  INDICATORS: ["WORKING", "NOT_WORKING"],
  HORN: ["WORKING", "NOT_WORKING"],
  WIPERS: ["GOOD", "PROBLEM"],
  COOLANT: ["GOOD", "LOW"],
  MIRRORS: ["GOOD", "BROKEN"],
  FIRST_AID: ["AVAILABLE", "NOT_AVAILABLE"],
  FIRE_EXTINGUISHER: ["AVAILABLE", "NOT_AVAILABLE"],
};
export const PHOTO_SLOTS = { KM: ["START", "END"], FUEL: ["BILL"], EXPENSE: ["BILL"], CHECK: Object.keys(CHECKS) };

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_KM = 9999999;
const MAX_AGE_DAYS = 366;
/** The driver app shows its own text for `code`, the ERP shows `message` */
export const bad = (message, code = "BAD_RECORD", status = 400) => ({ status, code, message });

const istDay = (ms) => new Date(ms + 330 * 60 * 1000).toISOString().slice(0, 10);
export const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toJSON()?.slice(0, 10) === d;
/** Monday of the week */
export const weekOf = (day) => {
  const t = Date.parse(`${day}T00:00:00Z`);
  return new Date(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY_MS).toISOString().slice(0, 10);
};
export const onceKeyOf = (type, vehicleId, date) =>
  type === "KM" ? `KM:${vehicleId}:${date}` : type === "CHECK" ? `CHECK:${vehicleId}:${weekOf(date)}` : null;

export function checkDate(value, now = Date.now()) {
  const date = String(value || "");
  // Ten minutes for phones whose clock is a little fast around midnight
  if (!isDay(date) || date > istDay(now + 10 * 60 * 1000) || date < istDay(now - MAX_AGE_DAYS * DAY_MS))
    throw bad("The date is not valid, is in the future or is more than a year ago", "BAD_DATE");
  return date;
}
const empty = (v) => v === undefined || v === null || v === "";
const km = (v, name) => {
  if (empty(v)) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > MAX_KM) throw bad(`${name} is not a valid number`);
  return n;
};
const money = (v, name) => {
  const n = Math.round(Number(empty(v) ? NaN : v) * 100) / 100;
  if (!(n > 0) || n >= 1e8) throw bad(`${name} is not a valid number`);
  return n;
};
const text = (v, max = 200) => (empty(v) ? null : String(v).trim().slice(0, max) || null);
const oneOf = (v, list, name) => {
  if (!list.includes(v)) throw bad(`Choose a valid ${name}`);
  return v;
};

/** Checks the values of one record and leaves out everything that does not belong to its type. */
export function cleanValues(type, v = {}) {
  if (type === "KM") {
    const startKm = km(v.startKm, "Starting KM");
    const endKm = km(v.endKm, "Ending KM");
    if (startKm === null && endKm === null) throw bad("Enter the KM");
    if (startKm !== null && endKm !== null && endKm < startKm)
      throw bad("Ending KM cannot be less than starting KM", "END_LESS");
    return { startKm, endKm, remarks: text(v.remarks) };
  }
  if (type === "CHECK") {
    const checks = {};
    let problems = 0;
    for (const [item, answers] of Object.entries(CHECKS)) {
      const value = oneOf(v.checks?.[item]?.value, answers, `answer for ${item}`);
      const isProblem = value !== answers[0];
      if (isProblem) problems++;
      const note = isProblem ? text(v.checks[item].note) : null;
      checks[item] = note ? { value, note } : { value };
    }
    return { checks, problems, odometer: km(v.odometer, "Meter KM"), remarks: text(v.remarks) };
  }
  const shared = {
    time: /^([01]\d|2[0-3]):[0-5]\d$/.test(v.time || "") ? v.time : null,
    amount: money(v.amount, "Amount"),
    payment: oneOf(v.payment, PAYMENTS, "payment type"),
    place: text(v.place, 100),
    odometer: km(v.odometer, "Meter KM"),
    remarks: text(v.remarks),
  };
  if (type === "FUEL")
    return { ...shared, fuelType: oneOf(v.fuelType, FUELS, "fuel type"), litres: money(v.litres, "Litres") };
  return { ...shared, category: oneOf(v.category, CATEGORIES, "category"), description: text(v.description) };
}

const FIELDS = {
  KM: ["startKm", "endKm", "remarks"],
  FUEL: ["date", "time", "fuelType", "litres", "amount", "payment", "place", "odometer", "remarks"],
  CHECK: ["checks", "problems", "odometer", "remarks"],
  EXPENSE: ["date", "time", "category", "amount", "payment", "place", "description", "odometer", "remarks"],
};
const plain = (v) => (v === null || v === undefined ? null : typeof v?.toNumber === "function" ? v.toNumber() : v);
/** The values of a record that can be changed, numbers as numbers */
export const valuesOf = (r) => Object.fromEntries(FIELDS[r.type].map((k) => [k, plain(r[k])]));
const sorted = (v) =>
  v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v;
export const sameValues = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

export const totalKm = (r) => (r.startKm !== null && r.endKm !== null ? r.endKm - r.startKm : null);
