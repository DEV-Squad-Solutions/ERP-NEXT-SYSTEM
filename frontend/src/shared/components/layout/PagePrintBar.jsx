import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import PrintButton from "../ui/PrintButton";

const visible = (el) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

/**
 * Finds the page's header actions row (the row that holds its Add / Filter / Refresh buttons, right below the
 * title) and returns a slot element placed inside it. When a page has no buttons next to its title, the slot is
 * placed at the end of the title row instead. Never creates a row of its own.
 */
function mountSlot(root) {
  const heading = [...root.querySelectorAll("h1, h2")].find(
    (h) => !h.closest("table, [role='dialog'], [data-print-header]") && visible(h),
  );
  if (!heading) return null;
  const hTop = heading.getBoundingClientRect().top;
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
  const slot = document.createElement("span");
  slot.setAttribute("data-print-slot", "");
  slot.className = "inline-flex shrink-0 items-center print:hidden";
  if (row && row !== root) {
    row.appendChild(slot);
    // On a narrow screen the row can be full and push the icon onto a line of its own: then it goes on the
    // title line of the same header instead.
    const first = controls[0].getBoundingClientRect().top;
    if (slot.getBoundingClientRect().top <= first + 4) return slot;
    slot.remove();
  }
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
      if (root.querySelector("svg.lucide-printer:not([data-generic-print])")) {
        if (mounted) clear();
        return;
      }
      if (mounted && mounted.isConnected) return;
      mounted = mountSlot(root);
      setSlot(mounted);
    };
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
      clear();
    };
  }, [mainRef, pathname]);

  if (!slot) return null;
  return createPortal(<PrintButton />, slot);
}
