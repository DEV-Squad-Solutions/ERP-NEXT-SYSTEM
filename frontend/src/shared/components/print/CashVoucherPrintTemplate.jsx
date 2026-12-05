import { useSelector } from "react-redux";

import { seededName } from "../../../i18n";
import { formatDate } from "../../../lib/date.js";

import { t } from "../../../i18n";
import { getDir, getLocale } from "../../../i18n";

const fmt = (value) =>
  Number(value || 0).toLocaleString(getLocale(), { maximumFractionDigits: 2 });

function partyLabel(voucher) {
  switch (voucher.partyType) {
    case "Partner":
      return voucher.businessPartnerName;
    case "Driver":
      return voucher.driverName;
    case "Employee":
      return voucher.employeeName;
    case "Account":
      return voucher.accountName;
    case "Other":
      return voucher.externalPartyName;
    default:
      return null;
  }
}

function Line({ label, value }) {
  if (value === undefined || value === null || value === "") return null;
  return (
    <div style={{ display: "flex", gap: "8px", padding: "3px 0" }}>
      <span style={{ color: "#6F7C75", minWidth: "78px" }}>{label}</span>
      <span style={{ fontWeight: 600 }}>{value}</span>
    </div>
  );
}

/**
 * The paper a cashier hands over: one receipt or payment voucher on its own
 * sheet, with the figure big enough to read at a glance and two signature lines.
 * Everything comes from the voucher the list already holds.
 */
export default function CashVoucherPrintTemplate({ voucher }) {
  const company = useSelector((state) => state.auth.selectedCompany);
  if (!voucher) return null;

  const isReceipt = voucher.direction === "Receipt";
  const title = isReceipt ? t("سند قبض") : t("سند صرف");
  const party = partyLabel(voucher);

  return (
    <div
      dir={getDir()}
      style={{
        width: "100%",
        padding: 0,
        boxSizing: "border-box",
        fontFamily: "Cairo, Tajawal, sans-serif",
        color: "#0A2540",
        fontSize: "12px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          borderBottom: "2px solid #0C4A3E",
          paddingBottom: "10px",
          marginBottom: "14px",
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>
            {company?.name || company?.companyName || ""}
          </h1>
          {company?.address && (
            <p style={{ margin: "2px 0 0", fontSize: "11px", color: "#6F7C75" }}>
              {company.address}
            </p>
          )}
          {company?.phone && (
            <p style={{ margin: "2px 0 0", fontSize: "11px", color: "#6F7C75" }}>
              {company.phone}
            </p>
          )}
        </div>
        <div style={{ textAlign: "left" }}>
          <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 700 }}>{title}</h2>
          <p style={{ margin: "4px 0 0", fontSize: "12px" }}>
            {t("رقم السند:")} <strong>{voucher.voucherNumber}</strong>
          </p>
          <p style={{ margin: "2px 0 0", fontSize: "11px", color: "#6F7C75" }}>
            {formatDate(new Date(voucher.voucherDate))}
          </p>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "14px",
          marginBottom: "14px",
        }}
      >
        <div
          style={{
            border: "1px solid #E2E7E4",
            borderRadius: "8px",
            padding: "10px",
          }}
        >
          <p style={{ fontWeight: 700, margin: "0 0 6px" }}>
            {isReceipt ? t("استلمنا من") : t("صُرف إلى")}
          </p>
          <p style={{ margin: 0, fontWeight: 600 }}>{party || "—"}</p>
        </div>
        <div
          style={{
            border: "1px solid #E2E7E4",
            borderRadius: "8px",
            padding: "10px",
          }}
        >
          <Line label={t("الخزينة")} value={voucher.cashboxName} />
          <Line
            label={t("نوع الحركة")}
            value={seededName(voucher.cashMovementTypeName)}
          />
          <Line label={t("المرجع")} value={voucher.referenceNumber} />
        </div>
      </div>

      <div
        style={{
          border: "1px solid #0C4A3E",
          borderRadius: "8px",
          padding: "10px 12px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "14px",
        }}
      >
        <span style={{ fontWeight: 700 }}>{t("المبلغ")}</span>
        <span
          style={{
            fontWeight: 700,
            fontSize: "18px",
            fontVariantNumeric: "tabular-nums",
            whiteSpace: "nowrap",
          }}
        >
          {fmt(voucher.amount)} {voucher.currency}
        </span>
      </div>

      <div style={{ marginBottom: "12px" }}>
        <Line label={t("البيان")} value={voucher.description} />
        {voucher.baseCurrency && voucher.baseCurrency !== voucher.currency && (
          <>
            <Line label={t("سعر الصرف")} value={voucher.exchangeRate} />
            <Line
              label={t("بالعملة الأساسية")}
              value={`${fmt(voucher.baseAmount)} ${voucher.baseCurrency}`}
            />
          </>
        )}
        {voucher.invoiceNumber && (
          <Line label={t("فاتورة مرتبطة")} value={voucher.invoiceNumber} />
        )}
        <Line label={t("ملاحظات")} value={voucher.notes} />
        <Line
          label={t("الحالة")}
          value={voucher.isDraft ? t("مسودة") : t("معتمد")}
        />
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: "40px",
          marginTop: "34px",
        }}
      >
        <div
          style={{
            flex: 1,
            borderTop: "1px solid #0A2540",
            paddingTop: "6px",
            textAlign: "center",
          }}
        >
          {t("توقيع المستلم")}
        </div>
        <div
          style={{
            flex: 1,
            borderTop: "1px solid #0A2540",
            paddingTop: "6px",
            textAlign: "center",
          }}
        >
          {t("توقيع أمين الخزنة")}
        </div>
      </div>
    </div>
  );
}
