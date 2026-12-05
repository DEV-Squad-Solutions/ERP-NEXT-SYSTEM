import test from "node:test";
import assert from "node:assert/strict";

import {
  applyServerFieldErrors,
  serverErrorMessage,
  toFieldName,
} from "./serverFormErrors.js";

const collect = () => {
  const calls = [];
  const setError = (field, options) => calls.push([field, options.message, options.type]);
  return { calls, setError };
};

test("toFieldName: PascalCase keys become the camelCase form field", () => {
  assert.equal(toFieldName("Name"), "name");
  assert.equal(toFieldName("StartDate"), "startDate");
  assert.equal(toFieldName("RowVersion"), "rowVersion");
  assert.equal(toFieldName(""), "");
});

test("marks only the fields the form renders inline", () => {
  const { calls, setError } = collect();
  const marked = applyServerFieldErrors(
    { data: { errors: { Name: ["taken"], StartDate: ["overlaps"], Something: ["x"] } } },
    setError,
    { fields: ["name", "startDate"] },
  );

  assert.equal(marked, true);
  assert.deepEqual(calls, [
    ["name", "taken", "server"],
    ["startDate", "overlaps", "server"],
  ]);
});

test("takes the first message when the server sends a list", () => {
  const { calls, setError } = collect();
  applyServerFieldErrors({ data: { errors: { Name: ["first", "second"] } } }, setError, {
    fields: ["name"],
  });

  assert.deepEqual(calls, [["name", "first", "server"]]);
});

test("returns false when no message belongs to a rendered field", () => {
  const { calls, setError } = collect();
  const marked = applyServerFieldErrors(
    { data: { errors: { RowVersion: ["stale"] } } },
    setError,
    { fields: ["name", "startDate", "endDate"] },
  );

  assert.equal(marked, false);
  assert.deepEqual(calls, [], "nothing to show inline, so the caller keeps its toast");
});

test("returns false for errors with no field payload at all", () => {
  const { calls, setError } = collect();

  assert.equal(applyServerFieldErrors({ data: { detail: "boom" } }, setError, { fields: ["name"] }), false);
  assert.equal(applyServerFieldErrors(undefined, setError, { fields: ["name"] }), false);
  assert.equal(applyServerFieldErrors({ data: { errors: { Name: ["x"] } } }, setError, { fields: [] }), false);
  assert.deepEqual(calls, []);
});

test("serverErrorMessage prefers RowVersion, then detail, then title, then the fallback", () => {
  assert.equal(
    serverErrorMessage({ data: { errors: { RowVersion: ["reload"] }, detail: "d", title: "t" } }, "fb"),
    "reload",
  );
  assert.equal(serverErrorMessage({ data: { detail: "d", title: "t" } }, "fb"), "d");
  assert.equal(serverErrorMessage({ data: { title: "t" } }, "fb"), "t");
  assert.equal(serverErrorMessage({}, "fb"), "fb");
  assert.equal(serverErrorMessage(undefined, "fb"), "fb");
});

// --- inlineErrorScope -------------------------------------------------------

test("isShownInline: true when the open form renders every complained-about field", async () => {
  const { isShownInline, registerInlineFields } = await import("./inlineErrorScope.js");
  const off = registerInlineFields("test-form", ["name", "startDate"]);

  assert.equal(isShownInline({ data: { errors: { Name: ["taken"] } } }), true);
  assert.equal(isShownInline({ data: { errors: { Name: ["taken"], StartDate: ["x"] } } }), true);

  off();

  assert.equal(isShownInline({ data: { errors: { Name: ["taken"] } } }), false, "closed form");
});

test("isShownInline: false when the error has no field to attach to", async () => {
  const { isShownInline, registerInlineFields } = await import("./inlineErrorScope.js");
  const off = registerInlineFields("test-form-2", ["name"]);

  assert.equal(isShownInline({ data: { errors: { RowVersion: ["stale"] } } }), false);
  assert.equal(isShownInline({ data: { detail: "boom" } }), false);
  assert.equal(isShownInline(undefined), false);

  off();
});
