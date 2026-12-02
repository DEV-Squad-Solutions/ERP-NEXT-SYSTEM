import { t } from "../../i18n";
export const COLOR_THEMES = [
  { id: "default", label: t("الأزرق المؤسسي"), swatch: "#1E4E8C" },
  { id: "ocean", label: t("التركواز"), swatch: "#0F766E" },
  { id: "royal", label: t("النيلي"), swatch: "#4338CA" },
  { id: "sunset", label: t("الزمردي"), swatch: "#047857" },
  { id: "rose", label: t("العنابي"), swatch: "#9F1239" },
  { id: "graphite", label: t("الرمادي الفحمي"), swatch: "#334155" },
];

const MODE_KEY = "theme";
const COLOR_KEY = "colorTheme";

export function getMode() {
  return localStorage.getItem(MODE_KEY) === "dark" ? "dark" : "light";
}

export function getColorTheme() {
  const saved = localStorage.getItem(COLOR_KEY);
  return COLOR_THEMES.some((t) => t.id === saved) ? saved : "default";
}

export function applyMode(mode) {
  document.documentElement.classList.toggle("dark", mode === "dark");
  localStorage.setItem(MODE_KEY, mode);
}

export function applyColorTheme(id) {
  if (id === "default") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", id);
  localStorage.setItem(COLOR_KEY, id);
}

// ---- Font size: html font-size in %, so everything sized in rem (Tailwind spacing, text, widths) scales together ----
export const FONT_SCALES = [
  { id: "sm", percent: 90, label: t("أصغر") },
  { id: "md", percent: 100, label: t("عادي") },
  { id: "lg", percent: 112.5, label: t("كبير") },
  { id: "xl", percent: 125, label: t("أكبر") },
  { id: "xxl", percent: 150, label: t("ضخم") },
];
const FONT_KEY = "fontScale";

function currentUserId() {
  try {
    return JSON.parse(localStorage.getItem("auth") || "null")?.userId ?? null;
  } catch {
    return null;
  }
}
// Saved per user on this browser (a shared PC keeps each user's own size); falls back to the last choice.
const fontKey = () => {
  const id = currentUserId();
  return id ? `${FONT_KEY}:${id}` : FONT_KEY;
};

export function getFontScale() {
  const saved = localStorage.getItem(fontKey()) || localStorage.getItem(FONT_KEY);
  return FONT_SCALES.some((f) => f.id === saved) ? saved : "md";
}

export function applyFontScale(id, persist = true) {
  const f = FONT_SCALES.find((x) => x.id === id) || FONT_SCALES[1];
  document.documentElement.style.fontSize = f.percent === 100 ? "" : `${f.percent}%`;
  document.documentElement.setAttribute("data-font-scale", f.id);
  if (persist) {
    localStorage.setItem(fontKey(), f.id);
    localStorage.setItem(FONT_KEY, f.id);
  }
}

export function initTheme() {
  applyFontScale(getFontScale(), false);
  applyMode(getMode());
  applyColorTheme(getColorTheme());
}
