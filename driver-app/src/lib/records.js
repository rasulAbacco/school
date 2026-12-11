// KM, fuel, weekly check and expenses: rules and sums. Pure functions, tested with plain Node.
// The server has the same lists in server/src/driver/records.rules.js (compared by its test).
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
export const MAX_KM = 9999999;
const ODD_KM = 1000; // a bigger jump than this is probably a wrong digit

const two = (n) => String(n).padStart(2, "0");
/** Date and time of the phone, not UTC: "2026-12-11" and "09:05" */
export const dayOf = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const timeOf = (d = new Date()) => `${two(d.getHours())}:${two(d.getMinutes())}`;
export const monthOf = (day) => day.slice(0, 7);
export const addDays = (day, n) => {
  const [y, m, d] = day.split("-").map(Number);
  return dayOf(new Date(y, m - 1, d + n));
};
export const addMonths = (month, n) => {
  const [y, m] = month.split("-").map(Number);
  return dayOf(new Date(y, m - 1 + n, 1)).slice(0, 7);
};
/** Monday of the week: there is one vehicle check from Monday to Sunday */
export const weekOf = (day) => {
  const [y, m, d] = day.split("-").map(Number);
  return addDays(day, -((new Date(y, m - 1, d).getDay() + 6) % 7));
};

/** What was typed → digits with at most one point; Indian digits become 0-9 */
export function cleanNumber(text, decimals = 0) {
  const s = String(text)
    .replace(/[०-९౦-౯೦-೯]/g, (c) => {
      const code = c.charCodeAt(0);
      return String(code - (code >= 0x0ce6 ? 0x0ce6 : code >= 0x0c66 ? 0x0c66 : 0x0966));
    })
    .replace(decimals ? /[^\d.]/g : /\D/g, "");
  const [whole, ...rest] = s.split(".");
  return rest.length ? `${whole || "0"}.${rest.join("").slice(0, decimals)}` : whole;
}
const num = (v) => (v === "" || v === null || v === undefined ? null : Number(v));

export const problemsOf = (checks = {}) =>
  Object.keys(CHECKS).filter((k) => checks[k]?.value && checks[k].value !== CHECKS[k][0]);
/** Not refused by the server and not rejected by the school */
export const counts = (r) => !r.error && r.status !== "REJECTED";
export const totalKm = (r) =>
  r && num(r.startKm) !== null && num(r.endKm) !== null ? num(r.endKm) - num(r.startKm) : null;
export const pricePerLitre = (r) =>
  num(r?.litres) > 0 && num(r?.amount) > 0 ? Math.round((r.amount / r.litres) * 100) / 100 : null;

/** Key of the first mistake, as a text key; null = fine. `other` = this day's KM record. */
export function mistakeOf(r, today, other) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date || "")) return "recNoDate";
  if (r.date > today) return "recFuture";
  if (r.type === "KM") {
    const start = num(r.startKm) ?? num(other?.startKm);
    const end = num(r.endKm) ?? num(other?.endKm);
    if (num(r.startKm) === null && num(r.endKm) === null) return "recNoKm";
    if (start !== null && end !== null && end < start) return "recEndLess";
    return null;
  }
  if (r.type === "CHECK") return Object.keys(CHECKS).every((k) => r.checks?.[k]?.value) ? null : "recNoChecks";
  if (r.type === "FUEL") {
    if (!(num(r.litres) > 0)) return "recNoLitres";
    if (!(num(r.amount) > 0)) return "recNoAmount";
    return num(r.odometer) === null ? "recNoKm" : null;
  }
  if (!r.category) return "recNoCategory";
  return num(r.amount) > 0 ? null : "recNoAmount";
}

/**
 * Records of the server together with those still on the phone, newest first.
 * The start and end reading of a day are sent apart but are one record.
 * box: [{ id, record, error, sent }]
 */
export function mergeRecords(server, box) {
  const list = server.map((r) => ({ ...r }));
  for (const item of box) {
    if (item.kind === "CORRECTION") continue;
    const mine = { ...item.record, id: item.id, waiting: true, boxId: item.id, error: item.error || null };
    const same = list.find((r) =>
      mine.type === "KM"
        ? r.type === "KM" && (r.status !== "REJECTED" || r.id === mine.id) && r.date === mine.date && r.vehicleId === mine.vehicleId
        : r.id === mine.id,
    );
    if (!same) list.push(mine);
    else if (mine.type !== "KM") same.waiting = true; // only its photos are still on the phone
    else if (item.error) {
      // refused by the school: show it apart, the other reading stays right
      list.push(mine);
    } else {
      for (const k of ["startKm", "endKm"]) if (num(same[k]) === null && num(mine[k]) !== null) same[k] = mine[k];
      same.waiting = true;
      same.boxIds = [...(same.boxIds || (same.boxId ? [same.boxId] : [])), item.id];
    }
  }
  for (const item of box) {
    const of = item.kind === "CORRECTION" && list.find((r) => r.id === item.recordId);
    if (of) of.correction = { status: "PENDING", waiting: true, error: item.error || null, boxId: item.id };
  }
  return list.sort(
    (a, b) => b.date.localeCompare(a.date) || (b.time || "").localeCompare(a.time || "") || (b.createdAt || "").localeCompare(a.createdAt || ""),
  );
}

const sum = (list, f) => Math.round(list.reduce((n, r) => n + (Number(f(r)) || 0), 0) * 100) / 100;
export function totals(list) {
  const ok = list.filter(counts);
  const of = (type) => ok.filter((r) => r.type === type);
  return {
    km: sum(of("KM"), totalKm),
    fuel: sum(of("FUEL"), (r) => r.amount),
    litres: sum(of("FUEL"), (r) => r.litres),
    expense: sum(of("EXPENSE"), (r) => r.amount),
    pending: list.filter((r) => r.waiting || r.error || r.status === "PENDING" || r.correction?.status === "PENDING").length,
  };
}

/** Newest known odometer number of this vehicle, not after the day */
export function lastKm(list, vehicleId, day) {
  let best = null;
  for (const r of list) {
    if (r.vehicleId !== vehicleId || r.error || r.status === "REJECTED" || r.date > day) continue;
    for (const v of r.type === "KM" ? [r.startKm, r.endKm] : [r.odometer]) if (num(v) !== null && (best === null || num(v) > best)) best = num(v);
  }
  return best;
}

export const looksOdd = (km, last) =>
  num(km) !== null && last !== null && (num(km) < last || num(km) > last + ODD_KM);
