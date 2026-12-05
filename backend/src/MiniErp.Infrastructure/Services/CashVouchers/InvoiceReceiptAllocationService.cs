using System.Data;
using static MiniErp.Application.Features.CashVouchers.CashVoucherErrors;
using Microsoft.EntityFrameworkCore;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;
using MiniErp.Application.Features.CashVouchers;
using MiniErp.Domain.Entities.CashManagement;
using MiniErp.Domain.Entities.Invoicing;
using MiniErp.Domain.Enums;
using MiniErp.Infrastructure.Persistence;

namespace MiniErp.Infrastructure.Services.CashVouchers;

/// <summary>
/// Applies a posted receipt to invoices, and reverses that application.
///
/// The receipt already posted its journal entry and its partner movement for the
/// whole amount, so this service moves no money: it writes the allocation rows
/// that say which invoices the money settles, and keeps each invoice's paid
/// amount equal to the sum of its live allocation rows. That is why there is no
/// posting call here - a second one would put the same money in the ledger twice.
/// </summary>
public sealed class InvoiceReceiptAllocationService(
    ApplicationDbContext dbContext,
    ICurrentCompanyContext currentCompanyContext)
    : IInvoiceReceiptAllocationService
{
    private readonly int companyId = currentCompanyContext.CompanyId;

    public async Task<Result<InvoiceReceiptAllocationResponse>> GetAllocationsAsync(
        int cashVoucherId,
        CancellationToken cancellationToken = default)
    {
        if (cashVoucherId <= 0)
        {
            return Result<InvoiceReceiptAllocationResponse>.Failure(
                InvalidId());
        }

        var voucher = await LoadVoucherAsync(cashVoucherId, cancellationToken);
        if (voucher is null)
        {
            return Result<InvoiceReceiptAllocationResponse>.Failure(
                NotFound(cashVoucherId));
        }

        return Result<InvoiceReceiptAllocationResponse>.Success(
            await BuildResponseAsync(voucher, cancellationToken));
    }

    public async Task<Result<InvoiceReceiptAllocationResponse>> AllocateAsync(
        int cashVoucherId,
        InvoiceReceiptAllocationRequest request,
        CancellationToken cancellationToken = default)
    {
        if (cashVoucherId <= 0)
        {
            return Result<InvoiceReceiptAllocationResponse>.Failure(
                InvalidId());
        }

        var lines = request?.Lines ?? [];
        if (lines.Count == 0)
        {
            return Result<InvoiceReceiptAllocationResponse>.Failure(
                AllocationLinesRequired());
        }

        var duplicate = lines
            .GroupBy(line => line.InvoiceId)
            .FirstOrDefault(group => group.Count() > 1);
        if (duplicate is not null)
        {
            return Result<InvoiceReceiptAllocationResponse>.Failure(
                AllocationDuplicateInvoice(duplicate.Key));
        }

        foreach (var line in lines)
        {
            if (line.InvoiceId <= 0)
            {
                return Result<InvoiceReceiptAllocationResponse>.Failure(
                    AllocationInvoiceNotFound(line.InvoiceId));
            }

            if (line.Amount <= 0m ||
                !InvoiceAmountRules.IsValidMoney(line.Amount))
            {
                return Result<InvoiceReceiptAllocationResponse>.Failure(
                    AllocationInvalidAmount());
            }
        }

        await using var transaction = await dbContext.Database
            .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

        var voucher = await LoadVoucherAsync(cashVoucherId, cancellationToken);
        if (voucher is null)
        {
            return Result<InvoiceReceiptAllocationResponse>.Failure(
                NotFound(cashVoucherId));
        }

        var guard = ValidateVoucherForAllocation(voucher);
        if (guard is not null)
        {
            return Result<InvoiceReceiptAllocationResponse>.Failure(guard);
        }

        var payments = await dbContext.InvoicePayments
            .Where(payment =>
                payment.CompanyId == companyId &&
                payment.CashVoucherId == voucher.Id)
            .ToListAsync(cancellationToken);

        var allocatedBefore = payments.Sum(payment => payment.CashboxAmount);
        var requested = lines.Sum(line => line.Amount);
        var unallocated = voucher.Amount - allocatedBefore;
        if (requested > unallocated)
        {
            return Result<InvoiceReceiptAllocationResponse>.Failure(
                AllocationExceedsVoucher(unallocated));
        }

        var invoiceIds = lines.Select(line => line.InvoiceId).ToList();
        var invoices = await dbContext.Invoices
            .Where(invoice =>
                invoice.CompanyId == companyId &&
                invoiceIds.Contains(invoice.Id))
            .ToDictionaryAsync(invoice => invoice.Id, cancellationToken);

        foreach (var line in lines)
        {
            if (!invoices.TryGetValue(line.InvoiceId, out var invoice))
            {
                return Result<InvoiceReceiptAllocationResponse>.Failure(
                    AllocationInvoiceNotFound(line.InvoiceId));
            }

            if (invoice.BusinessPartnerId != voucher.BusinessPartnerId)
            {
                return Result<InvoiceReceiptAllocationResponse>.Failure(
                    AllocationPartnerMismatch(invoice.InvoiceNumber));
            }

            if (invoice.Currency != voucher.Currency)
            {
                return Result<InvoiceReceiptAllocationResponse>.Failure(
                    AllocationCurrencyMismatch(invoice.InvoiceNumber));
            }

            var remaining = invoice.Total - invoice.PaidAmount;
            if (line.Amount > remaining)
            {
                return Result<InvoiceReceiptAllocationResponse>.Failure(
                    AllocationExceedsInvoiceRemaining(
                        invoice.InvoiceNumber,
                        remaining));
            }
        }

        // What each invoice already has paid, from every voucher, before this call.
        var paidBefore = await dbContext.InvoicePayments
            .Where(payment =>
                payment.CompanyId == companyId &&
                invoiceIds.Contains(payment.InvoiceId))
            .GroupBy(payment => payment.InvoiceId)
            .Select(group => new
            {
                InvoiceId = group.Key,
                Total = group.Sum(payment => payment.AppliedAmount)
            })
            .ToDictionaryAsync(row => row.InvoiceId, row => row.Total, cancellationToken);

        var allocatedBeforeByInvoice = payments
            .GroupBy(payment => payment.InvoiceId)
            .ToDictionary(
                group => group.Key,
                group => group.Sum(payment => payment.AppliedAmount));

        foreach (var line in lines)
        {
            var invoice = invoices[line.InvoiceId];
            var previous = allocatedBeforeByInvoice.TryGetValue(
                line.InvoiceId,
                out var applied)
                ? applied
                : 0m;

            var payment = payments.FirstOrDefault(
                candidate => candidate.InvoiceId == line.InvoiceId);
            if (payment is null)
            {
                payment = new InvoicePayment
                {
                    CompanyId = companyId,
                    Invoice = invoice,
                    CashVoucher = voucher
                };
                dbContext.InvoicePayments.Add(payment);
                payments.Add(payment);
            }

            var newApplied = previous + line.Amount;
            // Same currency on both sides, so the cashbox side of the row is the
            // same number; the two rates still record what each side was worth.
            payment.Apply(
                invoice.Currency,
                newApplied,
                voucher.Currency,
                newApplied,
                invoice.ExchangeRate,
                voucher.ExchangeRate);

            var paidTotal = paidBefore.TryGetValue(line.InvoiceId, out var paid)
                ? paid
                : 0m;
            invoice.SetPaidAmount(paidTotal - previous + newApplied);
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Result<InvoiceReceiptAllocationResponse>.Success(
            await BuildResponseAsync(voucher, cancellationToken));
    }

    public async Task<Result<InvoiceReceiptAllocationResponse>> ReverseAsync(
        int cashVoucherId,
        int invoiceId,
        CancellationToken cancellationToken = default)
    {
        if (cashVoucherId <= 0)
        {
            return Result<InvoiceReceiptAllocationResponse>.Failure(
                InvalidId());
        }

        await using var transaction = await dbContext.Database
            .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

        var voucher = await LoadVoucherAsync(cashVoucherId, cancellationToken);
        if (voucher is null)
        {
            return Result<InvoiceReceiptAllocationResponse>.Failure(
                NotFound(cashVoucherId));
        }

        var payment = await dbContext.InvoicePayments
            .FirstOrDefaultAsync(
                candidate =>
                    candidate.CompanyId == companyId &&
                    candidate.CashVoucherId == voucher.Id &&
                    candidate.InvoiceId == invoiceId,
                cancellationToken);
        if (payment is null)
        {
            return Result<InvoiceReceiptAllocationResponse>.Failure(
                AllocationNotFound(invoiceId));
        }

        var invoice = await dbContext.Invoices
            .FirstOrDefaultAsync(
                candidate =>
                    candidate.CompanyId == companyId &&
                    candidate.Id == invoiceId,
                cancellationToken);
        if (invoice is null)
        {
            return Result<InvoiceReceiptAllocationResponse>.Failure(
                AllocationInvoiceNotFound(invoiceId));
        }

        var paidBefore = await dbContext.InvoicePayments
            .Where(candidate =>
                candidate.CompanyId == companyId &&
                candidate.InvoiceId == invoiceId &&
                candidate.Id != payment.Id)
            .SumAsync(candidate => candidate.AppliedAmount, cancellationToken);

        dbContext.InvoicePayments.Remove(payment);
        invoice.SetPaidAmount(paidBefore);
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Result<InvoiceReceiptAllocationResponse>.Success(
            await BuildResponseAsync(voucher, cancellationToken));
    }

    private Error? ValidateVoucherForAllocation(CashVoucher voucher)
    {
        if (voucher.Direction != CashDirection.Receipt)
        {
            return AllocationRequiresReceipt();
        }

        if (voucher.InvoiceId.HasValue)
        {
            return AllocationNotAllowedOnInvoiceVoucher();
        }

        if (!voucher.IsPosted)
        {
            return AllocationRequiresPosted();
        }

        if (!voucher.BusinessPartnerId.HasValue)
        {
            return AllocationRequiresPartner();
        }

        return null;
    }

    private Task<CashVoucher?> LoadVoucherAsync(
        int cashVoucherId,
        CancellationToken cancellationToken) =>
        dbContext.CashVouchers.FirstOrDefaultAsync(
            voucher =>
                voucher.Id == cashVoucherId &&
                voucher.CompanyId == companyId,
            cancellationToken);

    private async Task<InvoiceReceiptAllocationResponse> BuildResponseAsync(
        CashVoucher voucher,
        CancellationToken cancellationToken)
    {
        var rows = await dbContext.InvoicePayments
            .AsNoTracking()
            .Where(payment =>
                payment.CompanyId == companyId &&
                payment.CashVoucherId == voucher.Id)
            .OrderBy(payment => payment.InvoiceId)
            .Select(payment => new
            {
                payment.Id,
                payment.InvoiceId,
                payment.AppliedAmount,
                InvoiceNumber = payment.Invoice.InvoiceNumber,
                payment.InvoiceCurrency,
                payment.Invoice.Total,
                payment.Invoice.PaidAmount
            })
            .ToListAsync(cancellationToken);

        var allocated = rows.Sum(row => row.AppliedAmount);

        return new InvoiceReceiptAllocationResponse(
            voucher.Id,
            voucher.VoucherNumber,
            voucher.Amount,
            voucher.Currency,
            allocated,
            voucher.Amount - allocated,
            rows.Select(row => new InvoiceReceiptAllocationLineResponse(
                row.Id,
                row.InvoiceId,
                row.InvoiceNumber,
                row.AppliedAmount,
                row.InvoiceCurrency,
                row.Total,
                row.PaidAmount,
                row.Total - row.PaidAmount)).ToList());
    }
}
