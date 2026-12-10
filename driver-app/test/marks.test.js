import test from "node:test";
import assert from "node:assert/strict";
import { UNDO_MS, addMark, dropMark, dueMarks, withoutSent } from "../src/lib/marks.js";

const m = (studentId, status, at, tripId = "t1") => ({ tripId, studentId, status, at });

test("a second tap replaces the first; nothing is sent during the undo time", () => {
  let q = addMark([], m("a", "BOARDED", 1000));
  q = addMark(q, m("a", "ABSENT", 2000));
  assert.deepEqual(q, [m("a", "ABSENT", 2000)]);
  assert.deepEqual(dueMarks(q, 2000 + UNDO_MS - 1), []);
  assert.deepEqual(dueMarks(q, 2000 + UNDO_MS), q);
  assert.deepEqual(dropMark(q, { tripId: "t1", studentId: "a" }), []);
});
test("ending the trip sends at once; trips are never mixed", () => {
  const q = [m("a", "BOARDED", 1000), m("b", "BOARDED", 1000, "t2"), m("c", "ABSENT", 1500)];
  assert.deepEqual(dueMarks(q, 1600, { hurry: true }).map((x) => x.studentId), ["a", "c"]);
  assert.deepEqual(dueMarks([], 1, { hurry: true }), []);
});
test("a mark changed while the old one is being sent is kept", () => {
  const sent = [m("a", "BOARDED", 1000), m("b", "BOARDED", 1000)];
  const q = [m("a", "ABSENT", 9000), m("b", "BOARDED", 1000)];
  assert.deepEqual(withoutSent(q, sent), [m("a", "ABSENT", 9000)]);
});
test("a phone clock that was set back does not block sending", () => {
  assert.equal(dueMarks([m("a", "BOARDED", 99999)], 1000).length, 1);
});
