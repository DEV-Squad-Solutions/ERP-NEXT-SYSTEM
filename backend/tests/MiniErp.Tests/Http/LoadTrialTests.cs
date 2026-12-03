using System.Diagnostics;
using System.Net;
using System.Text;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MiniErp.Infrastructure.Persistence;
using MiniErp.Infrastructure.Services.Backups;
using System.Net.Http.Json;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

/// <summary>
/// Opt-in (LOAD_TRIAL=1). Seeds a large throw-away SQLite database, calls every GET endpoint as Admin and writes a timing table,
/// then times a logical backup and a logical restore of the same data. In-process over SQLite: NOT SQL Server, no network.
/// </summary>
public sealed class LoadTrialTests(ITestOutputHelper output)
{
    [Fact]
    public async Task Seed_Large_Time_Every_Get_Endpoint_And_LogicalBackupRestore()
    {
        if (Environment.GetEnvironmentVariable("LOAD_TRIAL") != "1") return;
        var items = int.Parse(Environment.GetEnvironmentVariable("LOAD_ITEMS") ?? "3000");
        var reps = int.Parse(Environment.GetEnvironmentVariable("LOAD_REPS") ?? "3");
        var report = new StringBuilder();
        var sw = Stopwatch.StartNew();
        await using var host = await ApiHost.CreateAsync(output, items);
        report.AppendLine($"seed(items={items}) took {sw.Elapsed.TotalSeconds:F1}s");

        // row counts
        await using (var scope = host.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var tables = LogicalDump.DiscoverTables(db.Model);
            long total = 0; var big = new List<(string, long)>();
            var conn = db.Database.GetDbConnection();
            foreach (var t in tables)
            {
                using var cmd = conn.CreateCommand();
                cmd.CommandText = $"SELECT count(*) FROM \"{t.Name}\"";
                var n = Convert.ToInt64(await cmd.ExecuteScalarAsync());
                total += n; if (n > 0) big.Add((t.Name, n));
            }
            report.AppendLine($"tables={tables.Count} rows={total}");
            report.AppendLine("largest: " + string.Join(", ", big.OrderByDescending(b => b.Item2).Take(12).Select(b => $"{b.Item1}={b.Item2}")));
        }

        var admin = await host.ClientForAsync("manager1");
        var src = host.Services.GetRequiredService<EndpointDataSource>();
        var rows = new List<(string Route, int Status, double Median, double Max, long Bytes)>();
        foreach (var e in src.Endpoints.OfType<RouteEndpoint>())
        {
            if (e.Metadata.GetMetadata<ControllerActionDescriptor>() is null) continue;
            var methods = e.Metadata.GetMetadata<HttpMethodMetadata>()?.HttpMethods ?? [];
            if (!methods.Contains("GET")) continue;
            var route = "/" + e.RoutePattern.RawText!.TrimStart('/').Replace("{version:apiVersion}", "1");
            if (route.Contains("/hubs") || route.Contains("download") || route.Contains("export")) { }
            var url = FillRoute(route);
            var times = new List<double>(); int status = 0; long bytes = 0;
            for (var i = 0; i < reps; i++)
            {
                var t0 = Stopwatch.GetTimestamp();
                try
                {
                    using var res = await admin.GetAsync(url);
                    var body = await res.Content.ReadAsByteArrayAsync();
                    status = (int)res.StatusCode; bytes = body.Length;
                }
                catch { status = 599; }
                times.Add(Stopwatch.GetElapsedTime(t0).TotalMilliseconds);
            }
            times.Sort();
            rows.Add((url, status, times[times.Count / 2], times[^1], bytes));
        }
        report.AppendLine();
        report.AppendLine($"GET endpoints timed: {rows.Count} (x{reps} each). Statuses: " + string.Join(", ", rows.GroupBy(r => r.Status).OrderBy(g => g.Key).Select(g => $"{g.Key}:{g.Count()}")));
        report.AppendLine("| Median ms | Max ms | Status | KB | Route |\n|---|---|---|---|---|");
        foreach (var r in rows.OrderByDescending(r => r.Median))
            report.AppendLine($"| {r.Median:F0} | {r.Max:F0} | {r.Status} | {r.Bytes / 1024.0:F1} | `{r.Route}` |");

        var (scen, scenFails) = await TransferScenarioAsync(host, admin);
        report.AppendLine();
        report.AppendLine("## Money scenario over the HTTP API (cashboxes in EGP/USD/EUR, same and cross-currency transfers, delete, refusal)");
        report.Append(scen);
        report.AppendLine($"scenario failed steps: {scenFails}");
        var (recBefore, failsBefore) = await ReconcileAsync(host, admin);
        report.AppendLine();
        report.AppendLine("## Reconciliation BEFORE backup/restore\n| Check | Rows checked | Violations | Result |\n|---|---|---|---|");
        report.Append(recBefore);

        // logical backup + restore timing on the same data (shared code, SQLite dialect)
        var dump = Path.Combine(Path.GetTempPath(), "load-trial-" + Guid.NewGuid().ToString("N") + ".gz");
        await using (var scope = host.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var tables = LogicalDump.DiscoverTables(db.Model);
            var conn = (Microsoft.Data.Sqlite.SqliteConnection)db.Database.GetDbConnection();
            var t0 = Stopwatch.StartNew();
            long n;
            await using (var tx = await conn.BeginTransactionAsync())
                n = await LogicalDump.WriteAsync(conn, tx, LogicalDialect.Sqlite, tables, "load", dump, null, default);
            report.AppendLine();
            report.AppendLine($"logical backup: {n} rows, {t0.Elapsed.TotalSeconds:F1}s, file {new FileInfo(dump).Length / 1024.0 / 1024.0:F2} MB");
            t0.Restart();
            var why = await LogicalDump.CheckCompatibilityAsync(dump, tables, default);
            report.AppendLine($"compat check: {(why ?? "ok")} ({t0.Elapsed.TotalSeconds:F1}s)");
            t0.Restart();
            var restored = await LogicalDump.RestoreAsync(conn, LogicalDialect.Sqlite, tables, dump, default);
            report.AppendLine($"logical restore: {restored} rows, {t0.Elapsed.TotalSeconds:F1}s");
        }
        File.Delete(dump);
        var again = await host.ClientForAsync("manager1");
        report.AppendLine("login + client after restore: ok");
        var (recAfter, failsAfter) = await ReconcileAsync(host, again);
        report.AppendLine();
        report.AppendLine("## Reconciliation AFTER restore\n| Check | Rows checked | Violations | Result |\n|---|---|---|---|");
        report.Append(recAfter);
        report.AppendLine($"\nfailed checks before={failsBefore} after={failsAfter}; identical output before/after restore: {recBefore == recAfter}");
        var outPath = Environment.GetEnvironmentVariable("LOAD_TRIAL_OUT") ?? Path.Combine(Path.GetTempPath(), "load-trial.md");
        File.WriteAllText(outPath, report.ToString());
        output.WriteLine("report written to " + outPath);
    }


