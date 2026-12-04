import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_PAGE,
  PAPER_SIZES,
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
