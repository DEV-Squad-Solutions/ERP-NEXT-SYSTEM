using MiniErp.Application.Features.CashVouchers;
using MiniErp.Domain.Enums;

namespace MiniErp.Tests.CashManagement;

/// <summary>
/// The number a company trusts: what a receipt settles, what it leaves, and what
/// the invoice says afterwards. Each case checks the invoice's paid and remaining
/// amounts and its status, and that allocation posts no money of its own.
/// </summary>
public sealed class InvoiceReceiptAllocationServiceTests
{
    [Fact]
    public async Task FullPayment_MarksTheInvoicePaid()
    {
        await using var database = await InvoiceReceiptAllocationTestDatabase.CreateAsync();
        var invoice = await database.AddInvoiceAsync("INV-A", 1000m);
        var receipt = await database.AddPostedReceiptAsync("RCV-1", 1000m);
        var service = database.Service;

        var result = await service.AllocateAsync(
            receipt.Id,
            new InvoiceReceiptAllocationRequest(
                [new InvoiceReceiptAllocationLineRequest(invoice.Id, 1000m)]));

        Assert.True(result.IsSuccess);
        Assert.Equal(0m, result.Value.UnallocatedAmount);

        var stored = await database.ReloadInvoiceAsync(invoice.Id);
        Assert.Equal(1000m, stored.PaidAmount);
        Assert.Equal(0m, stored.RemainingAmount);
        Assert.Equal(PaymentStatus.Paid, stored.PaymentStatus);
    }

    [Fact]
    public async Task PartialPayment_MarksTheInvoicePartiallyPaid()
    {
        await using var database = await InvoiceReceiptAllocationTestDatabase.CreateAsync();
        var invoice = await database.AddInvoiceAsync("INV-A", 1000m);
        var receipt = await database.AddPostedReceiptAsync("RCV-1", 1500m);
        var service = database.Service;

        var result = await service.AllocateAsync(
            receipt.Id,
            new InvoiceReceiptAllocationRequest(
                [new InvoiceReceiptAllocationLineRequest(invoice.Id, 400m)]));

        Assert.True(result.IsSuccess);
        Assert.Equal(400m, result.Value.AllocatedAmount);
        Assert.Equal(1100m, result.Value.UnallocatedAmount);

        var stored = await database.ReloadInvoiceAsync(invoice.Id);
        Assert.Equal(400m, stored.PaidAmount);
        Assert.Equal(600m, stored.RemainingAmount);
        Assert.Equal(PaymentStatus.PartiallyPaid, stored.PaymentStatus);
    }

    [Fact]
    public async Task OneReceiptAcrossTwoInvoices_SettlesBoth()
    {
        await using var database = await InvoiceReceiptAllocationTestDatabase.CreateAsync();
        var first = await database.AddInvoiceAsync("INV-A", 1000m);
        var second = await database.AddInvoiceAsync("INV-B", 2000m);
        var receipt = await database.AddPostedReceiptAsync("RCV-1", 1500m);
        var service = database.Service;

        var result = await service.AllocateAsync(
            receipt.Id,
            new InvoiceReceiptAllocationRequest(
            [
                new InvoiceReceiptAllocationLineRequest(first.Id, 1000m),
                new InvoiceReceiptAllocationLineRequest(second.Id, 500m)
            ]));

        Assert.True(result.IsSuccess);
        Assert.Equal(1500m, result.Value.AllocatedAmount);
        Assert.Equal(0m, result.Value.UnallocatedAmount);
        Assert.Equal(2, result.Value.Lines.Count);

        var firstStored = await database.ReloadInvoiceAsync(first.Id);
        Assert.Equal(1000m, firstStored.PaidAmount);
        Assert.Equal(PaymentStatus.Paid, firstStored.PaymentStatus);

        var secondStored = await database.ReloadInvoiceAsync(second.Id);
        Assert.Equal(500m, secondStored.PaidAmount);
        Assert.Equal(1500m, secondStored.RemainingAmount);
        Assert.Equal(PaymentStatus.PartiallyPaid, secondStored.PaymentStatus);
    }

