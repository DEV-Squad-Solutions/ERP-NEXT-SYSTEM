using System.Diagnostics;
using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc.ApiExplorer;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.Extensions.DependencyInjection;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

/// <summary>
/// Negative and boundary probes against every API endpoint over real HTTP (in-process API, seeded
/// throw-away SQLite, synthetic data). Per endpoint it also builds the inventory from the ApiExplorer
/// metadata and measures response time. It proves "does not crash, rejects bad input"; it does NOT prove
/// business success. Results go to QA_PROBE_OUT (JSON) when set; docs under QA/ are generated from that file.
/// </summary>
public sealed class EndpointProbeTests(ITestOutputHelper output)
{
    // Findings reviewed by hand and judged by-design observations (kept visible in the report as "observed").
    private static readonly Dictionary<(string, string, string), string> Observed = new()
    {
        [("POST", "/api/v1/backups/key/ensure", "body-malformed-json")] = "The endpoint takes no body, so a malformed body is ignored and it only makes sure an encryption key exists (idempotent).",
        [("POST", "/api/v1/Backups/reindex", "body-malformed-json")] = "The endpoint takes no body, so a malformed body is ignored and the reindex runs (read-only recovery of records from manifest files).",
        [("PUT", "/api/v1/AuditLogs/retention", "body-wrong-types")] = "RetentionDays is nullable and null means retention off, so a body without it is read as 'off' and returns 200. Product decision whether a missing field should be rejected.",
        [("PUT", "/api/v1/Theme/me", "body-wrong-types")] = "All ThemeRequest fields are optional, so a body with unknown fields is accepted and returns 200.",
        [("DELETE", "/api/v1/Ai/history/{id}", "path-missing-record")] = "Delete is idempotent and scoped to the caller's own rows: a missing id returns 200 with nothing deleted.",
        [("DELETE", "/api/v1/Ai/history/{id}", "path-negative-id")] = "Same idempotent delete: a negative id matches nothing and returns 200.",
    };

    private sealed record Row(string Method, string Route, string Probe, int Status, double Ms, string Verdict, string Note);

    private static string Route(ApiDescription d) =>
        "/" + d.RelativePath!.Split('?')[0].TrimStart('/').Replace("{version}", "1").Replace("{version:apiVersion}", "1");

    private static string PathValue(ApiParameterDescription p, string mode)
    {
        var t = Nullable.GetUnderlyingType(p.Type ?? typeof(string)) ?? p.Type ?? typeof(string);
        return mode switch
        {
            "badtype" when t == typeof(int) || t == typeof(long) => "abc",
            "badtype" when t == typeof(Guid) => "not-a-guid",
            "missing" when t == typeof(int) || t == typeof(long) => "2147483647",
            "missing" when t == typeof(Guid) => Guid.Empty.ToString(),
            "missing" => "zzz-not-found",
            "neg" when t == typeof(int) || t == typeof(long) => "-1",
            _ when t == typeof(Guid) => Guid.Empty.ToString(),
            _ when t == typeof(int) || t == typeof(long) => "1",
            _ => "x",
        };
    }

    private static string Build(ApiDescription d, string pathMode, IEnumerable<(string Name, string Value)>? query = null)
    {
        var route = Route(d);
        foreach (var p in d.ParameterDescriptions.Where(p => p.Source == Microsoft.AspNetCore.Mvc.ModelBinding.BindingSource.Path))
        {
            var seg = "{" + p.Name;
            var i = route.IndexOf(seg, StringComparison.OrdinalIgnoreCase);
            if (i < 0) continue;
            var end = route.IndexOf('}', i);
            route = route[..i] + PathValue(p, pathMode) + route[(end + 1)..];
        }
        var q = query?.ToList();
        return q is { Count: > 0 } ? route + "?" + string.Join("&", q.Select(x => $"{Uri.EscapeDataString(x.Name)}={Uri.EscapeDataString(x.Value)}")) : route;
    }

    private static string Bad(ApiParameterDescription p)
    {
        var t = Nullable.GetUnderlyingType(p.Type ?? typeof(string)) ?? p.Type ?? typeof(string);
        if (t == typeof(string)) return "abc";
        if (t == typeof(bool)) return "maybe";
        if (t == typeof(DateOnly) || t == typeof(DateTime) || t == typeof(DateTimeOffset)) return "not-a-date";
        return "abc";
    }

    private static string Valid(ApiParameterDescription p)
    {
        var t = Nullable.GetUnderlyingType(p.Type ?? typeof(string)) ?? p.Type ?? typeof(string);
        if (t == typeof(bool)) return "true";
        if (t == typeof(DateOnly)) return "2026-01-01";
        if (t == typeof(DateTime) || t == typeof(DateTimeOffset)) return "2026-01-01T00:00:00Z";
        if (t == typeof(string)) return "a";
        return "1";
    }

