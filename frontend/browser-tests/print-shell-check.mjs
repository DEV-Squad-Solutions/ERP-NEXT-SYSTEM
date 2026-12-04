/**
 * Print shell check: a printed document must carry the document and nothing
 * else. Fails if the app header, navigation, tabs, a user/date strip or a
 * data-no-print toolbar survives into the printed page.
 *
 *   npx vite --port 5199 &
 *   node browser-tests/print-shell-check.mjs
 */
import { execFileSync } from "node:child_process";

const CHROME = "/usr/bin/google-chrome";
const BASE = process.env.PRINT_HARNESS_URL || "http://localhost:5199";

const dom = execFileSync(
  CHROME,
  [
    "--headless",
    "--disable-gpu",
    "--no-sandbox",
    "--virtual-time-budget=6000",
    "--dump-dom",
    `${BASE}/browser-tests/shell-leak-harness.html`,
  ],
  { encoding: "utf8" }
);

const match = dom.match(/<div id="result">([^<]*)<\/div>/);
const verdict = match ? match[1].trim() : "NO-RESULT";

if (verdict === "CLEAN") {
  console.log("PASS  printed document contains no app shell");
  process.exit(0);
}

console.error(`FAIL  ${verdict}`);
process.exit(1);
