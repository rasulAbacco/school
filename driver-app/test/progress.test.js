import test from "node:test";
import assert from "node:assert/strict";
import { START, advance, direction, distance, furthest } from "../src/lib/progress.js";

const stops = [0, 1, 2, 3, 4, 5].map((i) => ({ lat: 14.6 + i * 0.01, lng: 77.6 })); // 1.1 km apart
const at = (lat, accuracy = 8) => ({ lat, lng: 77.6, accuracy });
const drive = (lats) => lats.reduce((p, lat) => advance(p, at(lat), stops), START);

test("arrives at a stop, stays there during GPS jitter, then leaves", () => {
  assert.equal(advance(START, at(14.59), stops), START, "not there yet");
  const arrived = drive([14.59, 14.5995]);
  assert.deepEqual(arrived, { next: 1, at: 0 });
  assert.equal(advance(arrived, at(14.6015), stops), arrived, "167 m away is still the stop");
  assert.deepEqual(advance(arrived, at(14.605), stops), { next: 1, at: -1 });
});
test("a skipped stop does not block the next ones", () => {
  assert.deepEqual(drive([14.6, 14.605, 14.63]), { next: 4, at: 3 });
  assert.deepEqual(drive([14.65]), START, "but not more than 3 at once");
});
test("the last stop ends the list", () => {
  assert.deepEqual(drive([14.6, 14.605, 14.61, 14.615, 14.62, 14.625, 14.63, 14.635, 14.64, 14.645, 14.65, 14.66]), { next: 6, at: -1 });
});
test("very inaccurate positions are ignored", () => {
  assert.equal(advance(START, at(14.6, 400), stops), START);
});
test("server and phone: whoever is further wins", () => {
  assert.deepEqual(furthest({ next: 1, at: -1 }, { next: 3, at: 2 }), { next: 3, at: 2 });
  const mine = { next: 3, at: -1 };
  assert.equal(furthest(mine, { next: 2, at: 1 }), mine);
  assert.equal(furthest(mine, null), mine);
});
test("distance and direction", () => {
  assert.ok(Math.abs(distance(stops[0], stops[1]) - 1112) < 2);
  assert.equal(Math.round(direction(stops[0], stops[1])), 0);
  assert.equal(Math.round(direction(at(14.6), { lat: 14.6, lng: 77.61 })), 90);
});
