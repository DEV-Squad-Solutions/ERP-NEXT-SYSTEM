import { useEffect } from "react";

// جداول بكلاس "cards-on-phone" بتتحول لكروت على الموبايل (CSS في index.css).
// هنا بس بنكتب اسم العمود (من الـ thead) على كل خلية عشان يظهر جنب القيمة.
//
// الهيدر ممكن يكون أكتر من صف (عناوين مجمعة: "الكمية" فوق "وارد/صادر")، وخلية
// ممكن تمتد على أكتر من صف أو عمود. بنحسب لكل عمود كل العناوين اللي بتغطيه من
// فوق لتحت ونلزقهم، فيطلع اسم مفيد زي "الكمية وارد" بدل "وارد" لوحده.
const buildColumnLabels = (headRows) => {
  const rows = [];
  headRows.forEach((tr, rowIndex) => {
    let col = 0;
    [...tr.children].forEach((cell) => {
      if (!rows[rowIndex]) rows[rowIndex] = [];
      while (rows[rowIndex][col] !== undefined) col += 1;
      const colSpan = Number(cell.getAttribute("colspan") || 1);
      const rowSpan = Number(cell.getAttribute("rowspan") || 1);
      const text = (cell.textContent || "").replace(/\s+/g, " ").trim();
      for (let r = rowIndex; r < rowIndex + rowSpan; r += 1) {
        if (!rows[r]) rows[r] = [];
        for (let c = col; c < col + colSpan; c += 1) rows[r][c] = text;
      }
      col += colSpan;
    });
  });

  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const labels = [];
  for (let c = 0; c < width; c += 1) {
    const parts = [];
    rows.forEach((row) => {
      const text = row[c];
      if (text && !parts.includes(text)) parts.push(text);
    });
    labels.push(parts.join(" "));
  }
  return labels;
};

const labelTable = (table) => {
  const headRows = [...table.querySelectorAll("thead tr")];
  if (!headRows.length) return;
  const labels = buildColumnLabels(headRows);
  table.querySelectorAll("tbody tr, tfoot tr").forEach((tr) => {
    let col = 0;
    [...tr.children].forEach((td) => {
      const span = Number(td.getAttribute("colspan") || 1);
      if (span === 1 && !td.hasAttribute("data-label") && labels[col]) {
        td.setAttribute("data-label", labels[col]);
      }
      if (span > 1) td.setAttribute("data-wide", "1");
      col += span;
    });
  });
};

export default function TableCardsLabeler() {
  useEffect(() => {
    let raf = 0;
    const run = () => {
      raf = 0;
      document.querySelectorAll("table.cards-on-phone").forEach(labelTable);
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(run);
    };
    const obs = new MutationObserver(schedule);
    obs.observe(document.body, { childList: true, subtree: true });
    schedule();
    return () => {
      obs.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return null;
}
