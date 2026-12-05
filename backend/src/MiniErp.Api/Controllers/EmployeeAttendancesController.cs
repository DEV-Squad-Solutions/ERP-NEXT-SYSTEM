using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MiniErp.Application.Common.Authentication;
using MiniErp.Api.Extensions;
using MiniErp.Application.Common.Models;
using MiniErp.Application.Features.EmployeeAttendance;

namespace MiniErp.Api.Controllers;

[ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
public sealed class EmployeeAttendancesController(
    IEmployeeAttendanceService employeeAttendanceService)
    : ApiControllerBase
{
    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpGet]
    [ProducesResponseType<PagedResponse<EmployeeAttendanceResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll(
        [FromQuery] PaginationRequest pagination,
        [FromQuery] EmployeeAttendanceFilterRequest filters,
        CancellationToken cancellationToken)
    {
        var result = await employeeAttendanceService.GetAllAsync(
            pagination,
            filters,
            cancellationToken);
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpGet("report")]
    [ProducesResponseType<EmployeeAttendanceReportResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> GetReport(
        [FromQuery] EmployeeAttendanceReportRequest request,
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

        var result = await employeeAttendanceService.GetReportAsync(
            request,
            cancellationToken);
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpGet("select")]
    [ProducesResponseType<IReadOnlyList<SelectResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSelect(CancellationToken cancellationToken)
    {
        var result = await employeeAttendanceService.GetEmployeeSelectAsync(cancellationToken);
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpGet("{id:int}")]
    [ProducesResponseType<EmployeeAttendanceResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById(
        int id,
        [FromQuery] int? fiscalYearId,
        CancellationToken cancellationToken)
    {
        var result = await employeeAttendanceService.GetByIdAsync(
            id,
            fiscalYearId,
            cancellationToken);
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpPost]
    [ProducesResponseType<EmployeeAttendanceResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create(
        EmployeeAttendanceRequest request,
        CancellationToken cancellationToken)
    {
        var result = await employeeAttendanceService.AddAsync(
            request,
            cancellationToken);

        return result.IsFailure
            ? this.ToProblem(result.Errors)
            : CreatedAtAction(
                nameof(GetById),
                new
                {
                    id = result.Value.Id,
                    fiscalYearId = result.Value.FiscalYearId
                },
                result.Value);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpPost("bulk")]
    [ProducesResponseType<List<EmployeeAttendanceResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> CreateBulk(
        BulkEmployeeAttendanceRequest request,
        CancellationToken cancellationToken)
    {
        var result = await employeeAttendanceService.AddBulkAsync(
            request,
            cancellationToken);
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpPut("{id:int}")]
    [ProducesResponseType<EmployeeAttendanceResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Update(
        int id,
        EmployeeAttendanceUpdateRequest request,
        CancellationToken cancellationToken)
    {
        var result = await employeeAttendanceService.UpdateAsync(
            id,
            request,
            cancellationToken);
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpPut("bulk")]
    [ProducesResponseType<List<EmployeeAttendanceResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateBulk(
        BulkEmployeeAttendanceUpdateRequest request,
        CancellationToken cancellationToken)
    {
        var result = await employeeAttendanceService.UpdateBulkAsync(
            request,
            cancellationToken);
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(
        int id,
        CancellationToken cancellationToken)
    {
        var result = await employeeAttendanceService.DeleteAsync(
            id,
            cancellationToken);
        return this.ToActionResult(result);
    }

    [Authorize(Roles = ApplicationRoles.AdminOrAccountant)]
    [HttpDelete("bulk")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteBulk(
        BulkEmployeeAttendanceDeleteRequest request,
        CancellationToken cancellationToken)
    {
        var result = await employeeAttendanceService.DeleteBulkAsync(
            request,
            cancellationToken);
        return this.ToActionResult(result);
    }
}
