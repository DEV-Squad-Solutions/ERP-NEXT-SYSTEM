import test from "node:test";
import assert from "node:assert/strict";
import { isNativeApp, printPage, saveBlob } from "./native.js";

test("browser: printPage uses window.print", () => {
  let printed = 0;
  globalThis.window = { print: () => printed++ };
  printPage("x");
  assert.equal(printed, 1);
  assert.equal(isNativeApp(), false);
});

test("app: printPage and saveBlob go to the native bridge", async () => {
  const calls = [];
  globalThis.window = { ErpNative: { print: (t) => calls.push(["print", t]), saveFile: (n, m, b) => { calls.push(["save", n, m, b]); return true; } }, print: () => calls.push(["web"]) };
  assert.equal(isNativeApp(), true);
  printPage("Invoice");
  const ok = await saveBlob("k.txt", new Blob(["hi"], { type: "text/plain" }));
  assert.equal(ok, true);
  assert.deepEqual(calls[0], ["print", "Invoice"]);
  assert.deepEqual(calls[1], ["save", "k.txt", "text/plain", Buffer.from("hi").toString("base64")]);
});
