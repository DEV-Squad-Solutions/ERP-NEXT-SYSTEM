import { spawn } from "node:child_process";
import fs from "node:fs";
import puppeteer from "puppeteer-core";
import { startDemoApi } from "./demo-api.mjs";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [LG, TH] = [process.argv[2], process.argv[3]];
const demo = await startDemoApi(5198, () => TH + ":default");
const vite = spawn("npx", ["vite", "--port", "5199", "--strictPort"], { cwd: "../../frontend", env: { ...process.env, VITE_API_URL: "http://localhost:5198/api/v1" }, stdio: "ignore" });
for (let i = 0; i < 60; i++) { try { if ((await fetch("http://localhost:5199/")).ok) break; } catch {} await sleep(500); }
const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const auth = { userId: "1", fullName: "Demo Admin", email: "demo@example.com", roles: ["Admin"], permissions: [], accessToken: "demo", refreshToken: "demo", companies: [{ id: "1", name: "Demo Co" }], selectedCompany: { id: "1", name: "Demo Co" }, requiresCompanySelection: false };
const rec = { id: "11111111-2222-3333-4444-555555555555", fileName: "MiniErp_backup_2026-12-03_a-very-long-file-name-for-testing.bak.enc", createdAtUtc: "2026-12-03T05:00:00Z", sizeBytes: 1780000, databaseName: "MiniErp_Production", localStatus: "Succeeded", googleDriveStatus: "Succeeded", overallStatus: "Succeeded", canRestore: true, type: "Manual", kind: "NativeSql", verificationStatus: "Verified", createdBy: "Ahmed Taher", frequency: "Daily" };
const mock = (url) => {
  const u = url.split("?")[0];
  if (u.endsWith("/Backups/dashboard")) return { restoreEnabled: true, isRestoring: false, totalBackups: 3, failedBackups: 0, lastSuccessfulBackupUtc: "2026-12-03T05:00:00Z", nextScheduledBackupUtc: "2026-12-04T05:00:00Z", localHealth: "Healthy", googleDriveHealth: "Healthy" };
  if (u.endsWith("/Backups/settings")) return { frequency: "Daily", timeOfDay: "03:00", timeZoneId: "Africa/Cairo", localEnabled: true, googleDriveEnabled: false, retentionCount: 7, mode: "Logical" };
  if (u.endsWith("/Backups/restore-upload/info")) return { targetDatabase: "MiniErp_Production", confirmationPhrase: "RESTORE UPLOADED FILE INTO MiniErp_Production", restoreEnabled: true, warnings: ["All current data in database 'MiniErp_Production' will be replaced with the data in the uploaded file. Everything entered after the file was made is lost unless you restore the safety backup.", "A safety backup of the current data is taken first and kept. Users are blocked while the restore runs.", "Only backups made by the same or an older version of this application are guaranteed to work."] };
  if (u.includes("restore-preview")) return { backupId: rec.id, confirmationPhrase: "RESTORE MiniErp_Production " + rec.id, warnings: ["All current data in database 'MiniErp_Production' will be replaced.", "A safety backup is taken first."] };
  if (/\/Backups$/.test(u)) return { items: [rec, { ...rec, id: "2" + rec.id.slice(1), type: "PreRestore" }], totalCount: 2, pageNumber: 1, pageSize: 15, totalPages: 1 };
  if (/backup-destinations$/i.test(u)) return [];
  if (/backups\/key$/i.test(u)) return { hasKey: true, keyId: "k-abc12345", source: "App" };
  if (/backups\/google$/i.test(u)) return { configured: false, connected: false, hasClient: false, redirectUri: "https://x/cb" };
  return null;
};
fs.mkdirSync("/tmp/a390b", { recursive: true });
const out = [];
async function open(route, name, steps) {
  const ctx = await browser.createBrowserContext(); const pg = await ctx.newPage(); await pg.setViewport({ width: 390, height: 844, isMobile: true, deviceScaleFactor: 1 });
  await pg.setRequestInterception(true);
  pg.on("request", (rq) => { if (rq.method() === "OPTIONS" && /\/backup/i.test(rq.url())) return rq.respond({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } }); const m = rq.url().includes(":5198") && /\/backup/i.test(rq.url()) ? mock(rq.url()) : null; if (m) rq.respond({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(m) }); else rq.continue(); });
  await pg.evaluateOnNewDocument((a, l, t) => { localStorage.setItem("auth", JSON.stringify(a)); localStorage.setItem("lang", l); localStorage.setItem("theme", t); }, auth, LG, TH);
  try { await pg.goto("http://localhost:5199" + route, { waitUntil: "networkidle2", timeout: 10000 }); } catch {}
  await sleep(600);
  for (const s of steps) { try { await s(pg); } catch (e) { out.push({ name, err: String(e).slice(0, 80) }); } await sleep(500); }
  const m = await pg.evaluate(() => { const vw = document.documentElement.clientWidth; const dlg = document.querySelector("[role=dialog]"); const r = dlg?.getBoundingClientRect(); const wide = [...(dlg || document.body).querySelectorAll("*")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > vw + 1 || b.left < -1) && !e.closest("table"); }).slice(0, 3).map((e) => e.tagName + "." + String(e.className).slice(0, 40)); return { over: document.documentElement.scrollWidth - vw, dialog: !!dlg, dlgRight: r ? Math.round(r.right) : null, dlgLeft: r ? Math.round(r.left) : null, wide }; });
  out.push({ name, ...m });
  await pg.screenshot({ path: `/tmp/a390b/${LG}-${TH}-${name}.png`, fullPage: name === "backups" });
  await ctx.close();
}
const clickText = (re) => async (pg) => { const ok = await pg.evaluate((src) => { const r = new RegExp(src, "i"); const b = [...document.querySelectorAll("button")].find((x) => r.test(x.innerText) && !x.disabled); if (b) { b.click(); return true; } return false; }, re.source); if (!ok) throw new Error("no button " + re); };
await open("/dashboard/backups", "backups", [async (pg) => console.log("BTNS", JSON.stringify(await pg.evaluate(() => [...document.querySelectorAll("button")].map((b) => b.innerText.trim()).filter(Boolean))))]);
const dbg = await (async()=>{})();
await open("/dashboard/backups", "restore-modal", [clickText(/^(استعادة هذه النسخة|Restore this backup)$/), clickText(/عرض ملخص التأكيد|Show confirmation summary/)]);
await open("/dashboard/backups", "restore-stepup", [clickText(/^(استعادة هذه النسخة|Restore this backup)$/), clickText(/عرض ملخص التأكيد|Show confirmation summary/), async (pg) => { await pg.type("input[placeholder='RESTORE ...']", "RESTORE MiniErp_Production " + rec.id); }, clickText(/تأكيد الاستعادة|Confirm restore/)]);
await open("/dashboard/backups", "upload-modal", [clickText(/استعادة من ملف|Restore from file/)]);
await open("/dashboard/backups", "delete-modal", [clickText(/^(حذف|Delete)$/)]);
for (const r of ["/dashboard/sales/1", "/dashboard/sales/1/edit", "/dashboard/partners/1", "/dashboard/treasury/1", "/dashboard/stores/1", "/dashboard/journal-entries/1", "/dashboard/journal-entries/new", "/dashboard/payroll/employees/1"]) await open(r, r.replaceAll("/", "_").slice(1), []);
await browser.close(); vite.kill(); demo.close();
fs.writeFileSync(`/tmp/a390b/result-${LG}-${TH}.json`, JSON.stringify(out, null, 1));
for (const o of out) console.log(JSON.stringify(o));
process.exit(0);
