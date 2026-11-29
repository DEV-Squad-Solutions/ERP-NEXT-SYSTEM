# API testing inventory

Generated 2026-11-29 from the running API's own metadata (ApiExplorer + [Authorize]) by `QA/Automated_Tests/gen_qa.py`.
**301 endpoints (method + route) in 59 controllers.** Test status comes only from tests that ran; see `API_TEST_RESULTS.md` for what is and is not proven.

Permissions: `[Admin,Accountant]` means the endpoint's [Authorize(Roles)] list. Several brackets joined by AND mean controller-level and action-level rules both apply.

## AccountMappings

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Get | GET | `/api/v1/AccountMappings` | [Admin,User,Accountant,Cashier] | query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |
| Replace | PUT | `/api/v1/AccountMappings` | [Admin,User,Accountant,Cashier] AND [Admin] | query: fiscalYearId:Int32; body: ReplaceAccountMappingsRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## AccountStatementMappings

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Get | GET | `/api/v1/AccountStatementMappings` | [Admin,User,Accountant,Cashier] | query: fiscalYearId:Int32, statementType:FinancialStatementType | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| Replace | PUT | `/api/v1/AccountStatementMappings` | [Admin,User,Accountant,Cashier] AND [Admin] | query: fiscalYearId:Int32, statementType:FinancialStatementType; body: ReplaceAccountStatementMappingsRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## AccountingReadiness

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Get | GET | `/api/v1/AccountingReadiness` | [Admin] AND [Admin,User,Accountant,Cashier] | query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:AccountingReadinessResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| Backfill | POST | `/api/v1/AccountingReadiness/backfill` | [Admin] AND [Admin,User,Accountant,Cashier] | query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:AccountingBackfillResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Accounts

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/Accounts` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, Search:String, AccountType:AccountType, NormalBalance:NormalBalance, ParentAccountId:Int32, IsPosting:Boolean, IsActive:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/Accounts` | [Admin,User,Accountant,Cashier] AND [Admin] | body: AccountRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:AccountResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetExpenseSelect | GET | `/api/v1/Accounts/expense-select` | [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| GetJournalSelect | GET | `/api/v1/Accounts/journal-select` | [Admin,User,Accountant,Cashier] | query: FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetSelect | GET | `/api/v1/Accounts/select` | [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| GetTree | GET | `/api/v1/Accounts/tree` | [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/Accounts/{id}` | [Admin,User,Accountant,Cashier] AND [Admin] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/Accounts/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:AccountResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/Accounts/{id}` | [Admin,User,Accountant,Cashier] AND [Admin] | path: id:Int32; body: AccountUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:AccountResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Ai

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Ask | POST | `/api/v1/Ai/ask` | [Admin] AND [Admin,User,Accountant,Cashier] | body: AiAskRequest | not annotated | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| ClearHistory | DELETE | `/api/v1/Ai/history` | [Admin] AND [Admin,User,Accountant,Cashier] | - | not annotated | role matrix: yes; 1/1 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| History | GET | `/api/v1/Ai/history` | [Admin] AND [Admin,User,Accountant,Cashier] | - | not annotated | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| DeleteHistoryItem | DELETE | `/api/v1/Ai/history/{id}` | [Admin] AND [Admin,User,Accountant,Cashier] | path: id:Int64 | not annotated | role matrix: yes; 2/4 probes pass, 2 observed; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Analytics

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Overview | GET | `/api/v1/Analytics/overview` | [Admin,Accountant] AND [Admin,User,Accountant,Cashier] | query: FromDate:DateOnly, ToDate:DateOnly, Top:Int32 | 200:AnalyticsOverview | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |

## Anomalies

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Get | GET | `/api/v1/Anomalies` | [Admin] AND [Admin,User,Accountant,Cashier] | - | not annotated | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |

## AuditLogs

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/AuditLogs` | [Admin] AND [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, UserId:String, Role:String, Action:String, EntityType:String, FromDate:DateTime, ToDate:DateTime, Search:String | not annotated | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| GetFilters | GET | `/api/v1/AuditLogs/filters` | [Admin] AND [Admin,User,Accountant,Cashier] | - | not annotated | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| GetRetention | GET | `/api/v1/AuditLogs/retention` | [Admin] AND [Admin,User,Accountant,Cashier] | - | not annotated | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| SetRetention | PUT | `/api/v1/AuditLogs/retention` | [Admin] AND [Admin,User,Accountant,Cashier] | body: AuditLogRetentionRequest | not annotated | role matrix: yes; 5/6 probes pass, 1 observed; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Auth

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| ChangePassword | POST | `/api/v1/Auth/change-password` | [Admin,User,Accountant,Cashier] | body: ChangePasswordRequest | 204:Void, 400:ApiErrorResponse, 401:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetCompanies | GET | `/api/v1/Auth/companies` | [Admin,User,Accountant,Cashier] | - | 200:IReadOnlyList`1, 401:ApiErrorResponse | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| ForgotPassword | POST | `/api/v1/Auth/forgot-password` | anonymous | body: ForgotPasswordRequest | 204:Void, 400:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Login | POST | `/api/v1/Auth/login` | anonymous | body: LoginRequest | 200:LoginResponse, 400:ApiErrorResponse, 401:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Logout | POST | `/api/v1/Auth/logout` | anonymous | body: RefreshTokenRequest | 204:Void, 400:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Refresh | POST | `/api/v1/Auth/refresh` | anonymous | body: RefreshTokenRequest | 200:TokenResponse, 400:ApiErrorResponse, 401:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| ResetPassword | POST | `/api/v1/Auth/reset-password` | anonymous | body: ResetPasswordRequest | 204:Void, 400:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| SelectCompany | POST | `/api/v1/Auth/select-company` | anonymous | body: SelectCompanyRequest | 200:TokenResponse, 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| SwitchCompany | POST | `/api/v1/Auth/switch-company` | [Admin,User,Accountant,Cashier] | body: SwitchCompanyRequest | 200:TokenResponse, 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## BusinessPartners

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/BusinessPartners` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, Search:String, Code:String, Name:String, TaxNumber:String, Currency:CurrencyCode, IsActive:Boolean, Special:Boolean, BalanceStatus:BalanceStatus | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/BusinessPartners` | [Admin,User,Accountant,Cashier] | body: BusinessPartnerRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:BusinessPartnerResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetItemReport | GET | `/api/v1/BusinessPartners/item-report` | [Admin,User,Accountant,Cashier] | query: BusinessPartnerId:Int32, ItemId:Int32, CountryId:Int32, Search:String, MovementType:InvoiceType, FromDate:DateOnly, ToDate:DateOnly | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PartnerItemReportResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| GetSelect | GET | `/api/v1/BusinessPartners/select` | [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/BusinessPartners/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/BusinessPartners/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:BusinessPartnerResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/BusinessPartners/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: BusinessPartnerRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:BusinessPartnerResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetContainerStore | GET | `/api/v1/BusinessPartners/{id}/container-store` | [Admin,User,Accountant,Cashier] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:BusinessPartnerContainerStoreResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |

## CashMovementTypes

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/CashMovementTypes` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, Search:String, Name:String, Direction:CashDirection, Classification:CashMovementClassification, ForPartner:Boolean, IsActive:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/CashMovementTypes` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: CashMovementTypeRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:CashMovementTypeResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetSelect | GET | `/api/v1/CashMovementTypes/select` | [Admin,User,Accountant,Cashier] | query: Direction:CashDirection, Classification:CashMovementClassification, ForPartner:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/CashMovementTypes/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/CashMovementTypes/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:CashMovementTypeResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/CashMovementTypes/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: CashMovementTypeUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:CashMovementTypeResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## CashVouchers

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/CashVouchers` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, Search:String, VoucherNumber:String, Direction:CashDirection, CashboxId:Int32, CashMovementTypeId:Int32, Classification:CashMovementClassification, PartyType:CashPartyType, EmployeeId:Int32, BusinessPartnerId:Int32, DriverId:Int32, DriverTripId:Int32, IsDraft:Boolean, FromDate:DateOnly, ToDate:DateOnly, AccountId:Int32, IncludeSubAccounts:Boolean, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/CashVouchers` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: CashVoucherRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:CashVoucherResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Bulk | POST | `/api/v1/CashVouchers/bulk` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: CashVoucherBulkRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:CashVoucherBulkResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetHandoverReport | GET | `/api/v1/CashVouchers/handover-report` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, CashboxId:Int32, FromDate:DateOnly, ToDate:DateOnly, Direction:CashDirection, Search:String, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:CashVoucherHandoverReportResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| GetPartySelect | GET | `/api/v1/CashVouchers/party-select` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:CashVoucherPartySelectResponse | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/CashVouchers/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/CashVouchers/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:CashVoucherResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/CashVouchers/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: CashVoucherUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:CashVoucherResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| UpdateDraft | PUT | `/api/v1/CashVouchers/{id}/draft` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: CashVoucherDraftUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:CashVoucherResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## CashboxPermissions

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetCurrent | GET | `/api/v1/CashboxPermissions/current` | [Admin,User,Accountant,Cashier] | - | 200:CashboxAccessScope, 403:ApiErrorResponse | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |

## CashboxRevaluations

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Get | GET | `/api/v1/CashboxRevaluations` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: cashboxId:Int32, fromDate:DateOnly, toDate:DateOnly, fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/CashboxRevaluations` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: CashboxRevaluationRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:CashboxRevaluationResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## CashboxTransfers

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/CashboxTransfers` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, Search:String, SourceCashboxId:Int32, DestinationCashboxId:Int32, FromDate:DateOnly, ToDate:DateOnly, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/CashboxTransfers` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: CashboxTransferRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:CashboxTransferResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Delete | DELETE | `/api/v1/CashboxTransfers/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/CashboxTransfers/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:CashboxTransferResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/CashboxTransfers/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: CashboxTransferUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:CashboxTransferResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Cashboxes

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/Cashboxes` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, Search:String, Code:String, Name:String, Currency:CurrencyCode, IsActive:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/Cashboxes` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: CashboxRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:CashboxResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetSelect | GET | `/api/v1/Cashboxes/select` | [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/Cashboxes/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/Cashboxes/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:CashboxResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 403 |
| Update | PUT | `/api/v1/Cashboxes/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: CashboxUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:CashboxResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Companies

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/Companies` | [Admin] AND [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, Search:String, Name:String, Address:String, CommercialRegister:String, TaxNumber:String, ManagerName:String | 200:PagedResponse`1, 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/Companies` | [Admin] AND [Admin,User,Accountant,Cashier] | body: CompanyRequest | 201:CompanyResponse, 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetSelect | GET | `/api/v1/Companies/select` | [Admin] AND [Admin,User,Accountant,Cashier] | - | 200:IReadOnlyList`1, 401:ApiErrorResponse, 403:ApiErrorResponse | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/Companies/{id}` | [Admin] AND [Admin,User,Accountant,Cashier] | path: id:Int32 | 204:Void, 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/Companies/{id}` | [Admin] AND [Admin,User,Accountant,Cashier] | path: id:Int32 | 200:CompanyResponse, 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Update | PUT | `/api/v1/Companies/{id}` | [Admin] AND [Admin,User,Accountant,Cashier] | path: id:Int32; body: CompanyUpdateRequest | 200:CompanyResponse, 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## ContainerMovements

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Create | POST | `/api/v1/ContainerMovements` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: ContainerMovementRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:ContainerMovementResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Delete | DELETE | `/api/v1/ContainerMovements/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; query: rowVersion:Byte[] | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Update | PUT | `/api/v1/ContainerMovements/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: ContainerMovementUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ContainerMovementResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Containers

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/Containers` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, Search:String, Code:String, Name:String, IsActive:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/Containers` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | body: ContainerRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:ContainerResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetSelect | GET | `/api/v1/Containers/select` | [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/Containers/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/Containers/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ContainerResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/Containers/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | path: id:Int32; body: ContainerRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ContainerResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Countries

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/Countries` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, Search:String, Code:String, Name:String, EnglishName:String, IsActive:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/Countries` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | body: CountryRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:CountryResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetSelect | GET | `/api/v1/Countries/select` | [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/Countries/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/Countries/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:CountryResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Update | PUT | `/api/v1/Countries/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | path: id:Int32; body: CountryRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:CountryResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Currencies

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetSelect | GET | `/api/v1/Currencies/select` | [Admin,User,Accountant,Cashier] | - | 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |

## Dashboard

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Get | GET | `/api/v1/Dashboard` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: FromDate:DateOnly, ToDate:DateOnly | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:DashboardResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |

## DriverOpeningBalances

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/DriverOpeningBalances` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, fiscalYearId:Int32, driverId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 404:ApiErrorResponse, 409:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/DriverOpeningBalances` | [Admin,User,Accountant,Cashier] AND [Admin] | body: DriverOpeningBalanceRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 404:ApiErrorResponse, 409:ApiErrorResponse, 201:DriverOpeningBalanceResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Delete | DELETE | `/api/v1/DriverOpeningBalances/{id}` | [Admin,User,Accountant,Cashier] AND [Admin] | path: id:Int32; query: rowVersion:String | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 404:ApiErrorResponse, 409:ApiErrorResponse, 204:Void | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/DriverOpeningBalances/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 404:ApiErrorResponse, 409:ApiErrorResponse, 200:DriverOpeningBalanceResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/DriverOpeningBalances/{id}` | [Admin,User,Accountant,Cashier] AND [Admin] | path: id:Int32; body: DriverOpeningBalanceUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 404:ApiErrorResponse, 409:ApiErrorResponse, 200:DriverOpeningBalanceResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## DriverTrips

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Create | POST | `/api/v1/DriverTrips` | [Admin,User,Accountant,Cashier] AND [Admin] | body: DriverTripRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 404:ApiErrorResponse, 409:ApiErrorResponse, 201:DriverTripCostResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| UpdateCosts | PUT | `/api/v1/DriverTrips/bulk-costs` | [Admin,User,Accountant,Cashier] AND [Admin] | body: DriverTripBulkCostUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 404:ApiErrorResponse, 409:ApiErrorResponse, 200:DriverTripBulkCostUpdateResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetCostEntry | GET | `/api/v1/DriverTrips/cost-entry` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, Search:String, FromDate:DateOnly, ToDate:DateOnly, DriverId:Int32, InvoiceNumber:String, TripNumber:String, HasCost:Boolean, FiscalYearId:Int32, IsStandalone:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 404:ApiErrorResponse, 409:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/DriverTrips/{id}` | [Admin,User,Accountant,Cashier] AND [Admin] | path: id:Int32; query: rowVersion:String | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 404:ApiErrorResponse, 409:ApiErrorResponse, 204:Void | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/DriverTrips/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 404:ApiErrorResponse, 409:ApiErrorResponse, 200:DriverTripCostResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/DriverTrips/{id}` | [Admin,User,Accountant,Cashier] AND [Admin] | path: id:Int32; body: DriverTripUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 404:ApiErrorResponse, 409:ApiErrorResponse, 200:DriverTripCostResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Drivers

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/Drivers` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, Search:String, Code:String, Name:String, LicenseNumber:String, IsActive:Boolean, HasExpiredLicense:Boolean, LicenseExpiryFrom:DateOnly, LicenseExpiryTo:DateOnly | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/Drivers` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | body: DriverRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:DriverResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetSelect | GET | `/api/v1/Drivers/select` | [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/Drivers/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/Drivers/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:DriverResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/Drivers/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | path: id:Int32; body: DriverRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:DriverResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## EmployeeAttendances

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/EmployeeAttendances` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, EmployeeId:Int32, WorkDateFrom:DateOnly, WorkDateTo:DateOnly, Status:EmployeeAttendanceStatus, Search:String, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/EmployeeAttendances` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: EmployeeAttendanceRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:EmployeeAttendanceResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| DeleteBulk | DELETE | `/api/v1/EmployeeAttendances/bulk` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: BulkEmployeeAttendanceDeleteRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse | role matrix: yes; 1/1 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| CreateBulk | POST | `/api/v1/EmployeeAttendances/bulk` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: BulkEmployeeAttendanceRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:List`1, 404:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| UpdateBulk | PUT | `/api/v1/EmployeeAttendances/bulk` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: BulkEmployeeAttendanceUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:List`1, 404:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetReport | GET | `/api/v1/EmployeeAttendances/report` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: StartDate:DateOnly, EndDate:DateOnly, EmployeeId:Int32, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:EmployeeAttendanceReportResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetSelect | GET | `/api/v1/EmployeeAttendances/select` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/EmployeeAttendances/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/EmployeeAttendances/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:EmployeeAttendanceResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/EmployeeAttendances/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: EmployeeAttendanceUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:EmployeeAttendanceResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## EmployeeMovements

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/EmployeeMovements` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, EmployeeId:Int32, FromDate:DateOnly, ToDate:DateOnly, Type:EmployeeMovementType, Currency:CurrencyCode, Search:String, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/EmployeeMovements` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: EmployeeMovementRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:EmployeeMovementResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| CreateBulk | POST | `/api/v1/EmployeeMovements/bulk` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: BulkEmployeeMovementRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:List`1, 404:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetReport | GET | `/api/v1/EmployeeMovements/report` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: EmployeeId:Int32, FromDate:DateOnly, ToDate:DateOnly, Type:EmployeeMovementType, Currency:CurrencyCode, Search:String, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:EmployeeMovementReportResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/EmployeeMovements/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/EmployeeMovements/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:EmployeeMovementResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |

## EmployeeOpeningBalances

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/EmployeeOpeningBalances` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, DocumentNumber:String, EmployeeId:Int32, PayrollEntryId:Int32, Currency:CurrencyCode, BalanceType:EmployeeBalanceType, FromDate:DateOnly, ToDate:DateOnly, FiscalYearId:Int32, Search:String | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/EmployeeOpeningBalances` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: EmployeeOpeningBalanceRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:EmployeeOpeningBalanceResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Delete | DELETE | `/api/v1/EmployeeOpeningBalances/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/EmployeeOpeningBalances/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:EmployeeOpeningBalanceResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/EmployeeOpeningBalances/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: EmployeeOpeningBalanceUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:EmployeeOpeningBalanceResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Employees

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Create | POST | `/api/v1/Employees` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: EmployeeCreateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:EmployeeResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetAll | GET | `/api/v1/Employees/GetAll` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, Search:String, Name:String, Code:String, JobTitle:String, MinSalary:Decimal, MaxSalary:Decimal, EmployeeType:EmployeeType, IsActive:Boolean, PlaceName:String, WorkPlaceStatus:WorkPlaceStatus, BalanceStatus:BalanceStatus | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:EmployeePageResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| GetSelect | GET | `/api/v1/Employees/select` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: EmployeeType:EmployeeType, IsActive:Boolean, WorkPlaceStatus:WorkPlaceStatus | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/Employees/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/Employees/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:EmployeeResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/Employees/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: EmployeeUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:EmployeeResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## ExchangeRates

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/ExchangeRates` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, FiscalYearId:Int32, Currency:CurrencyCode, DateFrom:DateOnly, DateTo:DateOnly, Source:ExchangeRateSource, Search:String | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/ExchangeRates` | [Admin,User,Accountant,Cashier] AND [Admin] | body: ExchangeRateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:ExchangeRateResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Import | POST | `/api/v1/ExchangeRates/import` | [Admin,User,Accountant,Cashier] AND [Admin] | body: ExchangeRateImportRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ExchangeRateImportResponse, 404:ApiErrorResponse, 409:ApiErrorResponse, 502:ApiErrorResponse, 504:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| PreviewImport | POST | `/api/v1/ExchangeRates/import/preview` | [Admin,User,Accountant,Cashier] AND [Admin] | body: ExchangeRateImportRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ExchangeRateImportPreviewResponse, 404:ApiErrorResponse, 502:ApiErrorResponse, 504:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Resolve | GET | `/api/v1/ExchangeRates/resolve` | [Admin,User,Accountant,Cashier] | query: currency:CurrencyCode, date:DateOnly, fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ExchangeRateResolutionResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| Delete | DELETE | `/api/v1/ExchangeRates/{id}` | [Admin,User,Accountant,Cashier] AND [Admin] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/ExchangeRates/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ExchangeRateResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/ExchangeRates/{id}` | [Admin,User,Accountant,Cashier] AND [Admin] | path: id:Int32; body: ExchangeRateUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ExchangeRateResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## FinancialStatementLines

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/FinancialStatementLines` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, FiscalYearId:Int32, StatementType:FinancialStatementType, Search:String, ParentLineId:Int32, IsAssignable:Boolean, IsActive:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| Create | POST | `/api/v1/FinancialStatementLines` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: FinancialStatementLineRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:FinancialStatementLineResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetSelect | GET | `/api/v1/FinancialStatementLines/select` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: fiscalYearId:Int32, statementType:FinancialStatementType | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetTree | GET | `/api/v1/FinancialStatementLines/tree` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: fiscalYearId:Int32, statementType:FinancialStatementType | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| Delete | DELETE | `/api/v1/FinancialStatementLines/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/FinancialStatementLines/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:FinancialStatementLineResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/FinancialStatementLines/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: FinancialStatementLineUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:FinancialStatementLineResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## FiscalYears

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/FiscalYears` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, Search:String, Status:FiscalYearStatus, IsCurrent:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/FiscalYears` | [Admin,User,Accountant,Cashier] AND [Admin] | body: FiscalYearRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:FiscalYearResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetCurrent | GET | `/api/v1/FiscalYears/current` | [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:FiscalYearResponse, 404:ApiErrorResponse | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| GetSelect | GET | `/api/v1/FiscalYears/select` | [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/FiscalYears/{id}` | [Admin,User,Accountant,Cashier] AND [Admin] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/FiscalYears/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:FiscalYearResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/FiscalYears/{id}` | [Admin,User,Accountant,Cashier] AND [Admin] | path: id:Int32; body: FiscalYearUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:FiscalYearResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Close | POST | `/api/v1/FiscalYears/{id}/close` | [Admin,User,Accountant,Cashier] AND [Admin] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:FiscalYearResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Reopen | POST | `/api/v1/FiscalYears/{id}/reopen` | [Admin,User,Accountant,Cashier] AND [Admin] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:FiscalYearResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| SetCurrent | POST | `/api/v1/FiscalYears/{id}/set-current` | [Admin,User,Accountant,Cashier] AND [Admin] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:FiscalYearResponse, 404:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Forecasts

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Sales | GET | `/api/v1/Forecasts/sales` | [Admin] AND [Admin,User,Accountant,Cashier] | - | not annotated | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |

## InventoryCounts

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/InventoryCounts` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, DocumentNumber:String, StoreId:Int32, IsReconciled:Boolean, FromDate:DateOnly, ToDate:DateOnly, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/InventoryCounts` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: InventoryCountRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:InventoryCountResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Delete | DELETE | `/api/v1/InventoryCounts/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; query: rowVersion:Byte[] | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/InventoryCounts/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InventoryCountResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/InventoryCounts/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: InventoryCountUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InventoryCountResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Reconcile | POST | `/api/v1/InventoryCounts/{id}/reconcile` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: InventoryCountReconcileRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InventoryCountResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## InventoryReports

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetCostReport | GET | `/api/v1/InventoryReports/cost` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, StoreId:Int32, ItemId:Int32, FromDate:DateOnly, ToDate:DateOnly, MovementType:ItemMovementType, CostStatus:InventoryCostStatus, Search:String, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InventoryCostReportResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetStockReport | GET | `/api/v1/InventoryReports/stock` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, StoreId:Int32, AsOfDate:DateOnly, Search:String, ItemId:Int32, ItemUnitId:Int32, HasStock:Boolean, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InventoryStockReportResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |

## InvoiceItemPricing

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/InvoiceItemPricing` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, FiscalYearId:Int32, Search:String, InvoiceId:Int32, ItemId:Int32, InvoiceType:InvoiceType, FromDate:DateOnly, ToDate:DateOnly | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InvoiceItemPricingPagedResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| ReplaceExpenses | PUT | `/api/v1/InvoiceItemPricing/{itemId}/expenses` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: itemId:Int32; body: ReplaceItemPricingExpensesRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ItemPricingExpensesResponse, 404:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## InvoicePriceChanges

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Apply | POST | `/api/v1/InvoicePriceChanges/apply` | [Admin] AND [Admin,User,Accountant,Cashier] | body: InvoicePriceChangeApplyRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InvoicePriceChangeApplyResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Preview | POST | `/api/v1/InvoicePriceChanges/preview` | [Admin] AND [Admin,User,Accountant,Cashier] | body: InvoicePriceChangePreviewRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InvoicePriceChangePreviewResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## InvoiceReports

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAging | GET | `/api/v1/InvoiceReports/aging` | [Admin,User,Accountant,Cashier] | query: Kind:String, AsOfDate:DateOnly | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InvoiceAgingResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| GetSummary | GET | `/api/v1/InvoiceReports/summary` | [Admin,User,Accountant,Cashier] | query: FromDate:DateOnly, ToDate:DateOnly | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InvoiceSummaryResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |

## Invoices

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/Invoices` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, Search:String, InvoiceNumber:String, InvoiceType:InvoiceType, BusinessPartnerId:Int32, CountryId:Int32, StoreId:Int32, DriverId:Int32, PaymentTerm:PaymentTerm, PriceStatus:InvoicePriceStatus, FromDate:DateOnly, ToDate:DateOnly, ItemId:Int32, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InvoicePagedResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/Invoices` | [Admin,User,Accountant,Cashier] | body: InvoiceRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:InvoiceResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetItemBalance | GET | `/api/v1/Invoices/item-balance` | [Admin,User,Accountant,Cashier] | query: storeId:Int32, itemId:Int32, asOfDate:DateOnly, invoiceId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InvoiceItemBalanceResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetNumberingSettings | GET | `/api/v1/Invoices/numbering-settings` | [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InvoiceNumberingSettingsResponse | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| GetReturnSources | GET | `/api/v1/Invoices/return-sources` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, BusinessPartnerId:Int32, StoreId:Int32, ReturnType:InvoiceReturnType, AsOfDate:DateOnly, Search:String, CurrentReturnInvoiceId:Int32, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| Delete | DELETE | `/api/v1/Invoices/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; query: rowVersion:Byte[] | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/Invoices/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InvoiceResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/Invoices/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32; body: InvoiceUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InvoiceResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## ItemUnits

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/ItemUnits` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, Search:String, Name:String, IsActive:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/ItemUnits` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | body: ItemUnitRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:ItemUnitResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetSelect | GET | `/api/v1/ItemUnits/select` | [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/ItemUnits/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/ItemUnits/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ItemUnitResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/ItemUnits/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | path: id:Int32; body: ItemUnitRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ItemUnitResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Items

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/Items` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, Search:String, Code:String, Name:String, ItemUnitId:Int32, IsActive:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/Items` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | body: ItemRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:ItemResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetSelect | GET | `/api/v1/Items/select` | [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/Items/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/Items/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ItemResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/Items/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | path: id:Int32; body: ItemRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ItemResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## ItemsCategories

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/ItemsCategories` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, Search:String, Name:String, IsActive:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/ItemsCategories` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | body: ItemsCategoryRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:ItemsCategoryResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetSelect | GET | `/api/v1/ItemsCategories/select` | [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/ItemsCategories/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/ItemsCategories/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ItemsCategoryResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/ItemsCategories/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | path: id:Int32; body: ItemsCategoryUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ItemsCategoryResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## JournalEntries

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/JournalEntries` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, Search:String, FiscalYearId:Int32, EntryType:JournalEntryType, Status:JournalEntryStatus, FromDate:DateOnly, ToDate:DateOnly, SourceType:JournalEntrySourceType, SourceId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/JournalEntries` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: JournalEntryRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:JournalEntryResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Delete | DELETE | `/api/v1/JournalEntries/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; query: rowVersion:Byte[] | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/JournalEntries/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:JournalEntryResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/JournalEntries/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: JournalEntryUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:JournalEntryResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Kpis

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Get | GET | `/api/v1/Kpis` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: FromDate:DateOnly, ToDate:DateOnly | not annotated | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |

## MonetaryAccountRevaluations

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Get | GET | `/api/v1/MonetaryAccountRevaluations` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: accountId:Int32, partyType:JournalPartyType, partyId:Int32, fromDate:DateOnly, toDate:DateOnly, fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/MonetaryAccountRevaluations` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: MonetaryAccountRevaluationRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:MonetaryAccountRevaluationResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetOptions | GET | `/api/v1/MonetaryAccountRevaluations/options` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |

## PartnerOpeningBalances

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/PartnerOpeningBalances` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, DocumentNumber:String, BusinessPartnerId:Int32, Currency:CurrencyCode, BalanceType:PartnerBalanceType, FromDate:DateOnly, ToDate:DateOnly, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/PartnerOpeningBalances` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: PartnerOpeningBalanceRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:PartnerOpeningBalanceResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Delete | DELETE | `/api/v1/PartnerOpeningBalances/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/PartnerOpeningBalances/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PartnerOpeningBalanceResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/PartnerOpeningBalances/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: PartnerOpeningBalanceUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PartnerOpeningBalanceResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## PayrollEntries

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/PayrollEntries` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, EmployeeId:Int32, StartDate:DateOnly, EndDate:DateOnly, IsSalaryMoveToEmployeeAccount:Boolean, EmployeeType:EmployeeType, Search:String, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/PayrollEntries` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: PayrollEntryCreateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:PayrollEntryResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| DeleteBulk | DELETE | `/api/v1/PayrollEntries/bulk` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: BulkPayrollEntryDeleteRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 1/1 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| CreateBulk | POST | `/api/v1/PayrollEntries/bulk` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: BulkPayrollEntryCreateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:List`1, 404:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| UpdateBulk | PUT | `/api/v1/PayrollEntries/bulk` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: BulkPayrollEntryUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:List`1, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| MoveSalaryBulk | POST | `/api/v1/PayrollEntries/bulk/move-salary` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: BulkPayrollEntrySalaryPaymentRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:List`1, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetDashboard | GET | `/api/v1/PayrollEntries/dashboard` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: FromDate:DateOnly, ToDate:DateOnly, EmployeeId:Int32, EmployeeType:EmployeeType, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PayrollDashboardResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| MoveSalaryBulk | POST | `/api/v1/PayrollEntries/move-salary/bulk` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: BulkPayrollEntrySalaryPaymentRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:List`1, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| CreateOutCompany | POST | `/api/v1/PayrollEntries/out-company` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: OutCompanyPayrollEntryRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:PayrollEntryResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| CreateOutCompanyBulk | POST | `/api/v1/PayrollEntries/out-company/bulk` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: BulkOutCompanyPayrollEntryRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:List`1, 404:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| UpdateOutCompanyBulk | PUT | `/api/v1/PayrollEntries/out-company/bulk` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: BulkOutCompanyPayrollEntryUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:List`1, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| UpdateOutCompany | PUT | `/api/v1/PayrollEntries/out-company/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: OutCompanyPayrollEntryUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PayrollEntryResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetReport | GET | `/api/v1/PayrollEntries/report` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: StartDate:DateOnly, EndDate:DateOnly, EmployeeId:Int32, IsMoved:Boolean, WorkPlaceStatus:WorkPlaceStatus, PlaceName:String, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PayrollReportResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| Delete | DELETE | `/api/v1/PayrollEntries/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/PayrollEntries/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PayrollEntryResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/PayrollEntries/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: PayrollEntryUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PayrollEntryResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| MoveSalary | POST | `/api/v1/PayrollEntries/{id}/move-salary` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: PayrollEntrySalaryPaymentRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PayrollEntryResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Recalculate | POST | `/api/v1/PayrollEntries/{id}/recalculate` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PayrollEntryResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## RegistrationRequests

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| List | GET | `/api/v1/RegistrationRequests` | [Admin] AND [Admin,User,Accountant,Cashier] | query: status:String | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Submit | POST | `/api/v1/RegistrationRequests` | anonymous | body: RegistrationRequestCreate | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 202:Void | role matrix: yes; 5/5 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Approve | POST | `/api/v1/RegistrationRequests/{id}/approve` | [Admin] AND [Admin,User,Accountant,Cashier] | path: id:Guid; body: RegistrationApproveRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Reject | POST | `/api/v1/RegistrationRequests/{id}/reject` | [Admin] AND [Admin,User,Accountant,Cashier] | path: id:Guid; body: RegistrationRejectRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## ScreenAccess

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetMine | GET | `/api/v1/ScreenAccess/me` | [Admin,User,Accountant,Cashier] | - | 200:ScreenAccessResponse | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| GetForUser | GET | `/api/v1/ScreenAccess/users/{userId}` | [Admin,User,Accountant,Cashier] AND [Admin] | path: userId:Guid | 200:ScreenAccessResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |
| SetForUser | PUT | `/api/v1/ScreenAccess/users/{userId}` | [Admin,User,Accountant,Cashier] AND [Admin] | path: userId:Guid; body: ScreenAccessRequest | 200:ScreenAccessResponse, 400:ApiErrorResponse, 404:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Setup

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Initialize | POST | `/api/v1/Setup/initialize` | anonymous | body: SetupInitializeRequest | 200:SetupInitializeResponse, 400:ApiErrorResponse, 403:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetStatus | GET | `/api/v1/Setup/status` | anonymous | - | 200:SetupStatusResponse | role matrix: yes; 1/1 probes pass; valid GET as Admin: 200 |

## Statements

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetCashFlow | GET | `/api/v1/Statements/cash-flow` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: FromDate:DateOnly, ToDate:DateOnly, FiscalYearId:Int32, ViewMode:TrialBalanceViewMode, AdjustmentView:TrialBalanceAdjustmentView, IncludeUnmapped:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:FinancialStatementReportResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetCashboxStatement | GET | `/api/v1/Statements/cashbox` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, CashboxId:Int32, Search:String, FromDate:DateOnly, ToDate:DateOnly, Direction:CashDirection, CashMovementTypeId:Int32, Classification:CashMovementClassification, PartyType:CashPartyType, BusinessPartnerId:Int32, DriverId:Int32, DriverTripId:Int32, VoucherNumber:String, EmployeeId:Int32, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:CashboxStatementResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetContainerStoreStatement | GET | `/api/v1/Statements/container-store` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | query: PageNumber:Int32, PageSize:Int32, BusinessPartnerId:Int32, Search:String, FromDate:DateOnly, ToDate:DateOnly, ContainerId:Int32, InvoiceType:InvoiceType, InvoiceNumber:String, Direction:ContainerMovementDirection, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ContainerStoreStatementResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetDriverStatement | GET | `/api/v1/Statements/driver` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | query: PageNumber:Int32, PageSize:Int32, DriverId:Int32, Search:String, FromDate:DateOnly, ToDate:DateOnly, Direction:CashDirection, CashMovementTypeId:Int32, Classification:CashMovementClassification, DriverTripId:Int32, InvoiceNumber:String, TransactionsWithoutTrip:Boolean, HasCost:Boolean, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:DriverStatementResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetEmployeeStatement | GET | `/api/v1/Statements/employee` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, EmployeeId:Int32, Search:String, FromDate:DateOnly, ToDate:DateOnly, SourceType:EmployeeStatementSourceType, MovementType:EmployeeMovementType, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:EmployeeStatementResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetEmployeeAccountSummary | GET | `/api/v1/Statements/employee/{employeeId}/account` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: employeeId:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:EmployeeAccountSummaryResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| GetEmployeeBalance | GET | `/api/v1/Statements/employee/{employeeId}/balance` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: employeeId:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:EmployeeAccountBalanceResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| GetExpenseStatement | GET | `/api/v1/Statements/expenses` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: FromDate:DateOnly, ToDate:DateOnly, ViewMode:OperationalTrialBalanceViewMode, Category:OperationalTrialBalanceCategory, IncludeZeroBalances:Boolean, AccountId:Int32, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:OperationalTrialBalanceResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetFinancialPosition | GET | `/api/v1/Statements/financial-position` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: FromDate:DateOnly, ToDate:DateOnly, FiscalYearId:Int32, ViewMode:TrialBalanceViewMode, AdjustmentView:TrialBalanceAdjustmentView, IncludeUnmapped:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:FinancialStatementReportResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetIncomeStatement | GET | `/api/v1/Statements/income-statement` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: FromDate:DateOnly, ToDate:DateOnly, FiscalYearId:Int32, ViewMode:TrialBalanceViewMode, AdjustmentView:TrialBalanceAdjustmentView, IncludeUnmapped:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:FinancialStatementReportResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetOperationalTrialBalance | GET | `/api/v1/Statements/operational-trial-balance` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: FromDate:DateOnly, ToDate:DateOnly, ViewMode:OperationalTrialBalanceViewMode, Category:OperationalTrialBalanceCategory, IncludeZeroBalances:Boolean, AccountId:Int32, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:OperationalTrialBalanceResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetPartnerStatement | GET | `/api/v1/Statements/partner` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | query: PageNumber:Int32, PageSize:Int32, BusinessPartnerId:Int32, Search:String, FromDate:DateOnly, ToDate:DateOnly, SourceType:PartnerStatementSourceType, MovementType:BusinessPartnerMovementType, CashMovementTypeId:Int32, Classification:CashMovementClassification, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PartnerStatementResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetInvoiceProfitability | GET | `/api/v1/Statements/profitability/invoices` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, IncludeReturns:Boolean, FromDate:DateOnly, ToDate:DateOnly, BusinessPartnerId:Int32, StoreId:Int32, ItemId:Int32, ItemsCategoryId:Int32, Search:String, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InvoiceProfitabilityListResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| GetInvoiceProfitabilityDetails | GET | `/api/v1/Statements/profitability/invoices/{invoiceId}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: invoiceId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:InvoiceProfitabilityResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |
| GetItemProfitability | GET | `/api/v1/Statements/profitability/items` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, IncludeReturns:Boolean, FromDate:DateOnly, ToDate:DateOnly, BusinessPartnerId:Int32, StoreId:Int32, ItemId:Int32, ItemsCategoryId:Int32, Search:String, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:ItemProfitabilityListResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| GetTrialBalance | GET | `/api/v1/Statements/trial-balance` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: FromDate:DateOnly, ToDate:DateOnly, FiscalYearId:Int32, ViewMode:TrialBalanceViewMode, AdjustmentView:TrialBalanceAdjustmentView, IncludeZeroBalances:Boolean, IncludeUnclassified:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:TrialBalanceResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetEmployeeStatement | GET | `/api/v1/dashboard/payroll/employees/statement` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | query: PageNumber:Int32, PageSize:Int32, EmployeeId:Int32, Search:String, FromDate:DateOnly, ToDate:DateOnly, SourceType:EmployeeStatementSourceType, MovementType:EmployeeMovementType, FiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:EmployeeStatementResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |

## StockAdjustments

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/StockAdjustments` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, FiscalYearId:Int32, DocumentNumber:String, StoreId:Int32, Direction:StockAdjustmentDirection, FromDate:DateOnly, ToDate:DateOnly | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/StockAdjustments` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: StockAdjustmentRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:StockAdjustmentResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Delete | DELETE | `/api/v1/StockAdjustments/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/StockAdjustments/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:StockAdjustmentResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/StockAdjustments/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: StockAdjustmentUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:StockAdjustmentResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## StockOpeningBalances

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/StockOpeningBalances` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, FiscalYearId:Int32, DocumentNumber:String, StoreId:Int32, FromDate:DateOnly, ToDate:DateOnly | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/StockOpeningBalances` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: StockOpeningBalanceRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:StockOpeningBalanceResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Delete | DELETE | `/api/v1/StockOpeningBalances/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/StockOpeningBalances/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:StockOpeningBalanceResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/StockOpeningBalances/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: StockOpeningBalanceUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:StockOpeningBalanceResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## StockTransfers

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/StockTransfers` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, FiscalYearId:Int32, Search:String, SourceStoreId:Int32, DestinationStoreId:Int32, ItemId:Int32, FromDate:DateOnly, ToDate:DateOnly | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/StockTransfers` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | body: StockTransferRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:StockTransferResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| Delete | DELETE | `/api/v1/StockTransfers/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/StockTransfers/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32; query: fiscalYearId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:StockTransferResponse, 404:ApiErrorResponse | role matrix: yes; 8/8 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/StockTransfers/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,Accountant] | path: id:Int32; body: StockTransferUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:StockTransferResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## StoreContainers

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/StoreContainers` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, StoreId:Int32, ContainerId:Int32, BusinessPartnerId:Int32, IsActive:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| GetSelect | GET | `/api/v1/StoreContainers/select` | [Admin,User,Accountant,Cashier] | query: storeId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| Upsert | PUT | `/api/v1/StoreContainers/upsert` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | body: StoreContainerUpsertRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetWorkspace | GET | `/api/v1/StoreContainers/workspace` | [Admin,User,Accountant,Cashier] | query: storeId:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:StoreContainerWorkspaceResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| GetById | GET | `/api/v1/StoreContainers/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:StoreContainerResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |

## Stores

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/Stores` | [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, Search:String, Code:String, Name:String, BusinessPartnerId:Int32, IsContainerStore:Boolean, IsActive:Boolean | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/Stores` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | body: StoreRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:StoreResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetContainerSelect | GET | `/api/v1/Stores/container-select` | [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| GetSelect | GET | `/api/v1/Stores/select` | [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/Stores/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/Stores/{id}` | [Admin,User,Accountant,Cashier] | path: id:Int32 | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:StoreResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |
| Update | PUT | `/api/v1/Stores/{id}` | [Admin,User,Accountant,Cashier] AND [Admin,User,Accountant] | path: id:Int32; body: StoreRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:StoreResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Theme

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Get | GET | `/api/v1/Theme` | [Admin,User,Accountant,Cashier] | - | 200:ThemeResponse | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| SetCompanyDefault | PUT | `/api/v1/Theme/company` | [Admin,User,Accountant,Cashier] AND [Admin] | body: ThemeRequest | 200:ThemeResponse, 400:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| SetMine | PUT | `/api/v1/Theme/me` | [Admin,User,Accountant,Cashier] | body: ThemeRequest | 200:ThemeResponse, 400:ApiErrorResponse | role matrix: yes; 5/6 probes pass, 1 observed; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## UserCashboxPermissions

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| Get | GET | `/api/v1/Users/{userId}/cashbox-permissions` | [Admin] AND [Admin,User,Accountant,Cashier] | path: userId:Guid | 403:ApiErrorResponse, 404:ApiErrorResponse, 200:UserCashboxPermissionsResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 404 |
| Replace | PUT | `/api/v1/Users/{userId}/cashbox-permissions` | [Admin] AND [Admin,User,Accountant,Cashier] | path: userId:Guid; body: UserCashboxPermissionsRequest | 403:ApiErrorResponse, 404:ApiErrorResponse, 200:UserCashboxPermissionsResponse, 400:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |

## Users

| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |
|---|---|---|---|---|---|---|
| GetAll | GET | `/api/v1/Users` | [Admin] AND [Admin,User,Accountant,Cashier] | query: PageNumber:Int32, PageSize:Int32, Search:String, UserName:String, Email:String, FirstName:String, LastName:String | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:PagedResponse`1 | role matrix: yes; 5/5 probes pass; valid GET as Admin: 200 |
| Create | POST | `/api/v1/Users` | [Admin] AND [Admin,User,Accountant,Cashier] | body: UserCreateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 201:UserResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 6/6 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetRoles | GET | `/api/v1/Users/roles` | [Admin] AND [Admin,User,Accountant,Cashier] | - | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:IReadOnlyList`1 | role matrix: yes; 2/2 probes pass; valid GET as Admin: 200 |
| Delete | DELETE | `/api/v1/Users/{id}` | [Admin] AND [Admin,User,Accountant,Cashier] | path: id:Guid | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 204:Void, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 4/4 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| GetById | GET | `/api/v1/Users/{id}` | [Admin] AND [Admin,User,Accountant,Cashier] | path: id:Guid | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:UserResponse, 404:ApiErrorResponse | role matrix: yes; 5/5 probes pass; valid GET as Admin: 400 |
| Update | PUT | `/api/v1/Users/{id}` | [Admin] AND [Admin,User,Accountant,Cashier] | path: id:Guid; body: UserUpdateRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:UserResponse, 404:ApiErrorResponse, 409:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
| AssignCompanies | PUT | `/api/v1/Users/{id}/companies` | [Admin] AND [Admin,User,Accountant,Cashier] | path: id:Guid; body: UserCompaniesRequest | 400:ApiErrorResponse, 401:ApiErrorResponse, 403:ApiErrorResponse, 200:UserResponse, 404:ApiErrorResponse | role matrix: yes; 9/9 probes pass; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests) |
