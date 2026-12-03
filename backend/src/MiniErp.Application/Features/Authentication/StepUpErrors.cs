using MiniErp.Application.Common.Results;

namespace MiniErp.Application.Features.Authentication;

public static class StepUpErrors
{
    public static Error StepUpRequired() =>
        Error.Forbidden(
            "Security.StepUpRequired",
            "هذا الإجراء حساس ويتطلب تأكيد اسم المستخدم وكلمة المرور قبل التنفيذ.");

    public static Error AdminRequired() =>
        Error.Forbidden(
            "Security.StepUpAdminRequired",
            "تأكيد الإجراءات الحساسة يتطلب حساب مدير النظام.");

    public static Error InvalidAction() =>
        Error.Validation(
            "Security.StepUpInvalidAction",
            "نوع الإجراء المطلوب تأكيده غير صالح.");
}
