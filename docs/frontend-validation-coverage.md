# Frontend validation coverage

Goal: every form checks the same rules as the backend FluentValidation validators before submit, shows a message in the UI language (Arabic or English), and keeps submit disabled while invalid.

Shared code: `frontend/src/lib/formRulesCore.js` (pure rules and LIMITS pinned to the backend), `formRules.js` (bound to `t`), `formValidators.js` (validators for controlled forms), `shared/hooks/useFormValidation.js`.

## Checked and fixed
- 23 react-hook-form + zod forms: `mode: "onChange"`, submit disabled until valid, max lengths, trimmed required names, amount/quantity/rate scale limits, date and range checks (currency, employee movement, move salary, employee, party, cashbox and transfers, cash voucher edit, stock transfer and adjustment, attendance, fiscal year, account, unit, container, quick add item/company/user, cash movement type).
- 11 controlled forms: cash voucher quick, expense quick, driver opening balance, driver trip, quick add driver, partner opening balance, employee opening balance, store, quick exchange rate, container movement, invoice line expenses.
- Auth: change password, reset password, registration request, forgot password (8 to 128 chars, confirmation match, email format and length).
- Payroll entry, bulk move salary, exchange rate import (date not more than 7 days ahead), stock opening balance (document number length), setup page (first admin, first company, add company, add admin: required, lengths, password, disabled submit).
- Item categories inline add (name 200, notes 1000).
- Create invoice: invoice number 100, notes 1000, discount and paid not above totals, price and quantity scale, max 100 lines. (It already validated required fields, duplicates, due date, rate and cashbox.)
- Journal entry: description 500, line description 300 (it already checked balance, 2 lines, accounts).

## Real gaps found
Missing max lengths nearly everywhere; whitespace-only names accepted; no scale limits on amounts, quantities and rates; opening exchange rate accepted 0; pricing expense amount accepted 0; driver license number optional in the UI but required by the API; cash movement type limits stricter than the API; no disabled submit while invalid.

## Not audited yet (backend still enforces them)
BulkCreatePayrollEntriesPage, AttendanceQuickEntry, AttendanceTakingPage, EditInvoiceForm and InvoiceEditPage, EditProfilePage, PartnerSetupWizard, AccountMappings, BackupsPage settings, company edit, DeleteCompany. ItemForm is unused. Payroll entry, bulk move salary and rate import validate on submit (toast with the first error), not with a disabled button.

## Testing
Pure rules and validators: `npm test` (38 passing, includes English dictionary coverage of the messages). `vite build` and `oxlint` are clean (0 errors). The forms themselves were not exercised in a browser or jsdom, so the runtime behavior of `isValid` gating on forms that use `setValue` is untested. Known cosmetic issue: PartnerOpeningBalanceModal may show a duplicate error line.