    [Fact]
    public async Task Overpayment_IsRejectedOnTheInvoiceAndOnTheReceipt()
    {
        await using var database = await InvoiceReceiptAllocationTestDatabase.CreateAsync();
        var invoice = await database.AddInvoiceAsync("INV-A", 1000m);
        var other = await database.AddInvoiceAsync("INV-B", 2000m);
        var receipt = await database.AddPostedReceiptAsync("RCV-1", 1500m);
        var service = database.Service;

        var beyondInvoice = await service.AllocateAsync(
            receipt.Id,
            new InvoiceReceiptAllocationRequest(
                [new InvoiceReceiptAllocationLineRequest(invoice.Id, 1200m)]));
        Assert.True(beyondInvoice.IsFailure);
        Assert.Equal(
            "CashVouchers.AllocationExceedsInvoiceRemaining",
            beyondInvoice.Errors[0].Code);

        var beyondReceipt = await service.AllocateAsync(
            receipt.Id,
            new InvoiceReceiptAllocationRequest(
            [
                new InvoiceReceiptAllocationLineRequest(invoice.Id, 1000m),
                new InvoiceReceiptAllocationLineRequest(other.Id, 600m)
            ]));
        Assert.True(beyondReceipt.IsFailure);
        Assert.Equal(
            "CashVouchers.AllocationExceedsVoucher",
            beyondReceipt.Errors[0].Code);

        var stored = await database.ReloadInvoiceAsync(invoice.Id);
        Assert.Equal(0m, stored.PaidAmount);
        Assert.Equal(PaymentStatus.Unpaid, stored.PaymentStatus);
    }

    [Fact]
    public async Task Reversal_PutsTheInvoiceBackAndLeavesTheLedgerAlone()
    {
        await using var database = await InvoiceReceiptAllocationTestDatabase.CreateAsync();
        var invoice = await database.AddInvoiceAsync("INV-A", 1000m);
        var receipt = await database.AddPostedReceiptAsync("RCV-1", 1500m);
        var service = database.Service;

        var journalBefore = await database.CountJournalEntriesAsync();
        var movementsBefore = await database.CountPartnerMovementsAsync();

        var allocated = await service.AllocateAsync(
            receipt.Id,
            new InvoiceReceiptAllocationRequest(
                [new InvoiceReceiptAllocationLineRequest(invoice.Id, 400m)]));
        Assert.True(allocated.IsSuccess);

        // The receipt posted its own money before allocation; allocation adds none.
        Assert.Equal(journalBefore, await database.CountJournalEntriesAsync());
        Assert.Equal(movementsBefore, await database.CountPartnerMovementsAsync());

        var reversed = await service.ReverseAsync(receipt.Id, invoice.Id);

        Assert.True(reversed.IsSuccess);
        Assert.Empty(reversed.Value.Lines);
        Assert.Equal(0m, reversed.Value.AllocatedAmount);

        var stored = await database.ReloadInvoiceAsync(invoice.Id);
        Assert.Equal(0m, stored.PaidAmount);
        Assert.Equal(1000m, stored.RemainingAmount);
        Assert.Equal(PaymentStatus.Unpaid, stored.PaymentStatus);

        Assert.Equal(journalBefore, await database.CountJournalEntriesAsync());
        Assert.Equal(movementsBefore, await database.CountPartnerMovementsAsync());
    }

    [Fact]
    public async Task Allocation_RefusesAnotherPartnersInvoiceAndAnotherCurrency()
    {
        await using var database = await InvoiceReceiptAllocationTestDatabase.CreateAsync();
        var otherPartner = await database.AddInvoiceAsync("INV-X", 500m, partnerId: 2);
        var otherCurrency = await database.AddInvoiceAsync(
            "INV-Y",
            500m,
            currency: CurrencyCode.USD);
        var receipt = await database.AddPostedReceiptAsync("RCV-1", 1000m);
        var service = database.Service;

        var wrongPartner = await service.AllocateAsync(
            receipt.Id,
            new InvoiceReceiptAllocationRequest(
                [new InvoiceReceiptAllocationLineRequest(otherPartner.Id, 100m)]));
        Assert.True(wrongPartner.IsFailure);
        Assert.Equal(
            "CashVouchers.AllocationPartnerMismatch",
            wrongPartner.Errors[0].Code);

        var wrongCurrency = await service.AllocateAsync(
            receipt.Id,
            new InvoiceReceiptAllocationRequest(
                [new InvoiceReceiptAllocationLineRequest(otherCurrency.Id, 100m)]));
        Assert.True(wrongCurrency.IsFailure);
        Assert.Equal(
            "CashVouchers.AllocationCurrencyMismatch",
            wrongCurrency.Errors[0].Code);
    }
}
