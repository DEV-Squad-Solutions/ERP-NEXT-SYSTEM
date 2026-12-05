namespace MiniErp.Application.Features.PartnerItemReports;

/// <summary>
/// حدود الترقيم لتقرير حركة الأصناف للشريك. الافتراضي 50 والحد الأقصى 100
/// زي باقي قوائم النظام (PaginationRequest.MaxPageSize).
/// </summary>
public static class PartnerItemReportPaging
{
    public const int DefaultPageSize = 50;

    public const int MaxPageSize = 100;
}
