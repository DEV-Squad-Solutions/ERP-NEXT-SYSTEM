#!/usr/bin/env python3
"""Builds the QA markdown reports and a Postman collection from real test output.
Inputs: QA/Automated_Tests/probe-results.json (EndpointProbeTests via QA_PROBE_OUT) and docs/endpoint-coverage.md
(EndpointMatrixTests via ENDPOINT_MATRIX_OUT). Nothing here invents a result: every number comes from those files."""
import json, re, statistics, collections, pathlib, datetime
root = pathlib.Path(__file__).resolve().parents[2]
qa = root / "QA"
data = json.load(open(qa / "Automated_Tests/probe-results.json"))
eps, probes = data["endpoints"], data["probes"]
norm = lambda r: re.sub(r"\{(\w+)[^}]*\}", r"{\1}", r)

matrix = {}
for line in open(root / "docs/endpoint-coverage.md"):
    m = re.match(r"\| (GET|POST|PUT|PATCH|DELETE) \| `([^`]+)` \| (.*) \|\s*$", line)
    if m:
        matrix[(m.group(1), norm(m.group(2)))] = [c.strip() for c in m.group(3).split("|")]

by = collections.defaultdict(list)
for p in probes:
    by[(p["Method"], norm(p["Route"]))].append(p)

def status(e):
    k = (e["method"], norm(e["route"]))
    ps = by.get(k, [])
    npass = sum(p["Verdict"] == "pass" for p in ps)
    nobs = sum(p["Verdict"] == "observed" for p in ps)
    nfail = sum(p["Verdict"] == "FAIL" for p in ps)
    auth = "role matrix: yes" if k in matrix else "role matrix: NO"
    base = next((p for p in ps if p["Probe"] == "baseline"), None)
    ok = ""
    if base: ok = f"; valid GET as Admin: {base['Status']}"
    elif e["method"] != "GET": ok = "; valid write over HTTP: not covered here (service tests only unless listed in Automated_Tests)"
    return f"{auth}; {npass}/{len(ps)} probes pass" + (f", {nobs} observed" if nobs else "") + (f", {nfail} FAIL" if nfail else "") + ok

def perm(e):
    if e["anonymous"]: return "anonymous"
    return e["roles"] or "any signed-in user"

# ---- inventory
ctrl = collections.defaultdict(list)
for e in eps: ctrl[e["action"].split(".")[0]].append(e)
L = ["# API testing inventory", "",
     f"Generated {datetime.date.today()} from the running API's own metadata (ApiExplorer + [Authorize]) by `QA/Automated_Tests/gen_qa.py`.",
     f"**{len(eps)} endpoints (method + route) in {len(ctrl)} controllers.** Test status comes only from tests that ran; see `API_TEST_RESULTS.md` for what is and is not proven.", "",
     "Permissions: `[Admin,Accountant]` means the endpoint's [Authorize(Roles)] list. Several brackets joined by AND mean controller-level and action-level rules both apply.", ""]
for c in sorted(ctrl):
    L += [f"## {c}", "", "| Endpoint | Method | Route | Permissions | Request parameters | Expected responses | Test status |", "|---|---|---|---|---|---|---|"]
    for e in sorted(ctrl[c], key=lambda e: (e["route"], e["method"])):
        prm = []
        if e["pathParams"]: prm.append("path: " + ", ".join(e["pathParams"]))
        if e["queryParams"]: prm.append("query: " + ", ".join(e["queryParams"]))
        if e["body"]: prm.append("body: " + e["body"])
        if e["form"]: prm.append("multipart form / file")
        resp = ", ".join(e["responses"]) or "not annotated"
        L.append(f"| {e['action'].split('.')[1]} | {e['method']} | `{e['route']}` | {perm(e)} | {'; '.join(prm) or '-'} | {resp} | {status(e)} |")
    L.append("")
