// Regenerates docs/screenshots from the REAL frontend using demo data (see demo-api.mjs).
// Usage:  npm install && npm run shots            (starts the demo API and the frontend itself)
//         node capture.mjs --api http://localhost:8080/api/v1   (use a real, seeded DEV backend instead of the demo API)
//         node capture.mjs --check                              (only says whether the screenshots are older than the frontend source)
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { startDemoApi } from "./demo-api.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../..");
const FRONT = path.join(REPO, "frontend");
const OUT = path.join(REPO, "docs", "screenshots");
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const has = (n) => process.argv.includes(n);

function sourceHash() {
  const h = createHash("sha256");
  const walk = (d) => { for (const f of fs.readdirSync(d).sort()) { const p = path.join(d, f); const s = fs.statSync(p); if (s.isDirectory()) walk(p); else if (/\.(jsx?|css|json)$/.test(f)) { h.update(path.relative(FRONT, p)); h.update(fs.readFileSync(p)); } } };
  walk(path.join(FRONT, "src")); return h.digest("hex").slice(0, 16);
}
const hashFile = path.join(OUT, ".source-hash");
if (has("--check")) {
  const cur = sourceHash(), old = fs.existsSync(hashFile) ? fs.readFileSync(hashFile, "utf8").trim() : "";
  console.log(cur === old ? "Screenshots are up to date." : "Screenshots are OUT OF DATE. Run: npm run shots (in tools/screenshots)");
  process.exit(cur === old ? 0 : 1);
}

const PAGES = [
  ["login", "/", false, "تسجيل الدخول"],
  ["dashboard", "/dashboard/home", true, "لوحة التحكم"],
  ["sales-invoices", "/dashboard/sales", true, "فواتير المبيعات"],
  ["partners", "/dashboard/partners", true, "العملاء والموردين"],
  ["treasury", "/dashboard/treasury", true, "الخزنة"],
  ["stores", "/dashboard/stores", true, "المخازن"],
  ["expenses", "/dashboard/expenses", true, "المصروفات"],
  ["payroll", "/dashboard/payroll", true, "الرواتب"],
  ["accounts", "/dashboard/accounts", true, "شجرة الحسابات"],
  ["journal-entries", "/dashboard/journal-entries", true, "قيود اليومية"],
  ["financial-statements", "/dashboard/financial-statements", true, "القوائم المالية"],
  ["reports", "/dashboard/reports", true, "التقارير"],
  ["backups", "/dashboard/backups", true, "النسخ الاحتياطي"],
  ["permissions", "/dashboard/permissions", true, "الصلاحيات"],
];
const LANGS = ["ar", "en"], THEMES = ["light", "dark"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitUp(url) { for (let i = 0; i < 60; i++) { try { const r = await fetch(url); if (r.ok) return; } catch {} await sleep(500); } throw new Error("frontend did not start: " + url); }

const chrome = process.env.CHROME_PATH || ["/usr/bin/google-chrome", "/usr/bin/chromium", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].find((p) => fs.existsSync(p));
if (!chrome) { console.error("Chrome not found. Set CHROME_PATH."); process.exit(2); }

let theme = "light:default"; let demo = null;
let api = arg("--api", "");
if (!api) { demo = await startDemoApi(5198, () => theme); api = "http://localhost:5198/api/v1"; }
const port = 5199;
const vite = spawn("npx", ["vite", "--port", String(port), "--strictPort"], { cwd: FRONT, env: { ...process.env, VITE_API_URL: api }, stdio: "ignore", shell: process.platform === "win32" });
try {
  await waitUp(`http://localhost:${port}/`);
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: chrome, args: ["--no-sandbox"] });
  const auth = { userId: "1", fullName: "Demo Admin", email: "demo@example.com", roles: ["Admin"], permissions: [], accessToken: "demo", refreshToken: "demo", companies: [{ id: "1", name: "Demo Co" }], selectedCompany: { id: "1", name: "Demo Co" }, requiresCompanySelection: false };
  const done = [];
  for (const lang of LANGS) for (const th of THEMES) {
    theme = th + ":default";
    for (const [name, route, needAuth] of PAGES) {
      const ctx = await browser.createBrowserContext(); const pg = await ctx.newPage(); await pg.setViewport({ width: 1366, height: 768 });
      await pg.evaluateOnNewDocument((a, l, t, withAuth) => { if (withAuth) localStorage.setItem("auth", JSON.stringify(a)); localStorage.setItem("lang", l); localStorage.setItem("theme", t); localStorage.setItem("colorTheme", "default"); }, auth, lang, th, needAuth);
      try { await pg.goto(`http://localhost:${port}${route}`, { waitUntil: "networkidle2", timeout: 30000 }); } catch (e) { console.log("WARN", name, e.message.slice(0, 80)); }
      await sleep(1200);
      const file = `${name}.${lang}.${th}.jpg`;
      await pg.screenshot({ path: path.join(OUT, file), type: "jpeg", quality: 70 });
      done.push({ name, lang, th, file }); await pg.close(); await ctx.close();
    }
  }
  await browser.close();
  // gallery page used by the main README
  const rows = PAGES.map(([name, , , title]) => `| ${title} (${name}) | ![](${name}.ar.light.jpg) | ![](${name}.ar.dark.jpg) | ![](${name}.en.light.jpg) |`);
  fs.writeFileSync(path.join(OUT, "README.md"), `# Screenshots\n\nGenerated by \`tools/screenshots\` from the real frontend with **demo data** (invented, no real customers). Do not edit by hand: run \`npm run shots\` in \`tools/screenshots\`.\n\n| Page | Arabic light | Arabic dark | English light |\n| --- | --- | --- | --- |\n${rows.join("\n")}\n`);
  fs.writeFileSync(hashFile, sourceHash() + "\n");
  console.log(`Done: ${done.length} images in ${OUT}`);
} finally { vite.kill(); demo?.close(); }
process.exit(0);
