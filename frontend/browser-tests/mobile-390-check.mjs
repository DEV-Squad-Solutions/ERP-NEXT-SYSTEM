/**
 * Mobile 390 check: serve the built app, proxy the API, drive headless Chrome at
 * a real 390x844 viewport, and measure overflow + element boxes per route.
 *
 *   ERP_USER=... ERP_PASS=... node browser-tests/mobile-390-check.mjs
 *
 * Writes screenshots and a JSON report to /tmp/qa390.
 */
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join, extname } from "node:path";

const DIST = new URL("../dist/", import.meta.url).pathname;
const API = process.env.ERP_API || "https://ai-job-hunter.runasp.net";
const PORT = Number(process.env.QA_PORT || 5181);
const OUT = "/tmp/qa390";
const CHROME = "/usr/bin/google-chrome";
const ROUTES = (process.env.QA_ROUTES || [
  "/dashboard/home", "/dashboard/sales", "/dashboard/partners", "/dashboard/treasury",
  "/dashboard/expenses", "/dashboard/stores", "/dashboard/journal-entries",
  "/dashboard/payroll", "/dashboard/reports", "/dashboard/audit-log",
  "/dashboard/accounts", "/dashboard/sales/new", "/dashboard/partners/statement",
  "/dashboard/payroll/employees", "/dashboard/company", "/dashboard/fiscal-years",
].join(",")).split(",");

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json", ".ico": "image/x-icon" };

function startServer() {
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      if (req.url.startsWith("/api/")) {
        try {
          const chunks = [];
          for await (const c of req) chunks.push(c);
          const upstream = await fetch(API + req.url, {
            method: req.method,
            headers: Object.fromEntries(Object.entries(req.headers).filter(([k]) => !["host", "origin", "referer", "connection"].includes(k))),
            body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks),
          });
          const body = Buffer.from(await upstream.arrayBuffer());
          const headers = {};
          upstream.headers.forEach((v, k) => { if (!["content-encoding", "content-length", "transfer-encoding"].includes(k)) headers[k] = v; });
          res.writeHead(upstream.status, headers);
          res.end(body);
        } catch (e) {
          res.writeHead(502, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: String(e) }));
        }
        return;
      }
      const path = req.url.split("?")[0];
      let file = join(DIST, path);
      if (!existsSync(file) || path === "/") file = join(DIST, "index.html");
      try {
        const body = await readFile(file);
        res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" });
        res.end(body);
      } catch {
        res.writeHead(404); res.end("not found");
      }
    });
    server.listen(PORT, "127.0.0.1", () => resolve(server));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForChrome() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch("http://127.0.0.1:9222/json/version");
      if (r.ok) return;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error("chrome did not open its debugging port");
}

function cdpClient(ws) {
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
    }
  });
  return (method, params = {}) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
}

async function login() {
  const r = await fetch(`${API}/api/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ userName: process.env.ERP_USER, password: process.env.ERP_PASS }),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`login failed ${r.status}: ${text.slice(0, 200)}`);
  const data = JSON.parse(text);
  if (!data.accessToken && data.requiresCompanySelection) {
    const company = (data.companies || []).find((c) => String(c.id ?? c.companyId) === String(process.env.ERP_COMPANY || 2)) || (data.companies || [])[0];
    if (!company) throw new Error("no company available to select");
    const r2 = await fetch(`${API}/api/v1/auth/select-company`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", authorization: `Bearer ${data.selectionToken}` },
      body: JSON.stringify({ selectionToken: data.selectionToken, companyId: company.id ?? company.companyId }),
    });
    const t2 = await r2.text();
    if (!r2.ok) throw new Error(`select-company failed ${r2.status}: ${t2.slice(0, 200)}`);
    const sel = JSON.parse(t2);
    return { ...data, ...sel, selectedCompany: company };
  }
  return data;
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const auth = await login();
  const stored = {
    userId: auth.userId, fullName: auth.fullName, email: auth.email,
    roles: auth.roles || [], permissions: auth.permissions || [],
    accessToken: auth.accessToken, refreshToken: auth.refreshToken,
    selectionToken: auth.selectionToken, companies: auth.companies || [],
    selectedCompany: auth.selectedCompany, requiresCompanySelection: !!auth.requiresCompanySelection,
  };
  if (!stored.accessToken) throw new Error("login returned no access token");

  const server = await startServer();
  execFile(CHROME, [
    "--headless=new", "--remote-debugging-port=9222", "--no-first-run", "--no-default-browser-check",
    "--disable-gpu", "--hide-scrollbars", "--user-data-dir=/tmp/qa390-profile", "about:blank",
  ], () => {});

  await waitForChrome();
  const targets = await (await fetch("http://127.0.0.1:9222/json/list")).json();
  const page = targets.find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  const send = cdpClient(ws);

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `localStorage.setItem('auth', ${JSON.stringify(JSON.stringify(stored))}); localStorage.setItem('lang', ${JSON.stringify(process.env.QA_LANG || "ar")});`,
  });

  const report = { lang: process.env.QA_LANG || "ar", routes: {} };
  for (const route of ROUTES) {
    await send("Page.navigate", { url: `http://127.0.0.1:${PORT}${route}` });
    await sleep(2200);
    const res = await send("Runtime.evaluate", {
      expression: `(() => {
        const de = document.documentElement, vw = window.innerWidth;
        const over = de.scrollWidth - vw;
        const bad = [...document.querySelectorAll('body *')].filter(el => {
          const b = el.getBoundingClientRect();
          return b.width > 0 && b.height > 0 && (b.right > vw + 1 || b.left < -1);
        }).slice(0, 6).map(el => ({ tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 46), right: Math.round(el.getBoundingClientRect().right), text: (el.innerText || '').trim().slice(0, 30) }));
        const heads = [...document.querySelectorAll('h1,h2,h3')].map(h => h.innerText.trim()).filter(Boolean);
        const dup = [...new Set(heads.filter((v, i) => heads.indexOf(v) !== i))];
        const samples = [...document.querySelectorAll('.num')].slice(0, 4).map(el => ({ t: el.innerText, sw: el.scrollWidth, cw: el.clientWidth, ws: getComputedStyle(el).whiteSpace, ov: getComputedStyle(el).overflow, to: getComputedStyle(el).textOverflow }));
        return JSON.stringify({ vw, over, bad, dup, samples, lang: de.lang, dir: de.dir, path: location.pathname, title: (document.querySelector('h1') || {}).innerText || '' });
      })()`,
      returnByValue: true,
    });
    const data = JSON.parse(res.result.value);
    report.routes[route] = data;
    const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    const name = `${report.lang}${route.replaceAll("/", "-")}.png`;
    await writeFile(join(OUT, name), Buffer.from(shot.data, "base64"));
    data.screenshot = join(OUT, name);
  }

  await writeFile(join(OUT, `report-${report.lang}.json`), JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report, null, 1));
  ws.close();
  server.close();
  process.exit(0);
}

main().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
