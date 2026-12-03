const p = require("puppeteer-core");
(async () => {
  const b = await p.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"], headless: "new" });
  const pg = await b.newPage();
  const errs = [];
  pg.on("pageerror", (e) => errs.push("PAGEERR " + e.message));
  pg.on("console", (m) => m.type() === "error" && errs.push("CONSOLE " + m.text().slice(0, 150)));
  const state = async (label) => {
    const r = await pg.evaluate(() => {
      const btns = [...document.querySelectorAll("button")].filter((x) => x.type === "submit" || /حفظ|إضافة|إنشاء|إرسال|Save|Add|Create|Send/.test(x.textContent));
      return btns.map((x) => (x.textContent.trim().slice(0, 25) + ":" + (x.disabled ? "DISABLED" : "enabled"))).join(" | ") + " || alerts=" + [...document.querySelectorAll('[role=alert],.field-error,p.text-negative,p.text-xs')].map((e) => e.textContent.trim().slice(0, 50)).filter(Boolean).slice(0, 3).join(";");
    });
    console.log(label.padEnd(34), r);
  };
  const open = async (f) => { await pg.goto("http://localhost:5199/harness.html?f=" + f, { waitUntil: "networkidle0" }); await new Promise((r) => setTimeout(r, 500)); };
  const setv = async (el, txt) => { await el.focus(); await pg.evaluate((e) => { e.select(); }, el); await pg.keyboard.press("Backspace"); if (txt) await el.type(txt); };
  const typeInto = async (sel, txt, idx = 0) => { const els = await pg.$$(sel); await setv(els[idx], txt); };
  // driver
  console.log("--- driver"); await open("driver"); await state("initial");
  const ins = await pg.$$eval("input", (e) => e.map((x) => x.type + ":" + (x.placeholder || x.name || x.getAttribute("aria-label") || "")));
  console.log(ins.join(" , "));
  await typeInto("input", "Sam"); await state("name only (license missing)");
  await typeInto("input", "Sam"); const all = await pg.$$("input"); 
  // license is 4th text input (name, phone, nationalId, license)
  await all[3].type("LIC123"); await state("name + license");
  await setv(all[0], ""); await state("name cleared");
  console.log("--- store"); await open("store"); await state("initial"); await typeInto("input", "Main"); await state("name typed"); await typeInto("input", "   "); await state("whitespace name");
  console.log("--- chpw"); await open("chpw"); await state("initial");
  let i = await pg.$$("input"); await i[0].type("oldpass1"); await i[1].type("short"); await i[2].type("short"); await state("short pw");
  await setv(i[1], "longenough1"); await setv(i[2], "different11"); await state("mismatch");
  await setv(i[2], "longenough1"); await state("valid");
  console.log("--- register"); await open("register"); await state("initial");
  i = await pg.$$("input"); await i[0].type("A"); await i[1].type("B"); await i[2].type("abc"); await i[3].type("bad"); await i[5].type("longenough1"); await i[6].type("longenough1"); await state("bad email");
  await setv(i[3], "a@b.co"); await state("valid email");
  console.log("--- setup"); await open("setup"); await state("initial");
  console.log("--- currency"); await open("currency"); await state("initial");
  console.log("ERRORS:", errs.slice(0, 8));
  await b.close();
})();
