import { t, getDir } from "../../../i18n";

/**
 * The developer line that closes every printed document.
 *
 * It lives inside the print target, so it is part of the printed page and never
 * part of the app shell: a document carries its title, its data and this footer.
 */
export default function PrintDevFooter() {
  return (
    <div
      data-print-dev-footer=""
      dir={getDir()}
      style={{
        marginTop: "14px",
        paddingTop: "6px",
        borderTop: "1px solid #C9D3CD",
        display: "flex",
        justifyContent: "space-between",
        fontSize: "9px",
        color: "#6F7C75",
      }}
    >
      <span>{t("تم التطوير بواسطة DevSquad Solutions")}</span>
      <span>devsquad.solutions</span>
    </div>
  );
}
