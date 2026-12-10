import test from "node:test";
import assert from "node:assert/strict";
import { syncLog, tripFor } from "../src/lib/sync.js";

const NOW = 1_000_000_000;
const trips = [{ id: "a", from: NOW - 900_000 }, { id: "b", from: NOW - 300_000 }];
const entry = (id, ago, status) => ({ id, time: NOW - ago * 1000, status, latitude: 1, longitude: 2, accuracy: 5 });

function fake(entries, reply = () => ({ tripStatus: "ACTIVE" })) {
  let rows = [...entries];
  const posts = [];
  return {
    posts,
    rows: () => rows,
    run: (online = true) =>
      syncLog({
        online, trips, now: () => NOW,
        log: {
          read: async ({ limit }) => rows.slice(0, limit),
          clear: async (upTo) => { rows = rows.filter((e) => e.id > upTo); },
        },
        post: async (tripId, points) => { posts.push([tripId, points.length]); return reply(tripId); },
      }),
  };
}

test("locations are matched to their trip", () => {
  assert.equal(tripFor(trips, NOW - 600_000).id, "a");
  assert.equal(tripFor(trips, NOW - 10_000).id, "b");
  assert.equal(tripFor(trips, NOW - 2_000_000), null);
});

test("uploads only failed ones, per trip, then clears the log", async () => {
  const f = fake([entry(1, 800, "sent"), entry(2, 700, "failed"), entry(3, 200, "failed"), entry(4, 100, "sent")]);
  const r = await f.run();
  assert.deepEqual(f.posts, [["a", 1], ["b", 1]]);
  assert.equal(f.rows().length, 0);
  assert.equal(r.pending, 0);
  assert.equal(r.lastSentAt, NOW - 100_000);
});

test("offline: nothing is lost and the count is right", async () => {
  const f = fake([entry(1, 200, "sent"), entry(2, 100, "failed"), entry(3, 90, "failed")]);
  const r = await f.run(false);
  assert.equal(r.pending, 2);
  assert.equal(f.rows().length, 3);
});

test("server error: nothing is cleared, retried later", async () => {
  let broken = true;
  const f = fake([entry(1, 100, "failed")], () => { if (broken) throw { status: 503 }; return {}; });
  assert.equal((await f.run()).pending, 1);
  broken = false;
  assert.equal((await f.run()).pending, 0);
  assert.equal(f.rows().length, 0);
});

test("a location being sent right now is left alone; an abandoned one is uploaded", async () => {
  const f = fake([entry(1, 120, "pending"), entry(2, 2, "pending"), entry(3, 1, "failed")]);
  await f.run();
  assert.deepEqual(f.posts, [["b", 1]]);
  assert.deepEqual(f.rows().map((e) => e.id), [2, 3]);
});

test("trip closed by the school is reported", async () => {
  const gone = fake([entry(1, 100, "failed")], () => { throw { status: 410 }; });
  assert.deepEqual((await gone.run()).closed, ["b"]);
  assert.equal(gone.rows().length, 0);
  const ended = fake([entry(1, 100, "failed")], () => ({ tripStatus: "INTERRUPTED" }));
  assert.deepEqual((await ended.run()).closed, ["b"]);
});

test("long offline period is uploaded in pages of 500", async () => {
  const f = fake(Array.from({ length: 1201 }, (_, i) => entry(i + 1, 280 - i * 0.2, "failed")));
  await f.run();
  assert.deepEqual(f.posts.map((p) => p[1]), [500, 500, 201]);
  assert.equal(f.rows().length, 0);
});