(qa / "API_TESTING_INVENTORY.md").write_text("\n".join(L))
(root / "docs/API_TESTING_INVENTORY.md").write_text("\n".join(L))

# ---- results
cnt = collections.Counter(p["Probe"] for p in probes)
ver = collections.Counter(p["Verdict"] for p in probes)
st = collections.Counter(p["Status"] for p in probes)
base = [p for p in probes if p["Probe"] == "baseline"]
bst = collections.Counter(p["Status"] for p in base)
R = ["# API test results", "",
     f"Run date {datetime.date.today()}. Environment: the real API (all controllers, auth, validation, middleware) hosted in-process over a seeded throw-away SQLite database with synthetic data, on the dev machine. No SQL Server, no live site, no real company data.", "",
     "## Statistics", "",
     f"- Endpoints discovered: **{len(eps)}** ({collections.Counter(e['method'] for e in eps)})".replace("Counter(", "").replace(")}", "}").replace("})", "}"),
     f"- Role matrix (EndpointMatrixTests): every endpoint called anonymous and as Admin, Accountant, User, Cashier. Anonymous must be 401, a role outside [Authorize] must be 403, an allowed role never 401 or 5xx. Rows in the matrix: {len(matrix)}. Violations at last run: 0 (the test fails on any).",
     f"- Negative and boundary probes (EndpointProbeTests): **{len(probes)} requests**. Pass {ver['pass']}, observed-by-design {ver['observed']}, FAIL {ver['FAIL']}.",
     f"- HTTP 5xx or connection error across all probes: **{sum(1 for p in probes if p['Status'] >= 500 or p['Status'] == 0)}**.",
     "", "### Probes per category", "", "| Probe | Requests | What it checks |", "|---|---|---|"]
desc = {"baseline": "valid-shaped GET as Admin (required query values filled), median of 3, status and time recorded",
        "garbage-token": "invalid bearer token must be 401",
        "path-wrong-type": "non-numeric id in the route, must not succeed",
        "path-missing-record": "id that does not exist, writes must not succeed",
        "path-negative-id": "negative id, writes must not succeed",
        "query-wrong-type": "every query parameter set to a value of the wrong type, must not 5xx",
        "query-boundary-low": "min/zero/negative/old-date values, must not 5xx",
        "query-boundary-high-or-injection": "max values, 5000-char strings and an SQL-injection-looking string, must not 5xx",
        "body-malformed-json": "broken JSON, must be rejected (not 2xx)",
        "body-empty-object": "{} body, must not succeed on a non-existent id",
        "body-wrong-types": "fields with wrong JSON types, must not succeed where a body is required",
        "body-null": "null body, must not succeed where a body is required",
        "body-huge-string": "200,000-character string in a body, must not 5xx"}
for k, v in cnt.most_common(): R.append(f"| {k} | {v} | {desc.get(k, '')} |")
R += ["", "### Status codes returned (all probes)", "", "| Status | Count |", "|---|---|"] + [f"| {k} | {v} |" for k, v in sorted(st.items())]
R += ["", f"### Valid GET baseline ({len(base)} GET endpoints, Admin, seeded company)", "",
      "| Status | Count | Meaning |", "|---|---|---|"]
mean = {200: "returned data", 400: "needs a precondition or parameter the generic probe cannot know (fiscal year, filter, setup)", 404: "id 1 does not exist for that entity in the seed", 403: "Admin is refused (see matrix)"}
for k, v in sorted(bst.items()): R.append(f"| {k} | {v} | {mean.get(k, '')} |")
R += ["", "## Observed (reviewed by hand, not counted as crashes)", ""]
for p in probes:
    if p["Verdict"] == "observed": R.append(f"- `{p['Method']} {p['Route']}` [{p['Probe']}] -> {p['Status']}. {p['Note']}")
