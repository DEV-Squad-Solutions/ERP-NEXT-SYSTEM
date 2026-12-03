import { t } from "../i18n/index.js";
import { makeRules } from "./formRulesCore.js";

export { LIMITS, parseDecimal, normalizeNumberText, toNum, applyChecks } from "./formRulesCore.js";
// Ready-made rules bound to the active language: rules.text(...), rules.amount(...), rules.zod.text(...)
export const rules = makeRules(t);
export default rules;
