using MiniErp.Domain.Enums;

namespace MiniErp.Application.Features.Invoices;

public enum InvoicePriceStatus
{
    HasMissingPrice = 1,
    AllItemsPriced = 2,
    /// <summary>Every line has price 0.</summary>
    Unpriced = 3,
    /// <summary>Some lines are priced and some are still 0.</summary>
    PartiallyPriced = 4
}

public sealed record InvoiceFilterRequest(
    string? Search = null,
    string? InvoiceNumber = null,
    InvoiceType? InvoiceType = null,
    int? BusinessPartnerId = null,
    int? CountryId = null,
    int? StoreId = null,
    int? DriverId = null,
    PaymentTerm? PaymentTerm = null,
    InvoicePriceStatus? PriceStatus = null,
    DateOnly? FromDate = null,
    DateOnly? ToDate = null,
    int? ItemId = null,
    int? FiscalYearId = null,
    /// <summary>Several pricing states at once (OR). Combined with <see cref="PriceStatus"/> when both are sent.</summary>
    IReadOnlyList<InvoicePriceStatus>? PriceStatuses = null);
