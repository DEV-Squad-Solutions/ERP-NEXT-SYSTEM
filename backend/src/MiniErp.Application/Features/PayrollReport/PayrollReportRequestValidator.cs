using FluentValidation;

namespace MiniErp.Application.Features.PayrollReport;

public sealed class PayrollPeriodReportByDateRangeRequestValidator
    : AbstractValidator<PayrollPeriodReportByDateRangeRequest>
{
    public PayrollPeriodReportByDateRangeRequestValidator()
    {
        RuleFor(r => r.EffectiveStartDate)
            .NotEmpty()
            .WithMessage("تاريخ البدء مطلوب.");

        RuleFor(r => r.EffectiveEndDate)
            .NotEmpty()
            .WithMessage("تاريخ الانتهاء مطلوب.");

        RuleFor(r => r)
            .Must(r => r.EffectiveStartDate <= r.EffectiveEndDate)
            .WithMessage("تاريخ البدء يجب أن يكون قبل أو يساوي تاريخ الانتهاء.");

        RuleFor(r => r.FiscalYearId)
            .GreaterThan(0)
            .When(r => r.FiscalYearId.HasValue);
    }
}
