// Checks every font size on several pages: screenshots + horizontal overflow report.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { startDemoApi } from "./demo-api.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONT = path.resolve(HERE, "../../frontend");
const OUT = process.argv[2] || "/tmp/fs";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const demo = await startDemoApi(5198);
const vite = spawn("npx", ["vite", "--port", "5199", "--strictPort"], { cwd: FRONT, env: { ...process.env, VITE_API_URL: "http://localhost:5198/api/v1" }, stdio: "ignore" });
for (let i = 0; i < 60; i++) { try { if ((await fetch("http://localhost:5199/")).ok) break; } catch {} await sleep(500); }
fs.mkdirSync(OUT, { recursive: true });
const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const auth = { userId: "1", fullName: "Demo Admin", email: "d@e.x", roles: ["Admin"], permissions: [], accessToken: "x", refreshToken: "y", companies: [{ id: "1", name: "Demo Co" }], selectedCompany: { id: "1", name: "Demo Co" }, requiresCompanySelection: false };
const pages = [["dashboard", "/dashboard/home"], ["partners", "/dashboard/partners"], ["sales", "/dashboard/sales"], ["login", "/"]];
const viewports = [["desktop", 1366, 768], ["mobile", 390, 844]];
const sizes = process.argv[3] ? process.argv[3].split(",") : ["sm", "md", "lg", "xl", "xxl"];
const lang = process.argv[4] || "ar";
const rows = [];
for (const [vn, w, h] of viewports) for (const sz of sizes) for (const [pn, route] of pages) {
  const ctx = await b.createBrowserContext(); const pg = await ctx.newPage(); await pg.setViewport({ width: w, height: h });
  await pg.evaluateOnNewDocument((a, l, s, withAuth) => { if (withAuth) localStorage.setItem("auth", JSON.stringify(a)); localStorage.setItem("lang", l); localStorage.setItem("fontScale", s); localStorage.setItem("theme", "light"); }, auth, lang, sz, pn !== "login");
  try { await pg.goto("http://localhost:5199" + route, { waitUntil: "networkidle2", timeout: 30000 }); } catch {}
  await sleep(900);
  const m = await pg.evaluate(() => ({ fs: getComputedStyle(document.documentElement).fontSize, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
  rows.push(`${vn} ${sz} ${pn}: html ${m.fs}, horizontal overflow ${m.over}px`);
  await pg.screenshot({ path: path.join(OUT, `${pn}.${vn}.${sz}.${lang}.jpg`), type: "jpeg", quality: 70 });
  await pg.close(); await ctx.close();
}
await b.close(); vite.kill(); demo.close();
console.log(rows.join("\n"));
process.exit(0);
