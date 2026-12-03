// Replaces zod's built-in English messages with the app's own (Arabic or English through t()).
// Messages written explicitly in a schema still win. This only covers the ones nobody wrote.
import { z } from "zod";
import { t } from "../i18n/index.js";

export function zodMessage(iss) {
  switch (iss.code) {
    case "invalid_type":
      return iss.input === undefined || iss.input === null ? t("هذا الحقل مطلوب") : t("أدخل قيمة صحيحة");
    case "too_big":
      return iss.origin === "string"
        ? t("يجب ألا يتجاوز {max} حرفًا", { max: iss.maximum })
        : t("القيمة كبيرة جدًا");
    case "too_small":
      if (iss.origin === "string" && Number(iss.minimum) <= 1) return t("هذا الحقل مطلوب");
      if (iss.origin === "number" && Number(iss.minimum) === 0) return t("القيمة لا يمكن أن تكون سالبة");
      return t("القيمة صغيرة جدًا");
    case "invalid_format":
      return iss.format === "email" ? t("بريد إلكتروني غير صحيح") : t("أدخل قيمة صحيحة");
    default:
      return undefined;
  }
}

z.config({ customError: zodMessage });
