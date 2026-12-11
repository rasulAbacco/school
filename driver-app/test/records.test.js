import test from "node:test";
import assert from "node:assert/strict";
import { CHECKS, addDays, addMonths, cleanNumber, counts, dayOf, lastKm, looksOdd, mergeRecords, mistakeOf, pricePerLitre, problemsOf, timeOf, totalKm, totals, weekOf } from "../src/lib/records.js";

const D = "2026-12-11";
const rec = (id, record, more) => ({ id, kind: "RECORD", record: { date: D, vehicleId: "b", ...record }, photos: [], ...more });

test("dates are those of the phone, weeks start on Monday", () => {
  assert.equal(dayOf(new Date(2026, 0, 5, 0, 10)), "2026-01-05");
  assert.equal(timeOf(new Date(2026, 0, 5, 9, 5)), "09:05");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.equal(weekOf("2026-12-07"), "2026-12-07");
  assert.equal(weekOf("2026-12-13"), "2026-12-07");
  assert.equal(weekOf("2026-12-14"), "2026-12-14");
});
test("numbers: commas, letters and Indian digits", () => {
  assert.equal(cleanNumber("45,210 km"), "45210");
  assert.equal(cleanNumber("12.345.6", 2), "12.34");
  assert.equal(cleanNumber(".5", 2), "0.5");
  assert.equal(cleanNumber("१२"), "12");
  assert.equal(cleanNumber("౧౨") + cleanNumber("೧೨"), "1212");
});
test("mistakes are found before saving", () => {
  const no = (r, other) => mistakeOf({ date: D, ...r }, D, other);
  assert.equal(no({ type: "KM", startKm: "10", date: "2026-12-12" }), "recFuture");
  assert.equal(no({ type: "KM", startKm: "" }), "recNoKm");
  assert.equal(no({ type: "KM", endKm: "9" }, { startKm: 10 }), "recEndLess");
  assert.equal(no({ type: "KM", endKm: "10" }, { startKm: 10 }), null);
  assert.equal(no({ type: "KM", endKm: "9" }), null, "the start can be entered later");
  assert.equal(no({ type: "FUEL", litres: "0", amount: "5", odometer: "1" }), "recNoLitres");
  assert.equal(no({ type: "FUEL", litres: "2", amount: "", odometer: "1" }), "recNoAmount");
  assert.equal(no({ type: "FUEL", litres: "2", amount: "5", odometer: "" }), "recNoKm");
  assert.equal(no({ type: "EXPENSE", amount: "5" }), "recNoCategory");
  assert.equal(no({ type: "EXPENSE", amount: "5", category: "TOLL" }), null);
  const checks = Object.fromEntries(Object.entries(CHECKS).map(([k, [good]]) => [k, { value: good }]));
  assert.equal(no({ type: "CHECK", checks }), null);
  assert.equal(no({ type: "CHECK", checks: { TYRES: { value: "GOOD" } } }), "recNoChecks");
  assert.deepEqual(problemsOf({ ...checks, ENGINE_OIL: { value: "LOW" } }), ["ENGINE_OIL"]);
});
test("sums", () => {
  assert.equal(totalKm({ startKm: 10, endKm: 10 }), 0);
  assert.equal(totalKm({ startKm: 10 }), null);
  assert.equal(pricePerLitre({ litres: "30", amount: "2800" }), 93.33);
  assert.equal(pricePerLitre({ litres: "", amount: "2800" }), null);
});
test("start and end sent apart are one record; a refused one does not change the sums", () => {
  const list = mergeRecords([], [rec("1", { type: "KM", startKm: "100" }), rec("2", { type: "KM", endKm: "150" }), rec("3", { type: "KM", endKm: "9999" }, { error: "KM_DONE" })]);
  assert.equal(list.length, 2);
  const day = list.find((r) => !r.error);
  assert.deepEqual([day.startKm, day.endKm, day.boxIds], ["100", "150", ["1", "2"]]);
  assert.equal(totals(list).km, 50);
  const synced = mergeRecords([{ id: "s", type: "KM", date: D, vehicleId: "b", startKm: 100, endKm: null }], [rec("2", { type: "KM", endKm: "150" })]);
  assert.deepEqual([synced.length, synced[0].id, synced[0].waiting, totalKm(synced[0])], [1, "s", true, 50]);
});
test("a record that still waits for its photos is counted once; rejected money is not counted", () => {
  const server = [
    { id: "f", type: "FUEL", date: D, amount: 500, litres: 5 },
    { id: "x", type: "EXPENSE", date: D, amount: 70, status: "REJECTED" },
    { id: "y", type: "EXPENSE", date: D, amount: 30, status: "PENDING" },
  ];
  const list = mergeRecords(server, [rec("f", { type: "FUEL", amount: "500", litres: "5" }, { serverId: "f" }), { id: "c", kind: "CORRECTION", recordId: "y", photos: [] }]);
  assert.deepEqual(totals(list), { km: 0, fuel: 500, litres: 5, expense: 30, pending: 2 });
  assert.equal(list.find((r) => r.id === "y").correction.status, "PENDING");
});
test("a wrong digit in the KM is noticed", () => {
  const list = [{ type: "KM", vehicleId: "b", date: "2026-12-10", startKm: 45000, endKm: 45100 }, { type: "FUEL", vehicleId: "c", date: D, odometer: 90000 }];
  assert.equal(lastKm(list, "b", D), 45100);
  assert.equal(lastKm(list, "b", "2026-12-09"), null);
  assert.deepEqual([looksOdd("45180", 45100), looksOdd("451800", 45100), looksOdd("45000", 45100), looksOdd("5", null)], [false, true, true, false]);
});

test("a KM record the school rejected does not stop a new one, and is not counted", () => {
  const rejected = { id: "a", type: "KM", vehicleId: "v", date: "2026-12-11", startKm: 1, endKm: 999999, status: "REJECTED", photos: [] };
  const item = (id) => ({ id, kind: "RECORD", photos: [], record: { type: "KM", vehicleId: "v", date: "2026-12-11", startKm: 100, endKm: 150 } });
  assert.equal(counts(rejected), false);
  assert.equal(mergeRecords([rejected], [item("b")]).length, 2);
  assert.equal(mergeRecords([rejected], [item("a")]).length, 1, "its own photo still waits");
  assert.equal(lastKm(mergeRecords([rejected], [item("b")]), "v", "2026-12-12"), 150);
});
