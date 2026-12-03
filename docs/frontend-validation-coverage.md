# Frontend validation coverage

Goal: every form checks the same rules as the backend FluentValidation validators before submit, shows a message in the UI language (Arabic or English), and keeps submit disabled while invalid.

Shared code: `frontend/src/lib/formRulesCore.js` (pure rules and LIMITS pinned to the backend), `formRules.js` (bound to `t`), `formValidators.js` (validators for controlled forms), `shared/hooks/useFormValidation.js`.

## Checked and fixed
- 23 react-hook-form + zod forms: `mode: "onChange"`, submit disabled until valid, max lengths, trimmed required names, amount/quantity/rate scale limits, date and range checks (currency, employee movement, move salary, employee, party, cashbox and transfers, cash voucher edit, stock transfer and adjustment, attendance, fiscal year, account, unit, container, quick add item/company/user, cash movement type).
- 11 controlled forms: cash voucher quick, expense quick, driver opening balance, driver trip, quick add driver, partner opening balance, employee opening balance, store, quick exchange rate, container movement, invoice line expenses.
- Auth: change password, reset password, registration request, forgot password (8 to 128 chars, confirmation match, email format and length).
- Payroll entry, bulk move salary, exchange rate import (date not more than 7 days ahead), stock opening balance (document number length), setup page (first admin, first company, add company, add admin: required, lengths, password, disabled submit).
- Edit invoice (notes, discount and paid not above totals, price and quantity scale, max 100 lines), bulk payroll (bonus/deduction/overtime >= 0, max 1000 employees), edit profile (lengths, email, disabled submit), attendance quick entry and taking page (notes 500, work location 200).
- Zod messages nobody wrote used to appear in raw English (for example 'Too big: expected string...'). `src/lib/zodLocale.js` now maps them to the app dictionary (Arabic or English), and fiscal year, cashbox, employee, party and stock adjustment schemas got explicit messages.
- Item categories inline add (name 200, notes 1000).
- Create invoice: invoice number 100, notes 1000, discount and paid not above totals, price and quantity scale, max 100 lines. (It already validated required fields, duplicates, due date, rate and cashbox.)
- Journal entry: description 500, line description 300 (it already checked balance, 2 lines, accounts).

## Real gaps found
Missing max lengths nearly everywhere; whitespace-only names accepted; no scale limits on amounts, quantities and rates; opening exchange rate accepted 0; pricing expense amount accepted 0; driver license number optional in the UI but required by the API; cash movement type limits stricter than the API; no disabled submit while invalid.

## Remaining screens (slice 4)
- Backup settings: monthly day 1 to 31, keep-count 1 to 5000, 6-hourly count 1 to 20000, 6-hourly days 1 to 3650 (same as the API), save disabled while invalid.
- PartnerSetupWizard: name 200, address 500, container name 200, description 1000, with Arabic and English messages. It validates on submit and shows errors under the fields. The wizard still requires 2 characters for partner and store names while the API accepts 1; left as is (business rule).
- DeleteCompanyPermanentlyModal: already disabled until the company name is typed, nothing to add.
- AccountMappingsPage: only selects with a dirty-state save button, no free-text input.
- CompanyDetailsModal: read-only.
- ItemForm is unused.
Payroll entry, bulk move salary, rate import, edit invoice, bulk payroll and attendance validate on submit (toast with the first error), not with a disabled button.

## Testing
- Pure rules and validators: `npm test` (42 passing, includes English dictionary coverage).
- `vite build` and `oxlint`: 0 errors.
- Real browser (headless Chrome via a temporary harness, scripts in frontend/browser-tests): driver, store, change password, registration request, unit, quick add company and fiscal year forms. Confirmed: submit starts disabled, stays disabled for whitespace names, too-long values, short password, password mismatch and bad email, becomes enabled when valid, and messages show in Arabic. Setup page and currency modal only checked for initial state (they need API data).
- Not run in a browser: the other forms. Forms that fill selects from API data (for example currency, cash voucher, expense) could not be filled without the backend.
