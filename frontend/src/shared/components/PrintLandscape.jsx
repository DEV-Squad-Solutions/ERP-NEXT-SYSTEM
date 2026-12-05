import { useEffect } from "react";

/**
 * Print this screen on landscape paper.
 *
 * The wide list tables (journal entries, sales) need more width than a portrait
 * page gives them, so their right-hand columns were cut off on paper. `@page`
 * cannot be scoped by a selector, so the rule is added while the screen is
 * mounted and removed on the way out. It only affects print output.
 */
export default function PrintLandscape() {
  useEffect(() => {
    const style = document.createElement("style");
    style.setAttribute("media", "print");
    style.textContent = "@page { size: A4 landscape; }";
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  return null;
}
