import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import PrintButton from "../ui/PrintButton";

/**
 * Screens where the generic print icon is not shown: settings and system pages, entry/edit forms and tools.
 * Documents, reports, ledgers, statements and lists of records keep it.
 */
const NO_PRINT = [
  /^\/dashboard\/change-password/,
  /^\/dashboard\/profile/,
  /^\/dashboard\/(permissions|setup|backups|audit-log|ai-center|fiscal-years|account-mappings|accounting-readiness)(\/|$)/,
  /^\/dashboard\/treasury\/(currencies|cash-movement-types)/,
  /^\/dashboard\/(partners\/countries|inventory\/units|invoice-item-pricing)/,
  /^\/dashboard\/(sales\/)?price-changes/,
  /opening-balances/,
  /\/(new|create|edit)(\/|$)/,
  /^\/dashboard\/payroll\/attendance$/,
];
const hasGenericPrint = (pathname) => !NO_PRINT.some((re) => re.test(pathname || ""));

const visible = (el) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

/**
 * Finds the page's header actions row (the row that holds its Add / Filter / Refresh buttons, right below the
 * title) and returns a slot element placed inside it. When a page has no buttons next to its title, the slot is
 * placed at the end of the title row instead. Never creates a row of its own.
 */
function findHeaderRow(root) {
  const heading = [...root.querySelectorAll("h1, h2")].find(
    (h) => !h.closest("table, [role='dialog'], [data-print-header]") && visible(h),
  );
  const hTop = heading ? heading.getBoundingClientRect().top : root.getBoundingClientRect().top;
  const controls = [...root.querySelectorAll("button, a[href]")].filter((el) => {
    if (el.closest("table, [role='tablist'], [role='dialog'], [data-print-header], nav, aside")) return false;
    if (el.hasAttribute("data-generic-print") || el.querySelector("[data-generic-print]")) return false;
    if (!visible(el)) return false;
    const top = el.getBoundingClientRect().top;
    return top >= hTop - 60 && top <= hTop + 220;
  });
  let row = null;
  if (controls.length) {
    row = controls[0].parentElement;
    // A button wrapped on its own: use the wrapper's parent, which is the real actions row.
    while (row && row.children.length === 1 && row.parentElement && row.parentElement !== root) {
      row = row.parentElement;
    }
  }
  return { heading, controls, row: row && row !== root ? row : null };
}

/** True when the row's visible children sit on more than one line, or the row is wider than its box. */
function isWrapped(row) {
  const kids = [...row.children].filter((c) => c.getBoundingClientRect().width > 0);
  if (kids.length < 2) return row.scrollWidth > row.clientWidth + 1;
  const tops = kids.map((c) => Math.round(c.getBoundingClientRect().top));
  return Math.max(...tops) - Math.min(...tops) > 6 || row.scrollWidth > row.clientWidth + 1;
}

/**
 * Phone rule: every header button stays on ONE line. When the row would wrap, the buttons shrink to icon-only
 * (text hidden by CSS, label kept as aria-label/title) and the row stops wrapping.
 */
function isPrimaryControl(el) {
  const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
  if (!m || m.length < 3) return false;
  const [r, g, b, a = "1"] = m.map(Number);
  if (Number(a) < 0.5) return false;
  return 0.299 * r + 0.587 * g + 0.114 * b < 140; // solid dark/blue button = the page's main action
}

function compact(el) {
  const label = (el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || "").trim();
  if (label) {
    el.setAttribute("aria-label", label);
    if (!el.getAttribute("title")) el.setAttribute("title", label);
  }
  el.setAttribute("data-compact-btn", "");
}

