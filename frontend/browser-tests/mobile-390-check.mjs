/**
 * Mobile 390 check: serve the built app, proxy the API, drive headless Chrome at
 * a real 390x844 viewport, and measure overflow + element boxes per route.
 *
 *   ERP_USER=... ERP_PASS=... node browser-tests/mobile-390-check.mjs
 *
 * Build the app with the API pointed at the local proxy first, or the app's
 * fetchBaseQuery baseUrl is empty and every request resolves against the dev
 * server path (HTML back, JSON parse error, "unexpected error" on every page):
 *
 *   VITE_API_URL="/api/v1/" npm run build
 *
 * Env knobs: QA_LANG=ar|en, QA_ROUTES=/a,/b, QA_THEMES=ocean,rose, QA_LOGIN=ui,
 * ERP_COMPANY / ERP_COMPANY_NAME for company selection.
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

const THEMES = (process.env.QA_THEMES || "").split(",").map((t) => t.trim()).filter(Boolean);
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
            headers: Object.fromEntries(Object.entries(req.headers).filter(([k]) => !["host", "origin", "referer", "connection", "content-length", "accept-encoding"].includes(k))),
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

const netLog = [];
function cdpClient(ws) {
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (e) => {
    const msg = JSON.parse(e.data);
    if (msg.method && msg.method.startsWith("Network.")) netLog.push(msg);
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
  await send("Network.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  const uiLogin = process.env.QA_LOGIN === "ui";
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: uiLogin
      ? `localStorage.setItem('lang', ${JSON.stringify(process.env.QA_LANG || "ar")});`
      : `try { localStorage.setItem('auth', ${JSON.stringify(JSON.stringify(stored))}); } catch (e) { window.__injErr = String(e); } localStorage.setItem('lang', ${JSON.stringify(process.env.QA_LANG || "ar")}); window.__inj = 1;`,
  });

  if (uiLogin) {
    await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/` });
    await sleep(2600);
    const focusUser = await send("Runtime.evaluate", {
      expression: `(() => { const u = document.getElementById('username') || document.querySelector('input[type=text]'); if (!u) return 'no-username'; u.focus(); u.click(); return 'ok'; })()`,
      returnByValue: true,
    });
    await send("Input.insertText", { text: process.env.ERP_USER || "" });
    await send("Runtime.evaluate", { expression: `(() => { const p = document.querySelector('input[type=password]'); if (!p) return 'no-pass'; p.focus(); p.click(); return 'ok'; })()`, returnByValue: true });
    await send("Input.insertText", { text: process.env.ERP_PASS || "" });
    const typed = await send("Runtime.evaluate", {
      expression: `(() => { const u = document.getElementById('username'); const p = document.querySelector('input[type=password]'); return JSON.stringify({ u: u ? u.value.length : -1, p: p ? p.value.length : -1 }); })()`,
      returnByValue: true,
    });
    const clicked = await send("Runtime.evaluate", {
      expression: `(() => { const btn = [...document.querySelectorAll('form button')].find(b => b.type === 'submit') || [...document.querySelectorAll('button')].find(b => /دخول|login|sign in/i.test(b.innerText)); if (!btn) return 'no-button'; btn.click(); return 'clicked:' + (btn.innerText || '').trim().slice(0, 20); })()`,
      returnByValue: true,
    });
    await sleep(4500);
    const afterLogin = await send("Runtime.evaluate", {
      expression: `(() => {
        const wants = ${JSON.stringify(process.env.ERP_COMPANY_NAME || "شركة اختبار")};
        const pick = [...document.querySelectorAll('button, [role=button], li, a')].find(el => (el.innerText || '').trim().includes(wants));
        if (pick) { pick.click(); return 'picked-company'; }
        return 'at:' + location.pathname + ' auth:' + (JSON.parse(localStorage.getItem('auth') || '{}').accessToken ? 'yes' : 'no');
      })()`,
      returnByValue: true,
    });
    await sleep(3000);
    console.error("ui login:", focusUser.result.value, JSON.parse(typed.result.value), clicked.result.value, "->", afterLogin.result.value, "now", (await send("Runtime.evaluate", { expression: "location.pathname + ' auth:' + (JSON.parse(localStorage.getItem('auth') || '{}').accessToken ? 'yes' : 'no')", returnByValue: true })).result.value);
  }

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
        const heads = [...document.querySelectorAll('h1,h2,h3')].filter(h => h.offsetParent !== null).map(h => h.innerText.trim()).filter(Boolean);
        const headDetail = [...document.querySelectorAll('h1,h2,h3')].filter(h => h.offsetParent !== null).map(h => ({ t: h.innerText.trim().slice(0, 28), tag: h.tagName.toLowerCase(), cls: String(h.className || '').slice(0, 60), top: Math.round(h.getBoundingClientRect().top) })).filter(x => x.t);
        const dup = [...new Set(heads.filter((v, i) => heads.indexOf(v) !== i))];
        const samples = [...document.querySelectorAll('.num')].slice(0, 4).map(el => ({ t: el.innerText, sw: el.scrollWidth, cw: el.clientWidth, ws: getComputedStyle(el).whiteSpace, ov: getComputedStyle(el).overflow, to: getComputedStyle(el).textOverflow }));
        const authRaw = localStorage.getItem('auth');
        const authInfo = (() => { try { const a = JSON.parse(authRaw || 'null'); return a ? { keys: Object.keys(a).length, tok: a.accessToken ? a.accessToken.length : 0, comp: a.selectedCompany ? 'yes' : 'no' } : 'none'; } catch (e) { return 'parse-err'; } })();
        return JSON.stringify({ vw, over, bad, dup, samples, lang: de.lang, dir: de.dir, path: location.pathname, title: (document.querySelector('h1') || {}).innerText || '', inj: window.__inj || null, injErr: window.__injErr || null, authInfo, headDetail });
      })()`,
      returnByValue: true,
    });
    const probe = await send("Runtime.evaluate", {
      expression: `(async () => {
        try {
          const t = JSON.parse(localStorage.getItem('auth') || '{}').accessToken;
          const r = await fetch('/api/v1/invoices?pageNumber=1&pageSize=3', { headers: { Authorization: 'Bearer ' + t, Accept: 'application/json' } });
          const body = await r.text();
          return JSON.stringify({ status: r.status, head: body.slice(0, 120) });
        } catch (e) { return JSON.stringify({ error: String(e) }); }
      })()`,
      awaitPromise: true, returnByValue: true,
    });
    const data = JSON.parse(res.result.value);
    data.probe = JSON.parse(probe.result.value);
    report.routes[route] = data;
    const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    const name = `${report.lang}${route.replaceAll("/", "-")}.png`;
    await writeFile(join(OUT, name), Buffer.from(shot.data, "base64"));
    data.screenshot = join(OUT, name);
    if (THEMES.length) {
      data.themes = {};
      for (const theme of THEMES) {
        await send("Runtime.evaluate", { expression: `document.documentElement.dataset.theme = ${JSON.stringify(theme)};` });
        await sleep(320);
        const tshot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
        const tname = `${report.lang}-${theme}${route.replaceAll("/", "-")}.png`;
        await writeFile(join(OUT, tname), Buffer.from(tshot.data, "base64"));
        const probeTheme = await send("Runtime.evaluate", {
          expression: `(() => { const cs = getComputedStyle(document.body); const nav = document.querySelector('aside, [class*=sidebar]'); return JSON.stringify({ theme: document.documentElement.dataset.theme, canvas: cs.backgroundColor, nav: nav ? getComputedStyle(nav).backgroundColor : null }); })()`,
          returnByValue: true,
        });
        data.themes[theme] = { screenshot: join(OUT, tname), colors: JSON.parse(probeTheme.result.value) };
      }
      await send("Runtime.evaluate", { expression: `document.documentElement.removeAttribute('data-theme');` });
    }
  }

  const apiCalls = netLog.filter((m) => m.method === "Network.responseReceived" && /\/api\//.test(m.params.response.url)).slice(-10).map((m) => ({ u: m.params.response.url.replace(/^https?:\/\/[^/]+/, "").slice(0, 70), s: m.params.response.status }));
  const failed = netLog.filter((m) => m.method === "Network.loadingFailed").slice(-5).map((m) => ({ e: m.params.errorText, t: m.params.type }));
  const reqs = netLog.filter((m) => m.method === "Network.requestWillBeSent" && /\/api\//.test(m.params.request.url)).slice(0, 3).map((m) => ({ u: m.params.request.url.replace(/^https?:\/\/[^/]+/, "").slice(0, 60), auth: !!(m.params.request.headers.Authorization || m.params.request.headers.authorization) }));
  console.error("net:", JSON.stringify({ reqs, apiCalls, failed }));
  await writeFile(join(OUT, `report-${report.lang}.json`), JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report, null, 1));
  ws.close();
  server.close();
  process.exit(0);
}

main().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
