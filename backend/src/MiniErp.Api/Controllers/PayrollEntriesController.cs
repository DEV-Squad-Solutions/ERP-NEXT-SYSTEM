using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MiniErp.Application.Common.Authentication;
using MiniErp.Api.Extensions;
using MiniErp.Api.Features.EmployeeOpeningBalances.Jobs;
using MiniErp.Api.Features.PayrollEntries.Jobs;
using MiniErp.Application.Common.Models;
using MiniErp.Application.Features.PayrollEntries;

using MiniErp.Application.Features.PayrollReport;

namespace MiniErp.Api.Controllers;

[ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
public sealed class PayrollEntriesController(
    IPayrollEntryService payrollEntryService,
    IPayrollReportService payrollReportService)
    : ApiControllerBase
{
    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpGet]
    [ProducesResponseType<PagedResponse<PayrollEntriesListResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll(
        [FromQuery] PaginationRequest pagination,
        [FromQuery] PayrollEntryFilterRequest filters,
        CancellationToken cancellationToken)
    {
        var result = await payrollEntryService.GetAllAsync(
            pagination,
            filters,
            cancellationToken);
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpGet("{id:int}")]
    [ProducesResponseType<PayrollEntryResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById(
        int id,
        [FromQuery] int? fiscalYearId,
        CancellationToken cancellationToken)
    {
        var result = await payrollEntryService.GetByIdAsync(
            id,
            fiscalYearId,
            cancellationToken);
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpGet("dashboard")]
    [ProducesResponseType<PayrollDashboardResponse>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetDashboard(
        [FromQuery] PayrollDashboardFilterRequest filters,
        CancellationToken cancellationToken)
    {
        var result = await payrollEntryService.GetDashboardAsync(filters, cancellationToken);
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpGet("report")]
    [ProducesResponseType<PayrollReportResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> GetReport(
        [FromQuery] PayrollPeriodReportByDateRangeRequest request,
        [FromQuery] DateOnly? fromDate = null,
        [FromQuery] DateOnly? toDate = null,
        CancellationToken cancellationToken = default)
    {
        // fromDate/toDate is the standard across the API; startDate/endDate
        // stays for existing callers. Either pair fills the same range.
        request = request with
        {
            StartDate = request.StartDate != default
                ? request.StartDate
                : fromDate ?? default,
            EndDate = request.EndDate != default
                ? request.EndDate
                : toDate ?? default,
        };

        var result = await payrollReportService.BuildReportAsync(
            request.StartDate,
            request.EndDate,
            request.EmployeeId,
            request.IsMoved,
            request.WorkPlaceStatus,
            request.PlaceName,
            request.FiscalYearId,
            cancellationToken);
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpPost]
    [ProducesResponseType<PayrollEntryResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create(
        PayrollEntryCreateRequest request,
        CancellationToken cancellationToken)
    {
        var result = await payrollEntryService.AddAsync(request, cancellationToken);

        if (result.IsSuccess)
        {
            var operationId = Guid.NewGuid();
            TryEnqueueRealtime<PayrollEntriesRealtimeJob>(
                "Added",
                result.Value.Id,
                realtime => job => job.ExecuteAsync(realtime),
                operationId: operationId);
        }

        return result.IsFailure
            ? this.ToProblem(result.Errors)
            : CreatedAtAction(
                nameof(GetById),
                new { id = result.Value.Id },
                result.Value);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpPost("out-company")]
    [ProducesResponseType<PayrollEntryResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> CreateOutCompany(
        OutCompanyPayrollEntryRequest request,
        CancellationToken cancellationToken)
    {
        var result = await payrollEntryService.AddOutCompanyAsync(request, cancellationToken);

        if (result.IsSuccess)
        {
            var operationId = Guid.NewGuid();
            TryEnqueueRealtime<PayrollEntriesRealtimeJob>(
                "Added",
                result.Value.Id,
                realtime => job => job.ExecuteAsync(realtime),
                operationId: operationId);
        }

        return result.IsFailure
            ? this.ToProblem(result.Errors)
            : CreatedAtAction(
                nameof(GetById),
                new { id = result.Value.Id },
                result.Value);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpPost("out-company/bulk")]
    [ProducesResponseType<List<PayrollEntryResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> CreateOutCompanyBulk(
        BulkOutCompanyPayrollEntryRequest request,
        CancellationToken cancellationToken)
    {
        var result = await payrollEntryService.AddOutCompanyBulkAsync(request, cancellationToken);

        if (result.IsSuccess)
        {
            var operationId = Guid.NewGuid();
            foreach (var entry in result.Value)
            {
                TryEnqueueRealtime<PayrollEntriesRealtimeJob>(
                    "Added",
                    entry.Id,
                    realtime => job => job.ExecuteAsync(realtime),
                    operationId: operationId);
            }
        }

        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpPost("bulk")]
    [ProducesResponseType<List<PayrollEntryResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> CreateBulk(
        BulkPayrollEntryCreateRequest request,
        CancellationToken cancellationToken)
    {
        var result = await payrollEntryService.AddBulkAsync(request, cancellationToken);

        if (result.IsSuccess)
        {
            foreach (var entry in result.Value)
            {
                TryEnqueueRealtime<PayrollEntriesRealtimeJob>(
                    "Added",
                    entry.Id,
                    realtime => job => job.ExecuteAsync(realtime));
            }
        }

        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpPost("{id:int}/move-salary")]
    [ProducesResponseType<PayrollEntryResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> MoveSalary(
        int id,
        PayrollEntrySalaryPaymentRequest request,
        CancellationToken cancellationToken)
    {
        var result = await payrollEntryService.MoveSalaryForEmployeeAccountAsync(
            id,
            request,
            cancellationToken);

        if (result.IsSuccess)
        {
            var operationId = Guid.NewGuid();
            TryEnqueueRealtime<PayrollEntriesRealtimeJob>(
                "Updated",
                id,
                realtime => job => job.ExecuteAsync(realtime),
                operationId: operationId);

            TryEnqueueRealtime<EmployeeOpeningBalancesRealtimeJob>(
                "Added",
                id,
                realtime => job => job.ExecuteAsync(realtime),
                operationId: operationId);
        }

        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpPost("move-salary/bulk")]
    [HttpPost("bulk/move-salary")]
    [ProducesResponseType<List<PayrollEntryResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> MoveSalaryBulk(
        BulkPayrollEntrySalaryPaymentRequest request,
        CancellationToken cancellationToken)
    {
        var result = await payrollEntryService.MoveSalaryForEmployeeAccountBulkAsync(
            request,
            cancellationToken);

        if (result.IsSuccess)
        {
            foreach (var entry in result.Value)
            {
                TryEnqueueRealtime<PayrollEntriesRealtimeJob>(
                    "Updated",
                    entry.Id,
                    realtime => job => job.ExecuteAsync(realtime));

                TryEnqueueRealtime<EmployeeOpeningBalancesRealtimeJob>(
                    "Added",
                    entry.Id,
                    realtime => job => job.ExecuteAsync(realtime));
            }
        }

        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpPut("{id:int}")]
    [ProducesResponseType<PayrollEntryResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Update(
        int id,
        PayrollEntryUpdateRequest request,
        CancellationToken cancellationToken)
    {
        var result = await payrollEntryService.UpdateAsync(id, request, cancellationToken);
        if (result.IsSuccess)
        {
            TryEnqueueRealtime<PayrollEntriesRealtimeJob>(
                "Updated",
                id,
                realtime => job => job.ExecuteAsync(realtime));
        }
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpPut("bulk")]
    [ProducesResponseType<List<PayrollEntryResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> UpdateBulk(
        BulkPayrollEntryUpdateRequest request,
        CancellationToken cancellationToken)
    {
        var result = await payrollEntryService.UpdateBulkAsync(request, cancellationToken);
        if (result.IsSuccess)
        {
            foreach (var entry in result.Value)
            {
                TryEnqueueRealtime<PayrollEntriesRealtimeJob>(
                    "Updated",
                    entry.Id,
                    realtime => job => job.ExecuteAsync(realtime));
            }
        }
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpPut("out-company/{id:int}")]
    [ProducesResponseType<PayrollEntryResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> UpdateOutCompany(
        int id,
        OutCompanyPayrollEntryUpdateRequest request,
        CancellationToken cancellationToken)
    {
        var result = await payrollEntryService.UpdateOutCompanyAsync(id, request, cancellationToken);
        if (result.IsSuccess)
        {
            TryEnqueueRealtime<PayrollEntriesRealtimeJob>(
                "Updated",
                id,
                realtime => job => job.ExecuteAsync(realtime));
        }
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpPut("out-company/bulk")]
    [ProducesResponseType<List<PayrollEntryResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> UpdateOutCompanyBulk(
        BulkOutCompanyPayrollEntryUpdateRequest request,
        CancellationToken cancellationToken)
    {
        var result = await payrollEntryService.UpdateOutCompanyBulkAsync(request, cancellationToken);
        if (result.IsSuccess)
        {
            foreach (var entry in result.Value)
            {
                TryEnqueueRealtime<PayrollEntriesRealtimeJob>(
                    "Updated",
                    entry.Id,
                    realtime => job => job.ExecuteAsync(realtime));
            }
        }
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpPost("{id:int}/recalculate")]
    [ProducesResponseType<PayrollEntryResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Recalculate(
        int id,
        CancellationToken cancellationToken)
    {
        var result = await payrollEntryService.RecalculateAsync(id, cancellationToken);
        if (result.IsSuccess)
        {
            TryEnqueueRealtime<PayrollEntriesRealtimeJob>(
                "Updated",
                id,
                realtime => job => job.ExecuteAsync(realtime));
        }
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(
        int id,
        CancellationToken cancellationToken)
    {
        var result = await payrollEntryService.DeleteAsync(id, cancellationToken);
        if (result.IsSuccess)
        {
            TryEnqueueRealtime<PayrollEntriesRealtimeJob>(
                "Deleted",
                id,
                realtime => job => job.ExecuteAsync(realtime));
        }
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpDelete("bulk")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> DeleteBulk(
        BulkPayrollEntryDeleteRequest request,
        CancellationToken cancellationToken)
    {
        var result = await payrollEntryService.DeleteBulkAsync(request, cancellationToken);
        if (result.IsSuccess)
        {
            foreach (var id in request.PayrollEntryIds)
            {
                TryEnqueueRealtime<PayrollEntriesRealtimeJob>(
                    "Deleted",
                    id,
                    realtime => job => job.ExecuteAsync(realtime));
            }
        }
        return this.ToActionResult(result);
    }
}