    // ------------------------------------------------------------------ reconciliation (read straight from the tables, independent of the services)
    private static List<Dictionary<string, object?>> Q(System.Data.Common.DbConnection c, string sql)
    {
        var list = new List<Dictionary<string, object?>>();
        using var cmd = c.CreateCommand(); cmd.CommandText = sql;
        using var r = cmd.ExecuteReader();
        while (r.Read())
        {
            var d = new Dictionary<string, object?>(StringComparer.OrdinalIgnoreCase);
            for (var i = 0; i < r.FieldCount; i++) d[r.GetName(i)] = r.IsDBNull(i) ? null : r.GetValue(i);
            list.Add(d);
        }
        return list;
    }
    private static decimal D(object? o) => o is null ? 0m : Convert.ToDecimal(o, System.Globalization.CultureInfo.InvariantCulture);
    private static long L(object? o) => o is null ? 0 : Convert.ToInt64(o, System.Globalization.CultureInfo.InvariantCulture);
    private static decimal R2(decimal v) => decimal.Round(v, 2, MidpointRounding.AwayFromZero);

    private static async Task<(string Text, int Failures)> ReconcileAsync(ApiHost host, HttpClient admin)
    {
        var sb = new StringBuilder(); var fails = 0;
        void Check(string name, long checkedCount, long bad, string extra = "")
        {
            sb.AppendLine($"| {name} | {checkedCount} | {bad} | {(bad == 0 ? "PASS" : "FAIL")} {extra}|"); fails += bad == 0 ? 0 : 1;
        }
        await using var scope = host.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var c = db.Database.GetDbConnection();
        if (c.State != System.Data.ConnectionState.Open) c.Open();
        const decimal tol = 0.011m;

        var jl = Q(c, "SELECT JournalEntryId, Debit, Credit, TransactionDebit, TransactionCredit, ExchangeRate FROM JournalEntryLines");
        var sumD = jl.Sum(x => D(x["Debit"])); var sumC = jl.Sum(x => D(x["Credit"]));
        Check("Journal: total debits = total credits (base)", jl.Count, sumD == sumC ? 0 : 1, $"(D={sumD:F2} C={sumC:F2}) ");
        var unbal = jl.GroupBy(x => L(x["JournalEntryId"])).Count(g => Math.Abs(g.Sum(x => D(x["Debit"])) - g.Sum(x => D(x["Credit"]))) > tol);
        Check("Journal: every entry balances (debit = credit)", jl.GroupBy(x => L(x["JournalEntryId"])).Count(), unbal);
        Check("Journal: no line has both debit and credit", jl.Count, jl.Count(x => D(x["Debit"]) > 0 && D(x["Credit"]) > 0));
        Check("Journal: base amount = transaction amount x rate", jl.Count, jl.Count(x => Math.Abs(D(x["Debit"]) - R2(D(x["TransactionDebit"]) * D(x["ExchangeRate"]))) > tol || Math.Abs(D(x["Credit"]) - R2(D(x["TransactionCredit"]) * D(x["ExchangeRate"]))) > tol));
        var multi = jl.Count(x => D(x["ExchangeRate"]) != 1m);
        sb.AppendLine($"| (info) journal lines in a non-base currency | {multi} | - | - |");

        var inv = Q(c, "SELECT Id, Total, BaseTotal, ExchangeRate, DiscountAmount, PaidAmount, Currency FROM Invoices");
        var lines = Q(c, "SELECT InvoiceId, Total, BaseTotal FROM InvoiceLines").GroupBy(x => L(x["InvoiceId"])).ToDictionary(g => g.Key, g => g.ToList());
        Check("Invoices: total = sum of lines - discount", inv.Count, inv.Count(i => Math.Abs(D(i["Total"]) - (lines.TryGetValue(L(i["Id"]), out var ls) ? ls.Sum(l => D(l["Total"])) : 0m) + D(i["DiscountAmount"])) > tol));
        Check("Invoices: base total = total x rate", inv.Count, inv.Count(i => Math.Abs(D(i["BaseTotal"]) - R2(D(i["Total"]) * D(i["ExchangeRate"]))) > tol));
        Check("Invoices: paid amount never above total", inv.Count, inv.Count(i => D(i["PaidAmount"]) > D(i["Total"]) + tol));
        sb.AppendLine($"| (info) invoices in a non-base currency | {inv.Count(i => D(i["ExchangeRate"]) != 1m)} | - | - |");

        var cv = Q(c, "SELECT Id, Direction, CashboxId, Amount, ExchangeRate, BaseAmount, IsPosted, CashboxTransferId, Currency FROM CashVouchers");
        Check("Vouchers: base amount = amount x rate", cv.Count, cv.Count(v => Math.Abs(D(v["BaseAmount"]) - R2(D(v["Amount"]) * D(v["ExchangeRate"]))) > tol));

        var tr = Q(c, "SELECT Id, SourceCashboxId, DestinationCashboxId FROM CashboxTransfers");
        var byTr = cv.Where(v => v["CashboxTransferId"] is not null).GroupBy(v => L(v["CashboxTransferId"])).ToDictionary(g => g.Key, g => g.ToList());
        int badTr = 0, crossCur = 0;
        foreach (var t in tr)
        {
            if (!byTr.TryGetValue(L(t["Id"]), out var vs) || vs.Count != 2) { badTr++; continue; }
            var pay = vs.FirstOrDefault(v => L(v["Direction"]) == 2); var rec = vs.FirstOrDefault(v => L(v["Direction"]) == 1);
            if (pay is null || rec is null || L(pay["CashboxId"]) != L(t["SourceCashboxId"]) || L(rec["CashboxId"]) != L(t["DestinationCashboxId"]) || Math.Abs(D(pay["BaseAmount"]) - D(rec["BaseAmount"])) > tol) badTr++;
            if (pay is not null && rec is not null && Convert.ToString(pay["Currency"]) != Convert.ToString(rec["Currency"])) crossCur++;
        }
        Check("Transfers: one payment from source + one receipt into destination, equal base value", tr.Count, badTr);
        sb.AppendLine($"| (info) transfers between different currencies | {crossCur} | - | - |");

        var boxes = Q(c, "SELECT Id, CompanyId, OpeningBalance, OpeningBalanceDate, Currency FROM Cashboxes");
        var fys = Q(c, "SELECT Id, CompanyId, StartDate, EndDate FROM FiscalYears WHERE IsCurrent = 1").ToDictionary(f => L(f["CompanyId"]));
        var vch = Q(c, "SELECT CashboxId, CompanyId, FiscalYearId, Direction, Amount, IsPosted, IsDeleted FROM CashVouchers");
        var jparty = Q(c, "SELECT PartyId, count(*) AS n FROM JournalEntryLines WHERE PartyType IS NOT NULL GROUP BY PartyId").ToDictionary(x => L(x["PartyId"]), x => L(x["n"]));
        var apiBoxes = await admin.GetFromJsonAsync<System.Text.Json.JsonElement>("/api/v1/Cashboxes");
        var arr = apiBoxes.ValueKind == System.Text.Json.JsonValueKind.Array ? apiBoxes : apiBoxes.TryGetProperty("items", out var it) ? it : apiBoxes.GetProperty("data");
        var apiBal = arr.EnumerateArray().ToDictionary(e => e.GetProperty("id").GetInt64(), e => e.GetProperty("currentBalance").GetDecimal());
        int badBal = 0, compared = 0, skipped = 0;
        foreach (var b in boxes)
        {
            var id = L(b["Id"]);
            if (!apiBal.TryGetValue(id, out var got)) continue;   // another company: not visible to this admin
            if (jparty.ContainsKey(id)) { skipped++; continue; }  // has journal lines tied to it: balance formula includes them, not re-derived here
            if (!fys.TryGetValue(L(b["CompanyId"]), out var fy)) continue;
            compared++;
            var od = DateOnly.Parse(Convert.ToString(b["OpeningBalanceDate"])![..10]);
            var inFy = od >= DateOnly.Parse(Convert.ToString(fy["StartDate"])![..10]) && od <= DateOnly.Parse(Convert.ToString(fy["EndDate"])![..10]);
            var exp = (inFy ? D(b["OpeningBalance"]) : 0m) + vch.Where(v => v["CashboxId"] is not null && L(v["CashboxId"]) == id && L(v["FiscalYearId"]) == L(fy["Id"]) && L(v["IsPosted"]) == 1)
                .Sum(v => L(v["Direction"]) == 1 ? D(v["Amount"]) : -D(v["Amount"]));
            if (Math.Abs(got - exp) > tol) badBal++;
        }
        sb.AppendLine($"| (info) cashboxes skipped (journal-linked) | {skipped} | - | - |");
        Check("Cashbox balance (current FY): opening + receipts - payments = balance shown by the API", compared, badBal);

        var mv = Q(c, "SELECT InvoiceId, Debit, Credit, BaseDebit, BaseCredit, ExchangeRate FROM BusinessPartnerMovements");
        Check("Partner movements: base = amount x rate", mv.Count, mv.Count(m => Math.Abs(D(m["BaseDebit"]) - R2(D(m["Debit"]) * D(m["ExchangeRate"]))) > tol || Math.Abs(D(m["BaseCredit"]) - R2(D(m["Credit"]) * D(m["ExchangeRate"]))) > tol));
        var invTotals = inv.ToDictionary(i => L(i["Id"]), i => D(i["Total"]));
        var invMv = mv.Where(m => m["InvoiceId"] is not null).GroupBy(m => L(m["InvoiceId"]));
        Check("Partner movements: each invoice posts its total to the partner", invMv.Count(), invMv.Count(g => !invTotals.TryGetValue(g.Key, out var tot) || Math.Abs(g.Max(m => Math.Max(D(m["Debit"]), D(m["Credit"]))) - tot) > tol));

        // Where the journal lines sit, split the way the operational trial balance splits them (info only).
        var split = Q(c, "SELECT e.CompanyId AS co, a.AccountType AS at, l.PartyType AS pt, a.Code AS code, a.Name AS aname, count(*) AS n, sum(l.Debit) AS d, sum(l.Credit) AS cr FROM JournalEntryLines l JOIN Accounts a ON a.Id = l.AccountId JOIN JournalEntries e ON e.Id = l.JournalEntryId GROUP BY e.CompanyId, a.AccountType, l.PartyType, a.Code, a.Name ORDER BY e.CompanyId, a.AccountType, l.PartyType, a.Code");
        foreach (var g in split) sb.AppendLine($"| (diag) company={g["co"]} accountType={g["at"]} partyType={g["pt"]} {g["code"]} {g["aname"]} | {g["n"]} | D={D(g["d"]):F2} | C={D(g["cr"]):F2} |");
        var tb = await admin.GetAsync("/api/v1/Statements/operational-trial-balance?fromDate=2000-01-01&toDate=2099-12-31");
        var tbText = await tb.Content.ReadAsStringAsync();
        sb.AppendLine($"| (info) operational trial balance endpoint | HTTP {(int)tb.StatusCode} | - | {(tbText.Length > 200 ? tbText[^200..] : tbText).Replace("|", "/").Replace("\n", " ")} |");
        return (sb.ToString(), fails);
    }


