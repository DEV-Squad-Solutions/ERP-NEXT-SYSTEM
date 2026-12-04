import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_PAGE,
  MARGIN_PRESETS,
  PAPER_SIZES,
  previewSheet,
  buildPageRule,
  isRollPaper,
  pageSizeValue,
  resolvePaper,
} from "./printService.js";

test("a4 portrait and landscape swap width and height", () => {
  assert.equal(pageSizeValue({ paper: "a4", orientation: "portrait" }), "210mm 297mm");
  assert.equal(pageSizeValue({ paper: "a4", orientation: "landscape" }), "297mm 210mm");
});

test("a5 and a3 use their own dimensions", () => {
  assert.equal(pageSizeValue({ paper: "a5", orientation: "portrait" }), "148mm 210mm");
  assert.equal(pageSizeValue({ paper: "a3", orientation: "landscape" }), "420mm 297mm");
});

test("thermal rolls are width only", () => {
  assert.equal(pageSizeValue({ paper: "thermal58" }), "58mm");
  assert.equal(pageSizeValue({ paper: "thermal80", orientation: "landscape" }), "80mm");
  assert.equal(isRollPaper("thermal80"), true);
  assert.equal(isRollPaper("a4"), false);
});

test("unknown paper falls back to a4 instead of printing nothing", () => {
  assert.deepEqual(resolvePaper("nope"), PAPER_SIZES.a4);
  assert.equal(pageSizeValue({ paper: "nope", orientation: "portrait" }), "210mm 297mm");
});

test("unknown orientation falls back to portrait", () => {
  assert.equal(buildPageRule({ paper: "a4", orientation: "sideways" }), "@page { size: 210mm 297mm; margin: 12mm; }");
});

test("margin defaults to 12mm and can be overridden, blank is ignored", () => {
  assert.equal(buildPageRule(), `@page { size: 210mm 297mm; margin: ${DEFAULT_PAGE.margin}; }`);
  assert.equal(buildPageRule({ margin: "5mm" }), "@page { size: 210mm 297mm; margin: 5mm; }");
  assert.equal(buildPageRule({ margin: "   " }), "@page { size: 210mm 297mm; margin: 12mm; }");
  assert.equal(buildPageRule({ margin: null }), "@page { size: 210mm 297mm; margin: 12mm; }");
});

test("thermal rule keeps a real margin value and a single dimension", () => {
  assert.equal(buildPageRule({ paper: "thermal58", margin: "2mm" }), "@page { size: 58mm; margin: 2mm; }");
});

test("preview sheet matches the printed page box", () => {
  assert.deepEqual(previewSheet({ paper: "a4", orientation: "portrait" }), {
    width: "210mm",
    height: "297mm",
    roll: false,
  });
  assert.deepEqual(previewSheet({ paper: "a4", orientation: "landscape" }), {
    width: "297mm",
    height: "210mm",
    roll: false,
  });
});

test("preview sheet gives roll paper a tall strip", () => {
  const sheet = previewSheet({ paper: "thermal80" });
  assert.equal(sheet.roll, true);
  assert.equal(sheet.width, "80mm");
  assert.ok(sheet.height);
});

test("preview sheet falls back to the default paper", () => {
  const sheet = previewSheet({ paper: "nope" });
  assert.equal(sheet.width, "210mm");
  assert.equal(sheet.height, "297mm");
});

test("the default margin is one of the preview presets", () => {
  assert.ok(MARGIN_PRESETS.includes(DEFAULT_PAGE.margin));
});
