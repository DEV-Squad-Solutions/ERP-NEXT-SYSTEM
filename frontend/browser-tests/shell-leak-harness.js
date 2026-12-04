/**
 * Builds a page that has the app shell around real content, runs the print
 * document builder over it, and reports which shell strings survived.
 * print-shell-check.mjs reads #result.
 */
import { buildPrintDocumentHtml } from "../src/lib/native.js";

const SHELL = {
  header: "DevSquad Solutions - shell header",
  nav: "shell-nav-الرئيسية",
  user: "shell-user-أحمد طاهر",
  date: "shell-date-04/12/2026",
  tab: "shell-tab-الحضور",
};

const main = document.getElementById("src");
main.innerHTML = `
  <header>${SHELL.header}</header>
  <nav>${SHELL.nav}</nav>
  <div data-print-header><p>${SHELL.user}</p><p>${SHELL.date}</p></div>
  <div role="tablist"><button>${SHELL.tab}</button></div>
  <div data-no-print>shell-toolbar-طباعة</div>
  <div><h2>doc-title-ملف موظف</h2><table><tr><th>doc-head-التاريخ</th></tr><tr><td>doc-data-02/11/2026</td></tr></table></div>`;

const html = buildPrintDocumentHtml(main, "ملف موظف");
const frame = document.createElement("iframe");
frame.style.display = "none";
document.body.appendChild(frame);
frame.contentDocument.open();
frame.contentDocument.write(html);
frame.contentDocument.close();

const printed = frame.contentDocument.body.innerHTML;
const leaked = Object.values(SHELL).filter((needle) => printed.includes(needle));
const kept = ["doc-title-ملف موظف", "doc-head-التاريخ", "doc-data-02/11/2026"].filter(
  (needle) => printed.includes(needle)
);
const result = document.getElementById("result");
result.textContent =
  leaked.length === 0 && kept.length === 3
    ? "CLEAN"
    : `LEAK:${leaked.join("|") || "-"};MISSING:${3 - kept.length}`;
