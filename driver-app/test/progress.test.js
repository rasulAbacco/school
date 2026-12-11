import test from "node:test";
import assert from "node:assert/strict";
import { START, advance, direction, distance, furthest, stopView } from "../src/lib/progress.js";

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

// School in the south, stop 1 the furthest away, as on most morning routes.
// The bus drives out empty past stops 3 and 2, and comes back full.
const school = { lat: 14.57, lng: 77.6, isSchool: true };
const [s1, s2, s3] = [14.6, 14.59, 14.58].map((lat) => ({ lat, lng: 77.6 }));
const round = [school, s1, s2, s3, { ...school }];
const follow = (from, list) => (lats) => lats.reduce((p, lat) => advance(p, at(lat), list), from);

test("morning: stops passed on the empty way out are not pickups", () => {
  const go = follow(START, round);
  assert.deepEqual(go([14.57]), { next: 1, at: 0 }, "standing at school");
  const out = go([14.57, 14.575, 14.58, 14.585, 14.59, 14.595]);
  assert.equal(out.next, 1, "stop 1 is still the next one");
  assert.equal(out.at, -1);
  const one = follow(out, round)([14.6]);
  assert.deepEqual(one, { next: 2, at: 1 });
  assert.deepEqual(follow(one, round)([14.595, 14.59]), { next: 3, at: 2 });
  assert.deepEqual(follow(one, round)([14.595, 14.59, 14.585, 14.58, 14.575, 14.57]), { next: 5, at: 4 });
});
test("morning: stop 1 left out, the bus turns round at stop 2", () => {
  const p = follow(START, round)([14.57, 14.575, 14.58, 14.585, 14.59, 14.585, 14.58]);
  assert.deepEqual(p, { next: 4, at: 3 });
});
test("coming back to school without any stop does not finish the trip", () => {
  assert.equal(follow(START, round)([14.57, 14.575, 14.57]).next, 1);
});
test("evening: all drops in order, then back to school", () => {
  const drops = [school, s3, s2, s1, { ...school }];
  const p = follow(START, drops)([14.57, 14.575, 14.58, 14.585, 14.59, 14.595, 14.6, 14.595]);
  assert.deepEqual(p, { next: 4, at: -1 });
  assert.deepEqual(follow(p, drops)([14.59, 14.58, 14.57]), { next: 5, at: 4 });
});
test("the screen: stop numbers without the school", () => {
  assert.deepEqual(stopView(round, { next: 1, at: 0 }), { stop: s1, atStop: false, toSchool: false, number: 1, total: 3 });
  assert.deepEqual(stopView(round, { next: 3, at: 2 }), { stop: s2, atStop: true, toSchool: false, number: 2, total: 3 });
  assert.equal(stopView(round, { next: 4, at: -1 }).toSchool, true);
  assert.equal(stopView(round, { next: 5, at: -1 }).stop, null);
  assert.deepEqual(stopView([s1, s2], { next: 1, at: 0 }).number, 1, "school location not set");
});
