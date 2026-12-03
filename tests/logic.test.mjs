import assert from "node:assert/strict";
import { messagesToPrune, cardsToTrim, staleCombats, chunks } from "../scripts/logic.mjs";

const msgs = n => Array.from({ length: n }, (_, i) => ({ id: `m${i}`, timestamp: 1000 + i }));

// Within keep + slack: nothing.
assert.deepEqual(messagesToPrune(msgs(120), 100), []);
// Over: trims back to keep, oldest first.
const p = messagesToPrune(msgs(121), 100);
assert.equal(p.length, 21); assert.equal(p[0], "m0"); assert.equal(p.at(-1), "m20");
// Order comes from timestamps, not array order.
const shuffled = msgs(130).reverse();
assert.deepEqual(messagesToPrune(shuffled, 100).slice(0, 2), ["m0", "m1"]);
// Tonight's world: 2,133 down to 100.
assert.equal(messagesToPrune(msgs(2133), 100).length, 2033);
// Off / bad keep.
assert.deepEqual(messagesToPrune(msgs(500), 0), []);

assert.deepEqual(cardsToTrim(["a", "b", "c"], 5), []);
assert.deepEqual(cardsToTrim(["a", "b", "c", "d"], 2), ["a", "b"]);
assert.deepEqual(cardsToTrim(["a", "b"], 0), []);

const scenes = new Set(["s1"]);
assert.deepEqual(staleCombats([
  { id: "live", scene: "s1", started: true, combatants: 5, active: true },
  { id: "gone", scene: "s9", started: true, combatants: 3, active: false },
  { id: "empty", scene: "s1", started: false, combatants: 0, active: false },
  { id: "prepped", scene: "s1", started: false, combatants: 4, active: false },
  { id: "global", scene: null, started: true, combatants: 2, active: false },
  { id: "liveGone", scene: "s9", started: true, combatants: 2, active: true }
], scenes), ["gone", "empty"]);

assert.deepEqual(chunks([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
console.log("table-tidy logic: all tests pass");
