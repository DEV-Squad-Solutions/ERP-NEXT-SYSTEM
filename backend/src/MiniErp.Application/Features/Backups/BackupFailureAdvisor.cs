namespace MiniErp.Application.Features.Backups;

/// <summary>Turns a raw backup error into a short Arabic explanation and next step. Pure text matching, no secrets.</summary>
public static class BackupFailureAdvisor
{
    public static string? Explain(string? errorDetails)
    {
        if (string.IsNullOrWhiteSpace(errorDetails)) return null;
        var e = errorDetails;
        bool Has(string s) => e.Contains(s, StringComparison.OrdinalIgnoreCase);

        if (e.StartsWith("Note:", StringComparison.Ordinal))
            return "تنبيه: أمر BACKUP الأصلي مرفوض على هذه الاستضافة، فتمت النسخة بنوع \"من داخل التطبيق\" بنجاح وتحوّلت الإعدادات له تلقائياً. هذه النسخة للأرشيف والاسترجاع اليدوي ولا تُستعاد من التطبيق.";
        if (Has("BACKUP DATABASE") && (Has("permission") || Has("denied")) || Has("Msg 262") || Has("Msg 3201") || Has("Cannot open backup device")
            || Has("Operating system error 5") || Has("Operating system error 3") || Has("operating system error 2") || Has("Directory lookup"))
            return "السبب: الاستضافة (SQL Server المشترك) لا تسمح بأمر BACKUP أو لا تسمح بالكتابة على قرص السيرفر. الحل: نوع النسخة \"من داخل التطبيق\" لا يحتاج هذه الصلاحية، والتطبيق يحوّل له تلقائياً.";
        if (Has("EncryptionKey") || Has("encryption key") || Has("key file") || Has("CryptographicException"))
            return "السبب: مفتاح التشفير غير جاهز أو غير صالح. الحل: من صفحة النسخ الاحتياطي أنشئ مفتاح التشفير أولاً ثم أعد المحاولة.";
        if (Has("UnauthorizedAccessException") || Has("Access to the path") || Has("denied access"))
            return "السبب: التطبيق لا يملك صلاحية الكتابة في مجلد النسخ. الحل: أعطِ حساب التطبيق صلاحية الكتابة على مجلد النسخ (LocalRoot) أو غيّر مساره.";
        if (Has("IOException") && (Has("disk") || Has("space")) || Has("not enough space"))
            return "السبب: المساحة ممتلئة أو المجلد غير متاح. الحل: أفرغ مساحة أو غيّر مجلد النسخ.";
        if (Has("Timeout") || Has("timed out"))
            return "السبب: انتهت مهلة الاتصال بقاعدة البيانات. الحل: أعد المحاولة، وإن تكرر فالقاعدة كبيرة على هذه الاستضافة.";
        if (Has("Interrupted"))
            return "السبب: توقفت الخدمة قبل اكتمال النسخة (إعادة تشغيل). الحل: لا إجراء، النسخة التالية تعمل طبيعياً.";
        if (Has("Drive:") && !Has("Local:"))
            return "السبب: فشل الرفع إلى Google Drive فقط. الحل: راجع ربط Google Drive. النسخة المحلية سليمة.";
        return "تعذر تحديد السبب تلقائياً. أرسل نص الخطأ الظاهر في الصف للمطور.";
    }
}
