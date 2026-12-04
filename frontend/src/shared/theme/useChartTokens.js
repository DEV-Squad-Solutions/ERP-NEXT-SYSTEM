/**
 * Chart colours that follow the active theme.
 *
 * The charts used to paint themselves with fixed hex values (a dark green brand
 * colour and a light grey grid), so on a dark background or under any of the
 * colour themes the lines and grid kept the old palette and some of it vanished.
 *
 * Every value here is read from the CSS custom properties the theme system
 * already sets on <html>, so a chart is repainted with the same brand colour as
 * the rest of the screen, in light and dark alike.
 */
import { useEffect, useState } from "react";

const FALLBACK = {
  primary: "rgb(30 78 140)",
  primarySoft: "rgb(75 113 163)",
  accent: "rgb(197 138 26)",
  gold: "rgb(154 108 20)",
  goldSoft: "rgb(209 161 72)",
  success: "rgb(5 150 105)",
  danger: "rgb(192 57 43)",
  muted: "rgb(154 166 160)",
  grid: "rgba(27, 42, 64, 0.10)",
  axis: "#6F7C75",
  surface: "#ffffff",
  border: "rgba(27, 42, 64, 0.12)",
  text: "#1b2a40",
  dark: false,
};

function tokenStyle() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return FALLBACK;
  }

  const root = document.documentElement;
  const style = getComputedStyle(root);
  const triple = (name, fallback) => {
    const value = style.getPropertyValue(name).trim();
    return value ? `rgb(${value})` : fallback;
  };
  const dark = root.classList.contains("dark");

  return {
    primary: triple("--c-primary-500", FALLBACK.primary),
    primarySoft: triple("--c-primary-400", FALLBACK.primarySoft),
    accent: triple("--c-accent", FALLBACK.accent),
    gold: triple("--c-gold-500", FALLBACK.gold),
    goldSoft: triple("--c-gold-400", FALLBACK.goldSoft),
    success: triple("--c-success", FALLBACK.success),
    danger: triple("--c-danger", FALLBACK.danger),
    muted: triple("--c-muted", FALLBACK.muted),
    grid: dark ? "rgba(255, 255, 255, 0.12)" : "rgba(27, 42, 64, 0.10)",
    axis: dark ? "#9fb1c7" : "#6F7C75",
    surface: dark ? "rgb(16 27 42)" : "#ffffff",
    border: dark ? "rgba(255, 255, 255, 0.14)" : "rgba(27, 42, 64, 0.12)",
    text: dark ? "#e5eaf1" : "#1b2a40",
    dark,
  };
}

function sameTokens(a, b) {
  return Object.keys(b).every((key) => a[key] === b[key]);
}

/** Current theme's chart colours; repaints when the mode or colour theme changes. */
export default function useChartTokens() {
  const [tokens, setTokens] = useState(tokenStyle);

  useEffect(() => {
    const refresh = () => {
      const next = tokenStyle();
      setTokens((current) => (sameTokens(current, next) ? current : next));
    };

    refresh();

    const observer = new MutationObserver(refresh);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });
    window.addEventListener("themechange", refresh);

    return () => {
      observer.disconnect();
      window.removeEventListener("themechange", refresh);
    };
  }, []);

  return tokens;
}
