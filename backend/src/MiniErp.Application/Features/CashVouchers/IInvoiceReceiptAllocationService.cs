using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;
using MiniErp.Domain.Enums;

namespace MiniErp.Application.Features.CashVouchers;

/// <summary>One invoice and the part of a receipt that settles it.</summary>
public sealed record InvoiceReceiptAllocationLineRequest(int InvoiceId, decimal Amount);

/// <summary>The invoices a receipt is being applied to.</summary>
public sealed record InvoiceReceiptAllocationRequest(
    IReadOnlyList<InvoiceReceiptAllocationLineRequest> Lines);

public sealed record InvoiceReceiptAllocationLineResponse(
    int InvoicePaymentId,
    int InvoiceId,
    string InvoiceNumber,
    decimal Amount,
    CurrencyCode Currency,
    decimal InvoiceTotal,
    decimal InvoicePaid,
    decimal InvoiceRemaining);

public sealed record InvoiceReceiptAllocationResponse(
    int CashVoucherId,
    string VoucherNumber,
    decimal VoucherAmount,
    CurrencyCode VoucherCurrency,
    decimal AllocatedAmount,
    decimal UnallocatedAmount,
    IReadOnlyList<InvoiceReceiptAllocationLineResponse> Lines);

/// <summary>
/// Applies a posted receipt voucher to one or more invoices, and takes it back.
///
/// The money is already in the ledger: the voucher posted its own journal entry
/// and its own partner movement. Allocation only says which invoices that money
/// settles, so it never posts a second entry and never moves the partner balance
/// twice.
/// </summary>
public interface IInvoiceReceiptAllocationService : IScopedService
{
    Task<Result<InvoiceReceiptAllocationResponse>> GetAllocationsAsync(
        int cashVoucherId,
        CancellationToken cancellationToken = default);

    Task<Result<InvoiceReceiptAllocationResponse>> AllocateAsync(
        int cashVoucherId,
        InvoiceReceiptAllocationRequest request,
        CancellationToken cancellationToken = default);

    Task<Result<InvoiceReceiptAllocationResponse>> ReverseAsync(
        int cashVoucherId,
        int invoiceId,
        CancellationToken cancellationToken = default);
}
