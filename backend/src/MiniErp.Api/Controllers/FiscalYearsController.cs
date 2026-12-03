using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MiniErp.Api.Extensions;
using MiniErp.Api.Features.FiscalYears.Jobs;
using MiniErp.Application.Common.Models;
using MiniErp.Application.Features.FiscalYears;

namespace MiniErp.Api.Controllers;

[ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
public sealed class FiscalYearsController(IFiscalYearService fiscalYearService)
    : ApiControllerBase
{
    public const string StepUpHeader = "X-Step-Up-Confirmation";

    private IActionResult? RequireStepUp(string action, int targetId)
    {
        var stepUp = HttpContext.RequestServices
            .GetRequiredService<MiniErp.Application.Common.Abstractions.IStepUpConfirmationService>();
        var token = Request.Headers[StepUpHeader].FirstOrDefault();
        return stepUp.Validate(token, action, targetId)
            ? null
            : this.ToActionResult(
                MiniErp.Application.Common.Results.Result.Failure(
                    MiniErp.Application.Features.Authentication.StepUpErrors.StepUpRequired()));
    }

    [HttpGet]
    [ProducesResponseType<PagedResponse<FiscalYearResponse>>(
        StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll(
        [FromQuery] PaginationRequest pagination,
        [FromQuery] FiscalYearFilterRequest filters,
        CancellationToken cancellationToken)
    {
        var result = await fiscalYearService.GetAllAsync(
            pagination,
            filters,
            cancellationToken);
        return this.ToActionResult(result);
    }

    [HttpGet("select")]
    [ProducesResponseType<IReadOnlyList<FiscalYearSelectResponse>>(
        StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSelect(
        CancellationToken cancellationToken)
    {
        var result = await fiscalYearService.GetSelectAsync(cancellationToken);
        return this.ToActionResult(result);
    }

    [HttpGet("current")]
    [ProducesResponseType<FiscalYearResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetCurrent(
        CancellationToken cancellationToken)
    {
        var result = await fiscalYearService.GetCurrentAsync(cancellationToken);
        return this.ToActionResult(result);
    }

    [HttpGet("{id:int}")]
    [ProducesResponseType<FiscalYearResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById(
        int id,
        CancellationToken cancellationToken)
    {
        var result = await fiscalYearService.GetByIdAsync(
            id,
            cancellationToken);
        return this.ToActionResult(result);
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("{id:int}/set-current")]
    [ProducesResponseType<FiscalYearResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> SetCurrent(
        int id,
        CancellationToken cancellationToken)
    {
        var result = await fiscalYearService.SetCurrentAsync(
            id,
            cancellationToken);
        if (result.IsSuccess)
        {
            TryEnqueueRealtime<FiscalYearsRealtimeJob>(
                "CurrentChanged",
                id,
                realtime => job => job.ExecuteAsync(realtime));
        }

        return this.ToActionResult(result);
    }

    [Authorize(Roles = "Admin")]
    [HttpPost]
    [ProducesResponseType<FiscalYearResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create(
        FiscalYearRequest request,
        CancellationToken cancellationToken)
    {
        var result = await fiscalYearService.AddAsync(
            request,
            cancellationToken);
        if (result.IsSuccess)
        {
            TryEnqueueRealtime<FiscalYearsRealtimeJob>(
                "Added",
                result.Value.Id,
                realtime => job => job.ExecuteAsync(realtime));
        }

        return result.IsFailure
            ? this.ToProblem(result.Errors)
            : CreatedAtAction(
                nameof(GetById),
                new { id = result.Value.Id },
                result.Value);
    }

    [Authorize(Roles = "Admin")]
    [HttpPut("{id:int}")]
    [ProducesResponseType<FiscalYearResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Update(
        int id,
        FiscalYearUpdateRequest request,
        CancellationToken cancellationToken)
    {
        var result = await fiscalYearService.UpdateAsync(
            id,
            request,
            cancellationToken);
        if (result.IsSuccess)
        {
            TryEnqueueRealtime<FiscalYearsRealtimeJob>(
                "Updated",
                id,
                realtime => job => job.ExecuteAsync(realtime));
        }

        return this.ToActionResult(result);
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("{id:int}/close")]
    [ProducesResponseType<FiscalYearResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Close(
        int id,
        CancellationToken cancellationToken)
    {
        var result = await fiscalYearService.CloseAsync(
            id,
            cancellationToken);
        if (result.IsSuccess)
        {
            TryEnqueueRealtime<FiscalYearsRealtimeJob>(
                "Closed",
                id,
                realtime => job => job.ExecuteAsync(realtime));
        }

        return this.ToActionResult(result);
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("{id:int}/reopen")]
    [ProducesResponseType<FiscalYearResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Reopen(
        int id,
        CancellationToken cancellationToken)
    {
        var result = await fiscalYearService.ReopenAsync(
            id,
            cancellationToken);
        if (result.IsSuccess)
        {
            TryEnqueueRealtime<FiscalYearsRealtimeJob>(
                "Reopened",
                id,
                realtime => job => job.ExecuteAsync(realtime));
        }

        return this.ToActionResult(result);
    }

    [Authorize(Roles = "Admin")]
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(
        int id,
        CancellationToken cancellationToken)
    {
        var stepUpFailure = RequireStepUp("fiscal-years.delete", id);
        if (stepUpFailure is not null)
        {
            return stepUpFailure;
        }

        var result = await fiscalYearService.DeleteAsync(
            id,
            cancellationToken);
        if (result.IsSuccess)
        {
            TryEnqueueRealtime<FiscalYearsRealtimeJob>(
                "Deleted",
                id,
                realtime => job => job.ExecuteAsync(realtime));
        }

        return this.ToActionResult(result);
    }

    [Authorize(Roles = "Admin")]
    [HttpGet("{id:int}/delete-review")]
    [ProducesResponseType<FiscalYearDeleteReviewResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetDeleteReview(
        int id,
        CancellationToken cancellationToken)
    {
        var result = await fiscalYearService.GetDeleteReviewAsync(
            id,
            cancellationToken);
        return this.ToActionResult(result);
    }

    [Authorize(Roles = "Admin")]
    [HttpGet("deleted")]
    [ProducesResponseType<IReadOnlyList<FiscalYearResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetDeleted(
        CancellationToken cancellationToken)
    {
        var result = await fiscalYearService.GetDeletedAsync(cancellationToken);
        return this.ToActionResult(result);
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("{id:int}/restore")]
    [ProducesResponseType<FiscalYearResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Restore(
        int id,
        CancellationToken cancellationToken)
    {
        var stepUpFailure = RequireStepUp("fiscal-years.restore", id);
        if (stepUpFailure is not null)
        {
            return stepUpFailure;
        }

        var result = await fiscalYearService.RestoreAsync(
            id,
            cancellationToken);
        if (result.IsSuccess)
        {
            TryEnqueueRealtime<FiscalYearsRealtimeJob>(
                "Restored",
                id,
                realtime => job => job.ExecuteAsync(realtime));
        }

        return this.ToActionResult(result);
    }
}
