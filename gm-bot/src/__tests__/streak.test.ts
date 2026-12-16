import assert from "node:assert/strict";
import { test } from "node:test";
import { applyGm, isGm, previousDay } from "../streak";

test("isGm matches gm greetings only", () => {
  for (const text of ["gm", "Gm!", "GM everyone", "gmmm", "  gm", "good morning"]) {
    assert.equal(isGm(text), true, text);
  }
  for (const text of ["gmail is down", "hey gm", "213", "", "gn"]) {
    assert.equal(isGm(text), false, text);
  }
});

test("previousDay crosses month and year boundaries", () => {
  assert.equal(previousDay("2026-12-01"), "2026-11-30");
  assert.equal(previousDay("2027-01-01"), "2026-12-31");
  assert.equal(previousDay("2028-03-01"), "2028-02-29");
});

test("applyGm starts, extends, resets and dedupes streaks", () => {
  const first = applyGm(null, "2026-12-14");
  assert.deepEqual(first, { streak: 1, best: 1, last: "2026-12-14", total: 1 });

  const second = applyGm(first, "2026-12-15");
  assert.deepEqual(second, { streak: 2, best: 2, last: "2026-12-15", total: 2 });

  assert.equal(applyGm(second, "2026-12-15"), null);

  const afterGap = applyGm(second, "2026-12-17");
  assert.deepEqual(afterGap, { streak: 1, best: 2, last: "2026-12-17", total: 3 });
});
