import { useSelector } from "react-redux";
import { formatDate as sharedFormatDate } from "../../../lib/date.js";

import { t, getDir, getLocale } from "../../../i18n";

const fmt = (value) =>
  Number(value || 0).toLocaleString(getLocale(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return sharedFormatDate(date);
};

// Movement type labels, mirrored from the payroll constants so the document
// reads correctly wherever it is printed from.
const MOVEMENT_LABELS = {
  Debit: t("مدين"),
  Credit: t("دائن"),
  Advance: t("سلفة"),
  Deduction: t("خصم"),
  Bonus: t("مكافأة"),
  Withdrawal: t("سحب"),
};

const cell = {
  padding: "5px 6px",
  borderBottom: "1px solid #E3E8E5",
  textAlign: "start",
  verticalAlign: "top",
};

const head = {
  ...cell,
  background: "#F4F7F5",
  borderBottom: "1px solid #C9D3CD",
  fontWeight: 700,
  fontSize: "10px",
  color: "#0C4A3E",
};

const sectionTitle = {
  fontSize: "12px",
  fontWeight: 700,
  color: "#0C4A3E",
  borderBottom: "1.5px solid #0C4A3E",
  paddingBottom: "3px",
  margin: "0 0 6px",
};

const emptyLine = {
  fontSize: "10px",
  color: "#6F7C75",
  padding: "6px 0",
  margin: 0,
};

function Field({ label, value }) {
  return (
    <div style={{ display: "flex", gap: "6px", padding: "3px 0" }}>
      <span style={{ color: "#6F7C75", minWidth: "110px" }}>{label}</span>
      <span style={{ fontWeight: 600 }}>{value || "—"}</span>
    </div>
  );
}

/**
 * Employee profile print document.
 *
 * Holds only the employee's own data: no app header, no tabs, no navigation,
 * no cards. The page box comes from printService, so nothing here declares a
 * size or a margin.
 *
 * @param {{
 *   employee: Object,
 *   attendanceRows?: Array,
 *   movementRows?: Array,
 *   sections?: {basic?: boolean, attendance?: boolean, movements?: boolean},
 * }} props
 */
export default function EmployeeProfilePrintTemplate({
  employee,
  attendanceRows = [],
  movementRows = [],
  sections = { basic: true, attendance: true, movements: true },
}) {
  const company = useSelector((state) => state.auth.selectedCompany);

  if (!employee) return null;

  const showBasic = sections.basic !== false;
  const showAttendance = sections.attendance !== false;
  const showMovements = sections.movements !== false;

  const today = formatDate(new Date());

  return (
    <div
      dir={getDir()}
      style={{
        width: "100%",
        padding: 0,
        fontFamily: "'Cairo', 'Tajawal', sans-serif",
        color: "#0A2540",
        fontSize: "11px",
        boxSizing: "border-box",
        background: "#fff",
      }}
    >
      {/* HEADER */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          borderBottom: "2px solid #0C4A3E",
          paddingBottom: "8px",
          marginBottom: "12px",
        }}
      >
        <div>
          <h1 style={{ fontSize: "16px", fontWeight: 700, margin: 0 }}>
            {company?.name || "—"}
          </h1>
          <p style={{ fontSize: "10px", color: "#6F7C75", margin: "3px 0 0" }}>
            {t("ملف موظف")}
          </p>
        </div>
        <div style={{ textAlign: "end", fontSize: "10px", color: "#6F7C75" }}>
          <div style={{ fontWeight: 700, color: "#0A2540", fontSize: "12px" }}>
            {employee.name || "—"}
          </div>
          <div style={{ fontFamily: "monospace" }}>{employee.code || "—"}</div>
          <div style={{ marginTop: "2px" }}>
            {t("تاريخ الطباعة")}: {today}
          </div>
        </div>
      </div>

      {/* BASIC DATA */}
      {showBasic && (
        <section style={{ marginBottom: "14px" }}>
          <h2 style={sectionTitle}>{t("البيانات الأساسية")}</h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              columnGap: "18px",
            }}
          >
            <Field label={t("الوظيفة")} value={employee.jobTitle} />
            <Field label={t("رقم الهاتف")} value={employee.phoneNumber} />
            <Field label={t("البريد الإلكتروني")} value={employee.email} />
            <Field label={t("العنوان")} value={employee.address} />
            <Field
              label={t("نوع الأجر")}
              value={
                employee.employeeType === "Daily" ? t("يومي") : t("شهري")
              }
            />
            <Field label={t("الراتب الأساسي")} value={fmt(employee.salary)} />
            <Field
              label={t("أيام العمل المطلوبة بالشهر")}
              value={employee.requiredWorkingDaysPerMonth}
            />
            <Field
              label={t("آخر يوم استحقاق مرتب")}
              value={formatDate(employee.lastDayOfReceivingSalary)}
            />
            <Field
              label={t("الحالة")}
              value={employee.isActive ? t("نشط") : t("غير نشط")}
            />
          </div>
        </section>
      )}

      {/* ATTENDANCE */}
      {showAttendance && (
        <section style={{ marginBottom: "14px" }}>
          <h2 style={sectionTitle}>{t("الحضور")}</h2>
          {attendanceRows.length === 0 ? (
            <p style={emptyLine}>{t("لا يوجد سجل حضور")}</p>
          ) : (
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "10px",
              }}
            >
              <thead>
                <tr>
                  <th style={head}>{t("التاريخ")}</th>
                  <th style={head}>{t("الحضور")}</th>
                  <th style={head}>{t("الانصراف")}</th>
                  <th style={head}>{t("الحالة")}</th>
                </tr>
              </thead>
              <tbody>
                {attendanceRows.map((row) => (
                  <tr key={row.id}>
                    <td style={cell}>{formatDate(row.workDate)}</td>
                    <td style={cell}>{row.checkIn || "—"}</td>
                    <td style={cell}>{row.checkOut || "—"}</td>
                    <td style={cell}>{row.status || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {/* MOVEMENTS */}
      {showMovements && (
        <section>
          <h2 style={sectionTitle}>{t("الحركات (سلف، خصومات، مكافآت، سحوبات)")}</h2>
          {movementRows.length === 0 ? (
            <p style={emptyLine}>{t("لا توجد حركات")}</p>
          ) : (
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "10px",
              }}
            >
              <thead>
                <tr>
                  <th style={head}>{t("التاريخ")}</th>
                  <th style={head}>{t("النوع")}</th>
                  <th style={head}>{t("مدين")}</th>
                  <th style={head}>{t("دائن")}</th>
                  <th style={head}>{t("العملة")}</th>
                  <th style={head}>{t("رقم السند")}</th>
                  <th style={head}>{t("ملاحظات")}</th>
                </tr>
              </thead>
              <tbody>
                {movementRows.map((row) => (
                  <tr key={row.id}>
                    <td style={cell}>{formatDate(row.movementDate)}</td>
                    <td style={cell}>
                      {MOVEMENT_LABELS[row.type] || row.type || "—"}
                    </td>
                    <td style={cell}>{row.debit > 0 ? fmt(row.debit) : "—"}</td>
                    <td style={cell}>
                      {row.credit > 0 ? fmt(row.credit) : "—"}
                    </td>
                    <td style={cell}>{row.currency || "—"}</td>
                    <td style={cell}>{row.cashVoucherNumber || "—"}</td>
                    <td style={cell}>{row.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}
