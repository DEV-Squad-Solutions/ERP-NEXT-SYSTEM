import test from "node:test";
import assert from "node:assert/strict";
import { failureToShow, toastDetail } from "./lastFailure.js";

const fail = { overallStatus: "Failed", createdAtUtc: "2026-12-02T08:00:00Z", failureHint: "السبب: x", errorDetails: "boom" };

test("shows the newest failure when nothing succeeded after it", () => {
  assert.equal(failureToShow([fail], null), fail);
  assert.equal(failureToShow([fail], "2026-12-01T00:00:00Z"), fail);
});
test("hidden after a later success or with no failure", () => {
  assert.equal(failureToShow([fail], "2026-12-02T09:00:00Z"), null);
  assert.equal(failureToShow([{ overallStatus: "Succeeded" }], null), null);
  assert.equal(failureToShow(undefined, null), null);
});
test("toast detail prefers the Arabic hint, falls back to the raw reason", () => {
  assert.equal(toastDetail(fail), "السبب: x");
  assert.equal(toastDetail({ errorDetails: "boom" }), "boom");
  assert.equal(toastDetail({}), null);
});