function fitHeaderRow(row) {
  if (!row) return;
  row.querySelectorAll("[data-compact-btn]").forEach((el) => el.removeAttribute("data-compact-btn"));
  row.style.flexWrap = "";
  // A stacked (column) cluster has no horizontal pressure: compacting there would only hide the labels of
  // full-width buttons, which is how "Save entry" lost its text on phone form pages.
  const flow = getComputedStyle(row).flexDirection;
  if (flow === "column" || flow === "column-reverse") return;
  if (window.innerWidth >= 640 || !isWrapped(row)) return;
  // Only the cluster's own controls, never links buried deeper in page content: a holder that happens to
  // contain a long list (the reports hub) was getting every item compacted to an invisible label.
  const own = (el) => el.matches("button, a[href]");
  const direct = [...row.children].flatMap((c) => (own(c) ? [c] : [...c.children].filter(own)));
  const controls = direct.length ? direct : [...row.querySelectorAll("button, a[href]")];
  // A real header cluster always holds the page's main action. Without one this is page content (the
  // reports hub grid), and compacting it would blank every card label.
  if (!controls.some(isPrimaryControl)) return;
  // 1) secondary buttons (refresh, export, filter, print...) shrink to icons; the main action keeps its text.
  controls.filter((el) => !isPrimaryControl(el)).forEach(compact);
  // 2) only if the row still does not fit, the main action shrinks too.
  if (isWrapped(row)) controls.forEach(compact);
  // Lock to one line only when it now fits; otherwise let the row wrap instead of overflowing.
  if (!isWrapped(row)) row.style.flexWrap = "nowrap";
}

function mountSlot(found) {
  const { heading, controls, row } = found;
  const slot = document.createElement("span");
  slot.setAttribute("data-print-slot", "");
  slot.className = "inline-flex shrink-0 items-center print:hidden";

  // The print icon sits in the page's own button cluster, touching the main action (Add), at every width.
  // Appending it to a header row that also holds the title would push it to the far end of a justify-between row.
  const primary = controls.find((el) => isPrimaryControl(el)) || null;
  const holder = primary ? primary.parentElement : null;
  if (primary && holder) {
    if (heading && holder.contains(heading)) {
      const cluster = document.createElement("span");
      cluster.className = "inline-flex shrink-0 items-center gap-2";
      holder.insertBefore(cluster, primary);
      cluster.appendChild(primary);
      cluster.appendChild(slot);
      fitHeaderRow(holder);
      return slot;
    }
    primary.after(slot);
    fitHeaderRow(holder);
    return slot;
  }

  // Only a row that sits beside the title counts as a header row. A filter card's own control (the clear "x"
  // inside a store picker, for example) is page content: appending the icon there drops it on top of a form
  // field, which is what the reports pages were doing on a phone.
  const inTitleBand =
    row && heading ? row.getBoundingClientRect().top <= heading.getBoundingClientRect().bottom + 16 : Boolean(row);
  if (row && inTitleBand) {
    row.appendChild(slot);
    fitHeaderRow(row);
    return slot;
  }
  if (!heading) return null;
  const host = heading.parentElement;
  if (!host) return null;
  slot.className += " float-end ms-2";
  host.insertBefore(slot, host.firstChild);
  return slot;
}

/**
 * Generic print icon for screens that do not ship their own print button: a compact icon placed inside
 * the page header's actions row. Screens with their own print button keep it, and this hides itself there.
 */
export default function PagePrintBar({ mainRef, pathname }) {
  const [slot, setSlot] = useState(null);

  useEffect(() => {
    const root = mainRef?.current;
    if (!root) return undefined;
    let mounted = null;
    let timer = null;
    const clear = () => {
      if (mounted) mounted.remove();
      mounted = null;
      setSlot(null);
    };
    const check = () => {
      const found = findHeaderRow(root);
      if (root.querySelector("svg.lucide-printer:not([data-generic-print])")) {
        if (mounted) clear();
        if (found?.row) fitHeaderRow(found.row);
        return;
      }
      if (!hasGenericPrint(pathname)) {
        if (mounted) clear();
        if (found?.row) fitHeaderRow(found.row);
        return;
      }
      if (mounted && mounted.isConnected) {
        fitHeaderRow(found?.row);
        return;
      }
      mounted = found ? mountSlot(found) : null;
      setSlot(mounted);
    };
    const onResize = () => schedule();
    window.addEventListener("resize", onResize);
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(check, 250);
    };
    clear();
    schedule();
    const observer = new MutationObserver(schedule);
    observer.observe(root, { childList: true, subtree: true });
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener("resize", onResize);
      clear();
    };
  }, [mainRef, pathname]);

  if (!slot) return null;
  return createPortal(<PrintButton />, slot);
}
