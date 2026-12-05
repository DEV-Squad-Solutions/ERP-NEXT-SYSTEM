using MiniErp.Domain.Enums;

namespace MiniErp.Application.Features.PayrollReport;

public sealed record PayrollPeriodReportByDateRangeRequest(
    DateOnly StartDate,
    DateOnly EndDate,
    int? EmployeeId = null,
    bool? IsMoved = null,
    WorkPlaceStatus? WorkPlaceStatus = null,
    string? PlaceName = null,
    int? FiscalYearId = null,
    DateOnly? FromDate = null,
    DateOnly? ToDate = null)
{
    /// <summary>
    /// fromDate/toDate is the standard across the API; startDate/endDate stays
    /// for existing callers. Either pair describes the same range.
    /// </summary>
    public DateOnly EffectiveStartDate =>
        StartDate != default ? StartDate : FromDate ?? default;

    public DateOnly EffectiveEndDate =>
        EndDate != default ? EndDate : ToDate ?? default;
}
