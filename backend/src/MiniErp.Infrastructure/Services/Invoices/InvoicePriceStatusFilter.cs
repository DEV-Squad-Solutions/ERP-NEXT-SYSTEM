using MiniErp.Application.Features.Invoices;
using MiniErp.Domain.Entities.Invoicing;

namespace MiniErp.Infrastructure.Services.Invoices;

/// <summary>
/// Pricing state filter shared by the invoice list and the bulk price change. Several states combine with OR.
/// A line is unpriced when its price is 0; an invoice with no lines matches none of the states.
/// </summary>
public static class InvoicePriceStatusFilter
{
    public static HashSet<InvoicePriceStatus> Combine(InvoicePriceStatus? single, IEnumerable<InvoicePriceStatus>? many)
    {
        var set = new HashSet<InvoicePriceStatus>(many ?? []);
        if (single.HasValue) set.Add(single.Value);
        return set;
    }

    public static IQueryable<Invoice> Apply(IQueryable<Invoice> query, IReadOnlyCollection<InvoicePriceStatus> statuses)
    {
        if (statuses.Count == 0) return query;
        var missing = statuses.Contains(InvoicePriceStatus.HasMissingPrice);
        var unpriced = statuses.Contains(InvoicePriceStatus.Unpriced);
        var partial = statuses.Contains(InvoicePriceStatus.PartiallyPriced);
        var all = statuses.Contains(InvoicePriceStatus.AllItemsPriced);
        return query.Where(invoice =>
            (missing && invoice.Lines.Any(line => line.Price == 0m)) ||
            (unpriced && invoice.Lines.Any() && invoice.Lines.All(line => line.Price == 0m)) ||
            (partial && invoice.Lines.Any(line => line.Price == 0m) && invoice.Lines.Any(line => line.Price > 0m)) ||
            (all && invoice.Lines.Any() && invoice.Lines.All(line => line.Price > 0m)));
    }
}
