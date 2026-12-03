import { spawn } from "node:child_process";
import fs from "node:fs";
import puppeteer from "puppeteer-core";
import { startDemoApi } from "./demo-api.mjs";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let theme = "light:default";
const demo = await startDemoApi(5198, () => theme);
const vite = spawn("npx", ["vite", "--port", "5199", "--strictPort"], { cwd: "../../frontend", env: { ...process.env, VITE_API_URL: "http://localhost:5198/api/v1" }, stdio: "ignore" });
for (let i = 0; i < 60; i++) { try { if ((await fetch("http://localhost:5199/")).ok) break; } catch {} await sleep(500); }
const src = fs.readFileSync("../../frontend/src/app/router.jsx", "utf8");
const routes = [...src.matchAll(/path: "([^"]+)"/g)].map((m) => m[1]).filter((p) => !p.includes(":") && !["/", "*", "/dashboard", "/setup"].includes(p) && !p.startsWith("/") ).map((p) => "/dashboard/" + p);
const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const auth = { userId: "1", fullName: "Demo Admin", email: "demo@example.com", roles: ["Admin"], permissions: [], accessToken: "demo", refreshToken: "demo", companies: [{ id: "1", name: "Demo Co" }], selectedCompany: { id: "1", name: "Demo Co" }, requiresCompanySelection: false };
fs.mkdirSync("/tmp/a390", { recursive: true });
const out = [];
const [LG, A, B] = [process.argv[2], +process.argv[3], +process.argv[4]];
console.log("routes", routes.length);
for (const lang of [LG]) for (const route of routes.slice(A, B)) {
  const ctx = await browser.createBrowserContext(); const pg = await ctx.newPage(); await pg.setViewport({ width: 390, height: 844, isMobile: true, deviceScaleFactor: 1 });
  await pg.evaluateOnNewDocument((a, l) => { localStorage.setItem("auth", JSON.stringify(a)); localStorage.setItem("lang", l); localStorage.setItem("theme", "light"); }, auth, lang);
  try { await pg.goto("http://localhost:5199" + route, { waitUntil: "networkidle2", timeout: 8000 }); } catch {}
  await sleep(500);
  const m = await pg.evaluate(() => {
    const de = document.documentElement; const vw = de.clientWidth;
    const over = de.scrollWidth - vw;
    const wide = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > vw + 2 && !e.closest("table,[class*=overflow-x],[class*=scroll]"); }).slice(0, 3).map((e) => e.tagName + "." + String(e.className).slice(0, 50));
    const h1 = document.querySelector("main h1, h1");
    let tops = null, btns = 0;
    if (h1) { let c = h1.parentElement; for (let i = 0; i < 3 && c && c.parentElement; i++) { if (c.querySelectorAll("button,a[role=button]").length) break; c = c.parentElement; } const bs = [...(c?.querySelectorAll("button") || [])].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.top < 260; }); btns = bs.length; tops = new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top / 8))).size; }
    return { over, wide, btns, rows: tops, text: document.body.innerText.length };
  });
  const bad = m.over > 2;
  out.push({ lang, route, ...m, bad });
  if (bad) await pg.screenshot({ path: `/tmp/a390/${lang}${route.replaceAll("/", "_")}.png` });
  await pg.close(); await ctx.close();
}
await browser.close(); vite.kill(); demo.close();
fs.writeFileSync(`/tmp/a390/result-${LG}-${A}.json`, JSON.stringify(out, null, 1));
console.log("pages", out.length, "bad", out.filter((o) => o.bad).length);
for (const o of out.filter((o) => o.bad)) console.log(o.lang, o.route, "overflow", o.over, "headerRows", o.rows, "btns", o.btns, JSON.stringify(o.wide));
process.exit(0);
