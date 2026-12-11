// Names and number formats of the bus records (KM, fuel, weekly check, expenses)
export const TYPES = { KM: "KM readings", FUEL: "Fuel", CHECK: "Weekly checks", EXPENSE: "Other expenses" };
export const CATEGORIES = {
  ENGINE_OIL: "Engine oil", TYRE: "Tyre replacement", PUNCTURE: "Puncture repair", BATTERY: "Battery", WASHING: "Vehicle washing",
  REPAIR: "General repair", TOLL: "Toll charges", PARKING: "Parking charges", SPARE_PARTS: "Spare parts", EMERGENCY: "Emergency repair", OTHER: "Other",
};
export const FUELS = { DIESEL: "Diesel", PETROL: "Petrol", OTHER: "Other" };
export const PAYMENTS = { CASH: "Cash", UPI: "UPI", CARD: "Card", OTHER: "Other" };
export const ANSWERS = {
  GOOD: "Good", PROBLEM: "Problem", LOW: "Low", CHANGE: "Change required", WORKING: "Working", NOT_WORKING: "Not working",
  BROKEN: "Broken", AVAILABLE: "Available", NOT_AVAILABLE: "Not available",
};
// The first answer is the good one
export const CHECKS = {
  TYRES: ["Tyres", "GOOD", "PROBLEM"], ENGINE_OIL: ["Engine oil", "GOOD", "LOW", "CHANGE"], BRAKES: ["Brakes", "GOOD", "PROBLEM"],
  BATTERY: ["Battery", "GOOD", "PROBLEM"], HEADLIGHTS: ["Headlights", "WORKING", "NOT_WORKING"], INDICATORS: ["Indicators", "WORKING", "NOT_WORKING"],
  HORN: ["Horn", "WORKING", "NOT_WORKING"], WIPERS: ["Wipers", "GOOD", "PROBLEM"], COOLANT: ["Coolant", "GOOD", "LOW"],
  MIRRORS: ["Mirrors", "GOOD", "BROKEN"], FIRST_AID: ["First aid kit", "AVAILABLE", "NOT_AVAILABLE"],
  FIRE_EXTINGUISHER: ["Fire extinguisher", "AVAILABLE", "NOT_AVAILABLE"],
};
export const ROLES = { DRIVER: "Driver", ADMIN: "Admin", SUPER_ADMIN: "Super Admin", BUS_HEAD: "Bus Head" };

export const problemsOf = (checks) => Object.keys(CHECKS).filter((k) => checks?.[k] && checks[k].value !== CHECKS[k][1]);
export const count = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
export const num = (n, digits = 2) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("en-IN", { maximumFractionDigits: digits }));
export const money = (n) => (n === null || n === undefined ? "—" : `₹${Number(n).toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })}`);
export const km = (n) => (n === null || n === undefined ? "—" : `${num(n)} km`);
export const totalKm = (r) => (r.startKm !== null && r.endKm !== null ? r.endKm - r.startKm : null);
export const dayText = (day, year = false) =>
  new Date(`${day}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(year && { year: "numeric" }) });
export const monthText = (month, style = "long") =>
  new Date(`${month}-01T12:00:00`).toLocaleDateString("en-IN", { month: style, ...(style === "long" && { year: "numeric" }) });
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
export const monthEnd = (month) => {
  const [y, m] = month.split("-").map(Number);
  return `${month}-${new Date(y, m, 0).getDate()}`;
};
export const monthBefore = (month) => {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};

/** [main, detail] of a record for the list */
export function summary(r) {
  if (r.type === "KM") return [totalKm(r) === null ? (r.startKm === null ? "No starting KM" : "No ending KM") : km(totalKm(r)), `${num(r.startKm)} → ${num(r.endKm)}`];
  if (r.type === "FUEL") return [money(r.amount), `${FUELS[r.fuelType]}, ${num(r.litres)} L, ${money(r.amount / r.litres)}/L`];
  if (r.type === "EXPENSE") return [money(r.amount), [CATEGORIES[r.category], r.description].filter(Boolean).join(": ")];
  const bad = problemsOf(r.checks);
  return bad.length
    ? [count(bad.length, "problem"), bad.map((k) => `${CHECKS[k][0]}: ${ANSWERS[r.checks[k].value]}`).join(", ")]
    : ["All good", ""];
}
/** [text, tone] */
export function statusOf(r) {
  if (r.status === "REJECTED") return ["Rejected", "bad"];
  if (r.correction?.status === "PENDING") return ["Correction asked", "warn"];
  if (r.status === "PENDING") return ["To approve", "warn"];
  if (r.status === "APPROVED") return ["Approved", "ok"];
  if (r.type === "CHECK" && r.problems) return r.solvedAt ? ["Repaired", "ok"] : ["To repair", "bad"];
  return ["Saved", "plain"];
}