    private static string Boundary(ApiParameterDescription p, int variant)
    {
        var t = Nullable.GetUnderlyingType(p.Type ?? typeof(string)) ?? p.Type ?? typeof(string);
        if (t == typeof(string)) return variant == 0 ? new string('a', 5000) : "' OR 1=1; --";
        if (t == typeof(bool)) return variant == 0 ? "true" : "false";
        if (t == typeof(DateOnly)) return variant == 0 ? "0001-01-01" : "9999-12-31";
        if (t == typeof(DateTime) || t == typeof(DateTimeOffset)) return variant == 0 ? "0001-01-01T00:00:00Z" : "9999-12-31T23:59:59Z";
        if (t == typeof(decimal) || t == typeof(double)) return variant == 0 ? "-1" : "79228162514264337593543950335";
        if (t.IsEnum) return variant == 0 ? "0" : "99999";
        return variant == 0 ? "-1" : int.MaxValue.ToString();
    }

    [Fact]
    public async Task Every_endpoint_survives_negative_and_boundary_probes()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 100);
        var descs = host.Services.GetRequiredService<IApiDescriptionGroupCollectionProvider>().ApiDescriptionGroups.Items
            .SelectMany(g => g.Items).Where(d => d.HttpMethod is not null && d.ActionDescriptor is ControllerActionDescriptor)
            .OrderBy(Route).ThenBy(d => d.HttpMethod).ToList();
        var admin = await host.ClientForAsync("manager1");
        var anon = host.CreateClient();
        var rows = new List<Row>();
        var inventory = new List<object>();

        async Task<(int, double)> Send(HttpClient c, string method, string url, string? body = null, string? token = null)
        {
            using var req = new HttpRequestMessage(new HttpMethod(method), url);
            if (body is not null) req.Content = new StringContent(body, Encoding.UTF8, "application/json");
            if (token is not null) req.Headers.TryAddWithoutValidation("Authorization", "Bearer " + token);
            var sw = Stopwatch.StartNew();
            try { var r = await c.SendAsync(req); sw.Stop(); return ((int)r.StatusCode, sw.Elapsed.TotalMilliseconds); }
            catch (Exception) { sw.Stop(); return (0, sw.Elapsed.TotalMilliseconds); }
        }

        void Add(ApiDescription d, string probe, (int S, double Ms) r, Func<int, string?> bad, string note = "")
        {
            var m = d.HttpMethod!;
            string verdict;
            if (r.S == 0 || r.S >= 500) verdict = "FAIL";
            else verdict = bad(r.S) is { } why ? "FAIL" : "pass";
            if (verdict == "FAIL" && r.S < 500 && r.S != 0 && Observed.TryGetValue((m, Route(d), probe), out var why2)) { verdict = "observed"; note = why2; }
            if (r.S == 403 && verdict == "pass") note = (note + " 403 for Admin: probe not exercised").Trim();
            rows.Add(new Row(m, Route(d), probe, r.S, Math.Round(r.Ms, 1), verdict, note));
        }

        // reads first (no data change), then body probes, deletes last
        foreach (var d in descs.OrderBy(d => d.HttpMethod == "GET" ? 0 : d.HttpMethod == "DELETE" ? 2 : 1))
        {
            var m = d.HttpMethod!;
            var queryParams = d.ParameterDescriptions.Where(p => p.Source == Microsoft.AspNetCore.Mvc.ModelBinding.BindingSource.Query).ToList();
            var pathParams = d.ParameterDescriptions.Where(p => p.Source == Microsoft.AspNetCore.Mvc.ModelBinding.BindingSource.Path).ToList();
            var meta = ((ControllerActionDescriptor)d.ActionDescriptor).EndpointMetadata;
            var anonymousOk = meta.OfType<IAllowAnonymous>().Any();
            var roles = meta.OfType<IAuthorizeData>().Where(a => !string.IsNullOrWhiteSpace(a.Roles)).Select(a => a.Roles!).Distinct().ToList();
            var hasBody = d.ParameterDescriptions.Any(p => p.Source == Microsoft.AspNetCore.Mvc.ModelBinding.BindingSource.Body);
            var hasForm = d.ParameterDescriptions.Any(p => p.Source == Microsoft.AspNetCore.Mvc.ModelBinding.BindingSource.Form || p.Source == Microsoft.AspNetCore.Mvc.ModelBinding.BindingSource.FormFile);
            inventory.Add(new
            {
                method = m,
                route = Route(d),
                action = ((ControllerActionDescriptor)d.ActionDescriptor).ControllerName + "." + ((ControllerActionDescriptor)d.ActionDescriptor).ActionName,
                anonymous = anonymousOk,
                roles = string.Join(" AND ", roles.Select(r => "[" + r + "]")),
                pathParams = pathParams.Select(p => $"{p.Name}:{p.Type?.Name}").ToArray(),
                queryParams = queryParams.Select(p => $"{p.Name}:{(Nullable.GetUnderlyingType(p.Type ?? typeof(string)) ?? p.Type)?.Name}{(p.IsRequired ? "!" : "")}").ToArray(),
                body = d.ParameterDescriptions.Where(p => p.Source == Microsoft.AspNetCore.Mvc.ModelBinding.BindingSource.Body).Select(p => p.Type?.Name).FirstOrDefault(),
                form = hasForm,
                responses = d.SupportedResponseTypes.Select(r => $"{r.StatusCode}:{r.Type?.Name ?? "-"}").Distinct().ToArray(),
                contentTypes = d.SupportedResponseTypes.SelectMany(r => r.ApiResponseFormats.Select(f => f.MediaType)).Distinct().ToArray(),
            });

            // baseline timing: 3 calls, keep the median
            if (m == "GET")
            {
                var times = new List<(int, double)>();
                var validQuery = queryParams.Where(p => p.IsRequired).Select(p => (p.Name, Valid(p))).ToList();
                for (var i = 0; i < 3; i++) times.Add(await Send(admin, "GET", Build(d, "ok", validQuery)));
                var med = times.OrderBy(t => t.Item2).ElementAt(1);
                Add(d, "baseline", med, s => null, $"min {times.Min(t => t.Item2):F1} max {times.Max(t => t.Item2):F1} ms");
            }

            // bad bearer token must be rejected (not for anonymous endpoints)
            if (!anonymousOk)
                Add(d, "garbage-token", await Send(anon, m, Build(d, "ok"), hasBody ? "{}" : null, "garbage.token.value"), s => s == 401 ? null : "want 401");

            // path ids
            if (pathParams.Count > 0)
            {
                var body = m is "POST" or "PUT" or "PATCH" ? "{}" : null;
                Add(d, "path-wrong-type", await Send(admin, m, Build(d, "badtype"), body), s => s is >= 200 and < 300 ? "accepted a non-numeric id" : null);
                Add(d, "path-missing-record", await Send(admin, m, Build(d, "missing"), body), s => s is >= 200 and < 300 && m != "GET" ? "success on a non-existent record" : null);
                Add(d, "path-negative-id", await Send(admin, m, Build(d, "neg"), body), s => s is >= 200 and < 300 && m != "GET" ? "success on a negative id" : null);
            }

            // query probes
            if (m == "GET" && queryParams.Count > 0)
            {
                Add(d, "query-wrong-type", await Send(admin, m, Build(d, "ok", queryParams.Select(p => (p.Name, Bad(p))))), s => null);
                Add(d, "query-boundary-low", await Send(admin, m, Build(d, "ok", queryParams.Select(p => (p.Name, Boundary(p, 0))))), s => null);
                Add(d, "query-boundary-high-or-injection", await Send(admin, m, Build(d, "ok", queryParams.Select(p => (p.Name, Boundary(p, 1))))), s => null);
            }

            // body probes
            if (m is "POST" or "PUT" or "PATCH" && !hasForm)
            {
                Add(d, "body-malformed-json", await Send(admin, m, Build(d, "ok"), "{bad json"), s => s is >= 200 and < 300 ? "accepted malformed JSON" : null);
                Add(d, "body-empty-object", await Send(admin, m, Build(d, "missing"), "{}"), s => s is >= 200 and < 300 && hasBody && pathParams.Count > 0 ? "success on empty body with non-existent id" : null);
                Add(d, "body-wrong-types", await Send(admin, m, Build(d, "missing"),
                    "{\"id\":\"x\",\"name\":123,\"amount\":\"abc\",\"date\":\"nope\",\"items\":\"x\",\"lines\":42,\"password\":[],\"companyId\":{}}"),
                    s => s is >= 200 and < 300 && hasBody ? "accepted wrong-typed body" : null);
                Add(d, "body-null", await Send(admin, m, Build(d, "missing"), "null"), s => s is >= 200 and < 300 && hasBody ? "accepted null body" : null);
                Add(d, "body-huge-string", await Send(admin, m, Build(d, "missing"), "{\"name\":\"" + new string('a', 200_000) + "\"}"), s => null);
            }
        }

        var fails = rows.Where(r => r.Verdict == "FAIL").ToList();
        var path = Environment.GetEnvironmentVariable("QA_PROBE_OUT");
        if (!string.IsNullOrEmpty(path))
            File.WriteAllText(path, JsonSerializer.Serialize(new { endpoints = inventory, probes = rows }, new JsonSerializerOptions { WriteIndented = true }));
        output.WriteLine($"endpoints={descs.Count} probes={rows.Count} fails={fails.Count}");
        foreach (var f in fails.Take(80)) output.WriteLine($"FAIL {f.Method} {f.Route} [{f.Probe}] -> {f.Status} {f.Note}");
        Assert.Empty(fails);
    }
}
