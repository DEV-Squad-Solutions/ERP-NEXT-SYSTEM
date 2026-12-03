/**
 * Helpers for the Android app (Capacitor WebView). In a normal browser they fall back to the usual
 * behaviour, so the website is unchanged. The native side is android/.../MainActivity.java (window.ErpNative).
 */
export const isNativeApp = () => typeof window !== "undefined" && !!window.ErpNative;

const escapeHtml = (v) =>
  String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/**
 * Builds a standalone, print-ready copy of the current screen (the content area only, with the page's own
 * styles) and prints it from a separate window. Printing the live page depends on the app shell (fixed height,
 * inner scrolling area) and is blank or clipped in iPhone Safari; a plain document prints the same everywhere.
 */
function printScreenCopy(title) {
  const main = document.querySelector("main");
  if (!main) return false;
  // Must be opened synchronously inside the click, otherwise the browser blocks the window.
  const win = window.open("", "_blank");
  if (!win) return false;
  const copy = main.cloneNode(true);
  copy.removeAttribute("class");
  copy.removeAttribute("style");
  copy.querySelectorAll("[aria-hidden='true'].pointer-events-none, [data-print-slot]").forEach((n) => n.remove());
  // Inputs lose their typed value when cloned: write the values into the copy.
  const live = main.querySelectorAll("input, textarea, select");
  copy.querySelectorAll("input, textarea, select").forEach((n, i) => {
    const src = live[i];
    if (!src) return;
    if (n.tagName === "TEXTAREA") n.textContent = src.value;
    else if (n.tagName === "SELECT") {
      [...n.options].forEach((o, k) => (o.selected = src.options[k]?.selected || false));
    } else if (src.type === "checkbox" || src.type === "radio") {
      if (src.checked) n.setAttribute("checked", "");
      else n.removeAttribute("checked");
    } else n.setAttribute("value", src.value);
  });
  const heading = main.querySelector("h1, h2");
  const pageTitle = (title || heading?.textContent || document.title || "").trim();
  const header = copy.querySelector("[data-print-header]");
  const titleEl = header?.querySelectorAll("p")[1];
  if (titleEl) titleEl.textContent = pageTitle;
  const stampEl = header?.querySelector(".text-end p");
  if (stampEl) stampEl.textContent = new Date().toLocaleString(document.documentElement.lang || undefined, { dateStyle: "medium", timeStyle: "short" });
  const styles = [...document.querySelectorAll("link[rel='stylesheet'], style")].map((n) => n.outerHTML).join("\n");
  const html = `<!doctype html><html lang="${escapeHtml(document.documentElement.lang)}" dir="${escapeHtml(
    document.documentElement.dir || "ltr",
  )}" class="${escapeHtml(document.documentElement.className.replace(/\bdark\b/, ""))}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base href="${escapeHtml(
    document.baseURI,
  )}"><title>${escapeHtml(pageTitle || "ERP")}</title>${styles}<style>
html,body{height:auto!important;overflow:visible!important;position:static!important;background:#fff!important;color:#000!important;margin:0}
body{padding:12px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
[data-print-header]{display:block!important;margin-bottom:12px}
[role=tablist],[data-no-print]{display:none!important}
*{animation:none!important;transition:none!important}
@page{margin:12mm}
</style></head><body class="${escapeHtml(document.body.className.replace(/\bdark\b/, ""))}">${copy.outerHTML}</body></html>`;
  win.document.open();
  win.document.write(html);
  win.document.close();
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    win.focus();
    win.print();
  };
  const waitFonts = () => (win.document.fonts?.ready ? win.document.fonts.ready.catch(() => {}) : Promise.resolve());
  win.addEventListener("load", () => setTimeout(() => waitFonts().then(go), 250));
  setTimeout(go, 3500);
  return true;
}

/** Print the current screen. The Android WebView ignores window.print(), so the app opens Android's print dialog. */
export function printPage(title) {
  if (isNativeApp()) {
    window.ErpNative.print(title || document.title || "ERP");
    return;
  }
  try {
    if (printScreenCopy(title)) return;
  } catch {
    // fall back to the browser's own print of the live page
  }
  window.print();
}

const toBase64 = async (blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};

/** Save a Blob as a file: the Downloads folder in the app, a normal download in the browser. */
export async function saveBlob(fileName, blob) {
  if (isNativeApp()) {
    return window.ErpNative.saveFile(fileName, blob.type || "application/octet-stream", await toBase64(blob));
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(a.href);
  return true;
}
