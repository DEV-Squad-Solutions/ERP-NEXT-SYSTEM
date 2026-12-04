/**
 * Print-output check: does each template really print on the page it claims?
 *
 * Renders the real template with the real hook in headless Chrome, captures the
 * print iframe, prints it to PDF, and asserts the page size, the page count, the
 * repeated table header and the Arabic text. Run with the app's dev server:
 *
 *   npx vite --port 5199 &
 *   node browser-tests/print-output-check.mjs
 *
 * Needs /usr/bin/google-chrome, pdfinfo and pdftotext.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = "/usr/bin/google-chrome";
const BASE = process.env.PRINT_HARNESS_URL || "http://localhost:5199";

const CASES = [
  {
    template: "store",
    name: "store detail",
    paper: "A4 portrait",
    pageSize: "594.96 x 841.92",
    pages: 1,
  },
  {
    template: "payroll",
    name: "payroll list (45 rows)",
    paper: "A4 landscape",
    pageSize: "841.92 x 594.96",
    minPages: 2,
    repeatedHeader: "الموظف",
  },
];

const dir = mkdtempSync(join(tmpdir(), "print-check-"));

function decodeEntities(text) {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

function chrome(args) {
  return execFileSync(CHROME, ["--headless", "--disable-gpu", "--no-sandbox", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    maxBuffer: 64 * 1024 * 1024,
  });
}

function runCase(testCase) {
  const dumped = chrome([
    "--virtual-time-budget=9000",
    "--dump-dom",
    `${BASE}/browser-tests/print-harness.html?t=${testCase.template}`,
  ]);

  const match = dumped.match(
    /<script type="text\/plain" id="printdoc">([\s\S]*?)<\/script>/,
  );

  if (!match) {
    return { ...testCase, ok: false, reason: "the print iframe was never built" };
  }

  const docPath = join(dir, `${testCase.template}.html`);
  const pdfPath = join(dir, `${testCase.template}.pdf`);

  writeFileSync(docPath, decodeEntities(match[1]));

  chrome(["--no-pdf-header-footer", `--print-to-pdf=${pdfPath}`, `file://${docPath}`]);

  const info = execFileSync("pdfinfo", [pdfPath], { encoding: "utf8" });
  const pages = Number(info.match(/Pages:\s+(\d+)/)?.[1] ?? 0);
  const size = info.match(/Page size:\s+([\d.]+ x [\d.]+)/)?.[1] ?? "";

  const problems = [];

  if (size !== testCase.pageSize) {
    problems.push(`page size ${size} instead of ${testCase.pageSize}`);
  }
  if (testCase.pages && pages !== testCase.pages) {
    problems.push(`${pages} pages instead of ${testCase.pages}`);
  }
  if (testCase.minPages && pages < testCase.minPages) {
    problems.push(`${pages} pages, expected at least ${testCase.minPages}`);
  }

  if (testCase.repeatedHeader) {
    const secondPage = execFileSync(
      "pdftotext",
      ["-f", "2", "-l", "2", "-layout", pdfPath, "-"],
      { encoding: "utf8" },
    );
    if (!secondPage.includes(testCase.repeatedHeader)) {
      problems.push("the table header did not repeat on page 2");
    }
  }

  const text = execFileSync("pdftotext", [pdfPath, "-"], { encoding: "utf8" });
  if (!/[\u0600-\u06FF]/.test(text)) {
    problems.push("no Arabic text in the output");
  }

  return { ...testCase, ok: problems.length === 0, pages, size, problems };
}

let failed = 0;

for (const testCase of CASES) {
  let result;
  try {
    result = runCase(testCase);
  } catch (error) {
    result = { ...testCase, ok: false, problems: [error.message] };
  }

  if (!result.ok) failed += 1;

  const detail = result.ok
    ? `${result.pages} page(s), ${result.size}`
    : (result.problems || [result.reason]).join("; ");

  console.log(`${result.ok ? "ok  " : "FAIL"}  ${testCase.name} — ${detail}`);
}

rmSync(dir, { recursive: true, force: true });

if (failed) {
  console.error(`\n${failed} print output check(s) failed`);
  process.exit(1);
}

console.log(`\n${CASES.length} print output checks passed`);
