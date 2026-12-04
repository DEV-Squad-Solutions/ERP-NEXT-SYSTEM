/**
 * Print-output harness.
 *
 * Renders one real print template with fixed data, runs the real print hook,
 * and captures the print iframe's document so the check script can print it to
 * PDF and assert the page box, the page count, the repeated table header, the
 * RTL text and the absence of app chrome.
 *
 * ?t=store | payroll
 */
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";

import "../src/index.css";
import { useStorePrint } from "../src/shared/hooks/useStorePrint";
import { usePayrollListPrint } from "../src/shared/hooks/usePayrollListPrint";
import StorePrintTemplate from "../src/shared/components/print/StorePrintTemplate";
import PayrollListPrintTemplate from "../src/shared/components/print/PayrollListPrintTemplate";

const company = { companyId: 1, name: "شركة الاختبار", nameEn: "Test Co" };
const store = configureStore({
  reducer: { auth: () => ({ selectedCompany: company }) },
});

const sampleStore = {
  name: "المخزن الرئيسي",
  code: "ST-001",
  type: "Main",
  isActive: true,
  address: "القاهرة - مدينة نصر",
  createdOn: "2025-01-12T00:00:00",
  description: "مخزن تجريبي لاختبار الطباعة",
};

const payrollRows = Array.from({ length: 45 }, (_, i) => ({
  employeeName: `موظف رقم ${i + 1}`,
  employeeCode: `EMP-${1000 + i}`,
  employeeType: "Monthly",
  workLocationName: "الفرع الرئيسي",
  month: 11,
  year: 2026,
  bonus: 500,
  deduction: 120,
  grossSalary: 12000 + i * 100,
  netSalary: 12380 + i * 100,
  isSalaryMoveToEmployeeAccount: i % 3 === 0,
}));

function useCapture(setReport) {
  useEffect(() => {
    const timer = setInterval(() => {
      const iframe = document.getElementById("printWindow");
      const doc = iframe?.contentDocument;
      if (!doc?.body || doc.body.innerHTML.length < 40) return;

      const styles = [...doc.head.querySelectorAll("style")].map((s) => s.textContent || "");
      setReport({
        found: true,
        pageRule: styles.filter((s) => s.includes("size:")).join(" ").match(/@page[^}]*size:[^}]*}/)?.[0] || "",
        docHtml: "<!doctype html>" + doc.documentElement.outerHTML,
      });
    }, 15);

    return () => clearInterval(timer);
  }, [setReport]);
}

function Harness({ kind, setReport }) {
  const storePrint = useStorePrint();
  const payrollPrint = usePayrollListPrint({ title: "تقرير المرتبات" });
  const [fired, setFired] = useState(false);

  useCapture(setReport);

  useEffect(() => {
    if (fired) return undefined;
    const timer = setTimeout(() => {
      setFired(true);
      if (kind === "store") storePrint.printStore(sampleStore);
      else payrollPrint.printList();
    }, 400);
    return () => clearTimeout(timer);
  }, [fired, kind]);

  if (kind === "store") {
    return (
      <div style={{ display: "none" }}>
        <div ref={storePrint.printRef}>
          {storePrint.storeToPrint ? (
            <StorePrintTemplate store={storePrint.storeToPrint} stats={{ itemsCount: 1240, totalValue: 987654.32 }} />
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "none" }}>
      <div ref={payrollPrint.printRef}>
        <PayrollListPrintTemplate rows={payrollRows} filters={{}} />
      </div>
    </div>
  );
}

function App() {
  const kind = new URLSearchParams(location.search).get("t") || "store";
  const [report, setReport] = useState({ found: false });

  useEffect(() => {
    document.getElementById("result").textContent = JSON.stringify({
      found: report.found,
      pageRule: report.pageRule,
    });

    if (report.docHtml) {
      let holder = document.getElementById("printdoc");
      if (!holder) {
        holder = document.createElement("script");
        holder.type = "text/plain";
        holder.id = "printdoc";
        document.body.appendChild(holder);
      }
      holder.textContent = report.docHtml;
    }
  }, [report]);

  return (
    <Provider store={store}>
      <Harness kind={kind} setReport={setReport} />
    </Provider>
  );
}

createRoot(document.getElementById("root")).render(<App />);