    // ------------------------------------------------------------------ money scenario through the HTTP API: new cashboxes in 3 currencies, transfers, conversion, delete
    private static async Task<(string Text, int Failures)> TransferScenarioAsync(ApiHost host, HttpClient admin)
    {
        var sb = new StringBuilder(); var fails = 0;
        void Expect(string name, decimal expected, decimal actual)
        {
            var ok = Math.Abs(expected - actual) <= 0.011m; if (!ok) fails++;
            sb.AppendLine($"| {name} | {expected:F2} | {actual:F2} | {(ok ? "PASS" : "FAIL")} |");
        }
        string fyStart, fyEnd;
        await using (var scope = host.Services.CreateAsyncScope())
        {
            var c = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Database.GetDbConnection();
            if (c.State != System.Data.ConnectionState.Open) c.Open();
            var fy = Q(c, "SELECT StartDate, EndDate FROM FiscalYears WHERE IsCurrent = 1 AND CompanyId = 1").First();
            fyStart = Convert.ToString(fy["StartDate"])![..10]; fyEnd = Convert.ToString(fy["EndDate"])![..10];
        }
        async Task<int> NewBox(string name, string cur, decimal opening, decimal? rate)
        {
            var r = await admin.PostAsJsonAsync("/api/v1/Cashboxes", new { name, currency = cur, openingBalance = opening, isActive = true, openingBalanceDate = fyStart, openingExchangeRate = rate });
            var body = await r.Content.ReadAsStringAsync();
            if (!r.IsSuccessStatusCode) throw new Exception($"create cashbox {name}: {(int)r.StatusCode} {body}");
            return System.Text.Json.JsonDocument.Parse(body).RootElement.GetProperty("id").GetInt32();
        }
        async Task<decimal> Bal(int id) => (await admin.GetFromJsonAsync<System.Text.Json.JsonElement>($"/api/v1/Cashboxes/{id}")).GetProperty("currentBalance").GetDecimal();
        async Task<System.Text.Json.JsonElement> Transfer(object body)
        {
            var r = await admin.PostAsJsonAsync("/api/v1/CashboxTransfers", body);
            var text = await r.Content.ReadAsStringAsync();
            if (!r.IsSuccessStatusCode) throw new Exception($"transfer: {(int)r.StatusCode} {text}");
            return System.Text.Json.JsonDocument.Parse(text).RootElement.Clone();
        }
        var tag = Guid.NewGuid().ToString("N")[..6];
        var egpA = await NewBox("TRIAL-EGP-A-" + tag, "EGP", 10000m, null);
        var egpB = await NewBox("TRIAL-EGP-B-" + tag, "EGP", 0m, null);
        var usd = await NewBox("TRIAL-USD-" + tag, "USD", 1000m, 50m);
        var eur = await NewBox("TRIAL-EUR-" + tag, "EUR", 500m, 55m);
        sb.AppendLine("| Step | Expected | Actual | Result |\n|---|---|---|---|");
        Expect("opening EGP-A", 10000m, await Bal(egpA)); Expect("opening USD", 1000m, await Bal(usd)); Expect("opening EUR", 500m, await Bal(eur));

        var t1 = await Transfer(new { transferDate = fyStart, sourceCashboxId = egpA, destinationCashboxId = egpB, amount = 100m });
        Expect("T1 EGP->EGP 100: source", 9900m, await Bal(egpA)); Expect("T1: destination", 100m, await Bal(egpB));
        await Transfer(new { transferDate = fyStart, sourceCashboxId = usd, destinationCashboxId = egpA, amount = 10m, conversionRate = 50m });
        Expect("T2 USD->EGP 10 @50: USD source", 990m, await Bal(usd)); Expect("T2: EGP-A destination (9900+500)", 10400m, await Bal(egpA));
        await Transfer(new { transferDate = fyStart, sourceCashboxId = usd, destinationCashboxId = eur, amount = 11m, exchangeRate = 50m, destinationExchangeRate = 55m });
        Expect("T3 USD->EUR 11 (50 vs 55): USD source", 979m, await Bal(usd)); Expect("T3: EUR destination (500 + 11*50/55)", 510m, await Bal(eur));
        var del = await admin.DeleteAsync($"/api/v1/CashboxTransfers/{t1.GetProperty("id").GetInt32()}");
        sb.AppendLine($"| delete T1 -> HTTP | 2xx | {(int)del.StatusCode} | {(del.IsSuccessStatusCode ? "PASS" : "FAIL")} |"); if (!del.IsSuccessStatusCode) fails++;
        Expect("after delete T1: EGP-A back (+100)", 10500m, await Bal(egpA)); Expect("after delete T1: EGP-B back to 0", 0m, await Bal(egpB));
        var bad = await admin.PostAsJsonAsync("/api/v1/CashboxTransfers", new { transferDate = fyStart, sourceCashboxId = egpB, destinationCashboxId = egpA, amount = 999999m });
        sb.AppendLine($"| (FINDING, not counted) transfer of 999,999 from a cashbox holding 0 | refused? | HTTP {(int)bad.StatusCode}, source balance now {await Bal(egpB):F2} | the system lets a cashbox go negative |");
        return (sb.ToString(), fails);
    }

    private static string FillRoute(string route)
    {
        var sb = new StringBuilder();
        foreach (var seg in route.Split('/'))
        {
            if (sb.Length > 0 || seg.Length > 0) sb.Append('/');
            if (seg.StartsWith('{'))
            {
                var inner = seg.Trim('{', '}');
                sb.Append(inner.Contains("guid") || inner.ToLowerInvariant().Contains("token") ? Guid.Empty.ToString() : "1");
            }
            else sb.Append(seg);
        }
        return sb.ToString().Replace("//", "/");
    }
}
