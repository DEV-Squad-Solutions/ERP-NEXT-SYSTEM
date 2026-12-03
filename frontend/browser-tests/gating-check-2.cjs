const p = require("puppeteer-core");
(async () => {
  const b = await p.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"], headless: "new" });
  const pg = await b.newPage();
  const errs = []; pg.on("pageerror", (e) => errs.push("PAGEERR " + e.message));
  const state = async (label) => console.log(label.padEnd(30), await pg.evaluate(() => [...document.querySelectorAll("button")].filter((x) => x.type === "submit").map((x) => x.textContent.trim().slice(0, 20) + ":" + (x.disabled ? "DISABLED" : "enabled")).join("|") + " alerts=" + [...document.querySelectorAll("p")].filter((e) => /text-negative|text-red|field-error|error/.test(e.className)).map((e) => e.textContent.trim().slice(0, 45)).join(";")));
  const open = async (f) => { await pg.goto("http://localhost:5199/harness.html?f=" + f, { waitUntil: "networkidle0" }); await new Promise((r) => setTimeout(r, 400)); };
  const setv = async (el, txt) => { await el.focus(); await pg.evaluate((e) => e.select(), el); await pg.keyboard.press("Backspace"); if (txt) await el.type(txt); await new Promise((r) => setTimeout(r, 150)); };
  for (const f of ["unit", "qcompany", "fy"]) {
    console.log("---", f); await open(f);
    const ins = await pg.$$eval("input,textarea", (e) => e.map((x) => x.type + ":" + (x.placeholder || x.name || "")));
    console.log(ins.join(" , ")); await state("initial");
    const els = await pg.$$("input[type=text],input:not([type]),textarea");
    await setv(els[0], "Kg"); await state("first field = Kg");
    await setv(els[0], "   "); await state("whitespace");
    await setv(els[0], "a".repeat(250)); const len = await pg.evaluate((e) => e.value.length, els[0]); await state("250 chars (len=" + len + ")");
    await setv(els[0], "Kg"); 
    for (let k = 1; k < els.length; k++) await setv(els[k], "x1"); await state("all text fields filled");
  }
  console.log(errs.slice(0, 5)); await b.close();
})();
