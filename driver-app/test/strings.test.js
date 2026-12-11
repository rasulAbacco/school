import test from "node:test";
import assert from "node:assert/strict";
import { LANGS, fromServer, setLang, t } from "../src/lib/strings.js";
import { announcement, roundDone } from "../src/lib/progress.js";

const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();

for (const lang of ["kn", "hi", "te"])
  test(`${lang}: every text is there, with the same values in it`, () => {
    assert.deepEqual(Object.keys(LANGS[lang]).sort(), Object.keys(LANGS.en).sort());
    for (const [key, text] of Object.entries(LANGS.en)) {
      assert.ok(LANGS[lang][key].trim(), key);
      assert.equal(holes(LANGS[lang][key]), holes(text), key);
    }
  });

test("language: changes at once, unknown ones become English", () => {
  setLang("te");
  assert.equal(t("say_next", { stop: "Clock Tower" }), "తర్వాతి స్టాప్, Clock Tower.");
  assert.match(fromServer("Wrong mobile number or password"), /పాస్‌వర్డ్/);
  assert.equal(fromServer("Something new"), "Something new");
  setLang("fr");
  assert.equal(t("say_next", { stop: "Clock Tower" }), "Next stop, Clock Tower.");
});

test("voice: the whole round", () => {
  const stops = [{ name: "School", isSchool: true }, { name: "A" }, { name: "B" }, { name: "School", isSchool: true }];
  const say = (next, at = -1, session = "PICKUP") => announcement(stops, { next, at }, session);
  assert.equal(say(0), null);
  assert.deepEqual(say(1), { key: "say_next", stop: "A" });
  assert.deepEqual(say(1, 0), { key: "say_next", stop: "A" });
  assert.deepEqual(say(2, 1), { key: "say_at", stop: "A" });
  assert.deepEqual(say(3), { key: "say_school_PICKUP" });
  assert.deepEqual(say(3, -1, "DROP"), { key: "say_school_DROP" });
  assert.deepEqual(say(4, 3), { key: "say_finished" });
  assert.equal(say(4), null, "has left again: only the reminder");
  assert.equal(roundDone(stops, { next: 3 }), false);
  assert.equal(roundDone(stops, { next: 4 }), true);
  assert.equal(roundDone([], { next: 0 }), false);
  assert.deepEqual(announcement(stops.slice(1, 3), { next: 2, at: -1 }, "DROP"), { key: "say_done" });
});