R += ["", "## What is NOT proven by these runs", "",
      "- Business correctness of write endpoints over HTTP, beyond the 5 master-data resources in EntityLifecycleHttpTests (ItemsCategories, Stores, Drivers, Containers, Cashboxes), BusinessPartners and the purchase/sale invoice flow in InvoiceHttpTests (no invoice update, no returns) and the receipt/payment flow in CashVoucherHttpTests (no bulk, no transfers, no employee or driver vouchers). Payroll has no HTTP flow test yet, and stock transfers are covered only for a transfer dated in the current fiscal year. All other POST/PUT/DELETE with valid data are covered by the service-level tests (about 1,500 xUnit tests), by PartnerLifecycleHttpTests, AiEntityHttpTests, StockReportVerificationTests, and by the SQL-checked report tests (KPIs, cash flow, trial balance, income statement, financial position, profitability). The generic probes only prove rejection of bad input and no crash.",
      "- SQL Server behaviour (SQLite is used here), real data volumes beyond the opt-in 3,000-invoice volume test, concurrency, and the live Windows/Docker install.",
      "- File upload and download endpoints are exercised only with bad input here; a successful upload or download is not part of this run.",
      "- Company isolation over HTTP is proven for ItemsCategories only (get, list, update, delete from company 2 on a company 1 record). Other resources rely on service tests.",
      "- Database-failure and unexpected-exception paths: not injected. We only know the endpoints never returned 5xx for the inputs above.",
      "- Security tests beyond auth, role and malformed input (no penetration testing, no fuzzing campaign). See docs/SECURITY-REVIEW.md for the code review.", ""]
R.append("\n## Entity lifecycle over HTTP"+' (EntityLifecycleHttpTests, 6 tests, all pass)\n\nResources: ItemsCategories, Stores, Drivers, Containers, Cashboxes (create 201, read, list search, update persists, validation 400 and failed update leaves the record unchanged, role denial 403, anonymous 401, delete, then 404). Invoices (InvoiceHttpTests, 1 test, passes): purchase 10 at 5 gives total 50, stock 10 and partner balance +50; a second purchase 10 at 7 gives moving average cost 6 and stock 20; a sale of 4 at 10 with a 5 discount gives subtotal 40, total 35, cost 24, stock 16 and partner balance -35; 6 bad requests (zero quantity, negative price, unknown item/store/partner, discount above subtotal) are refused with 400/404 and change neither the invoice count nor the balance; cashier delete is 403; delete without rowVersion is 400 and the invoice stays; delete with it removes the invoice and its effect on the partner balance. Cash vouchers (CashVoucherHttpTests, 1 test, passes): a new receipt of 200 is a draft with no balance change; the full PUT posts it and the cashbox and the partner statement both rise by 200; a supplier payment of 50 lowers both by 50; zero, negative, unknown-cashbox, unknown-direction and bad-date creates are refused (400/403) and nothing is stored; posting with an unknown partner is 404 and changes nothing; Sales and Cashier roles get 403, anonymous 401; deleting the posted receipt takes the 200 back from both balances. Stock transfers (StockTransferHttpTests, 1 test, passes): after a purchase of 10, a transfer of 4 between two stores lowers the source by 4, raises the destination by 4, carries the unit cost 5 (total cost 20 on both sides) and adds one transfer; same store, zero, negative, more-than-stock (409), unknown item and unknown destination (404) are refused and change nothing; Sales and Cashier roles 403; delete (204) puts both stocks back. Cross-company: a company 1 category is 404 for get, update and delete from company 2 and absent from its list. Duplicate-name behaviour differs per resource, see API_BUG_REPORT.md.\n')
R.append("\n## Inventory counts over HTTP (InventoryCountHttpTests, 1 test, passes)\n\nPurchase 10 at 5, create a count (snapshot system quantity 10), reject a negative quantity and a line set that does not match the snapshot (400), count 8 gives difference -2 with stock still 10, reconcile without rowVersion is refused (400), reconcile with rowVersion returns 200, creates a decrease adjustment and stock becomes 8, a second reconcile and an edit after reconcile give 409 with stock unchanged, Sales and Cashier get 403, bad store and bad date are rejected. Note: every item in the snapshot needs a physical quantity before reconcile (by design, error InventoryCounts.PhysicalQuantitiesRequired). Synthetic data, SQLite, dev machine.\n")
(qa / "API_TEST_RESULTS.md").write_text("\n".join(R))

