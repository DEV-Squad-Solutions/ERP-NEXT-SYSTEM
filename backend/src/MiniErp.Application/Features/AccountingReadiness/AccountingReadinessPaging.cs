namespace MiniErp.Application.Features.AccountingReadiness;

/// <summary>
/// حدود الترقيم لتقرير جاهزية المحاسبة. الافتراضي 50 والحد الأقصى 100
/// زي باقي قوائم النظام (PaginationRequest.MaxPageSize).
/// </summary>
public static class AccountingReadinessPaging
{
    public const int DefaultPageSize = 50;

    public const int MaxPageSize = 100;
}