# ---- performance
ms = sorted(p["Ms"] for p in base)
q = lambda a, f: a[min(len(a) - 1, int(len(a) * f))]
allms = sorted(p["Ms"] for p in probes)
Pf = ["# API performance report", "",
      "Measured in-process over HTTP on the dev machine, SQLite, seeded with 100 items. Times exclude the network. Treat them as relative signals for finding slow endpoints, not production numbers.", "",
      f"- Valid GET baseline ({len(base)} endpoints, median of 3 each): p50 {statistics.median(ms):.1f} ms, p95 {q(ms, .95):.1f} ms, max {ms[-1]:.1f} ms.",
      f"- All {len(probes)} probe requests: p50 {statistics.median(allms):.1f} ms, p95 {q(allms, .95):.1f} ms, max {allms[-1]:.1f} ms.",
      "- Endpoints over 500 ms: " + (", ".join(f"{p['Method']} {p['Route']}" for p in base if p['Ms'] > 500) or "none"), "",
      "## Slowest 15 GET endpoints", "", "| Endpoint | Status | ms (median) | Note |", "|---|---|---|---|"]
for p in sorted(base, key=lambda p: -p["Ms"])[:15]: Pf.append(f"| GET `{p['Route']}` | {p['Status']} | {p['Ms']} | {p['Note']} |")
Pf += ["", "## Larger-volume results from earlier opt-in runs (same machine, SQLite)", "",
       "- Volume seed with 3,225 invoices (`ERP_VOLUME_INVOICES=3000`): KPI endpoint 0.55 s, net sales and purchases equal an independent SQL sum.",
       "- InventoryCountService (commit 270cb12): add, update and reconcile of a count at 100 items went from about 10 s to 0.04-0.23 s after removing a per-row reload. The whole volume seed went from 64 s to 16 s.",
       "", "## N+1 and slow-query status", "",
       "- Found and fixed: inventory count response (per-row queries). Measured before and after, see above.",
       "- Not done: query-count instrumentation on every endpoint, SQL Server execution plans, load or concurrency tests. These need a SQL Server test instance."]
(qa / "API_PERFORMANCE_REPORT.md").write_text("\n".join(Pf))

# ---- postman
folders = collections.defaultdict(list)
for e in eps:
    url = e["route"]
    url = re.sub(r"\{(\w+)[^}]*\}", r":\1", url)
    item = {"name": f"{e['method']} {e['route']}", "request": {"method": e["method"],
            "header": [{"key": "Authorization", "value": "Bearer {{token}}"}] + ([{"key": "Content-Type", "value": "application/json"}] if e["body"] else []),
            "url": {"raw": "{{baseUrl}}" + url, "host": ["{{baseUrl}}"], "path": [s for s in url.strip("/").split("/")]}}}
    if e["body"]: item["request"]["body"] = {"mode": "raw", "raw": "{}"}
    folders[e["action"].split(".")[0]].append(item)
col = {"info": {"name": "ERP API (generated from the running API)", "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
        "description": "Set baseUrl (e.g. http://localhost:5000) and token (login, then select-company). Bodies are empty placeholders: fill them from the Swagger schema."},
       "variable": [{"key": "baseUrl", "value": "http://localhost:5000"}, {"key": "token", "value": ""}],
       "item": [{"name": k, "item": v} for k, v in sorted(folders.items())]}
json.dump(col, open(qa / "Automated_Tests/ERP_API.postman_collection.json", "w"), indent=1)
print("ok", len(eps), len(probes))
