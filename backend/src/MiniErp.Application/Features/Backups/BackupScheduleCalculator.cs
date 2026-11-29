using MiniErp.Domain.Entities.Backups;

namespace MiniErp.Application.Features.Backups;

/// <summary>
/// Pure schedule maths. Occurrences are local wall-clock slots in the configured time zone,
/// converted to UTC. A slot that does not exist (spring-forward gap) moves to the first valid
/// minute after the gap; a slot that exists twice (fall-back) uses its first instance, so a day
/// never gets more or fewer slots than configured (4 per day for every-6-hours).
/// </summary>
public static class BackupScheduleCalculator
{
    public static TimeZoneInfo ResolveZone(string timeZoneId)
    {
        try { return TimeZoneInfo.FindSystemTimeZoneById(timeZoneId); }
        catch (TimeZoneNotFoundException) { return TimeZoneInfo.Utc; }
        catch (InvalidTimeZoneException) { return TimeZoneInfo.Utc; }
    }

    public static bool IsValidZone(string? timeZoneId)
    {
        if (string.IsNullOrWhiteSpace(timeZoneId)) return false;
        try { TimeZoneInfo.FindSystemTimeZoneById(timeZoneId); return true; }
        catch (TimeZoneNotFoundException) { return false; }
        catch (InvalidTimeZoneException) { return false; }
    }

    /// <summary>First occurrence strictly after <paramref name="afterUtc"/>.</summary>
    public static DateTime NextOccurrenceUtc(BackupSettings settings, DateTime afterUtc)
    {
        var zone = ResolveZone(settings.TimeZoneId);
        var localDay = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(AsUtc(afterUtc), zone)).AddDays(-1);
        for (var i = 0; i < 400; i++)
        {
            foreach (var utc in OccurrencesOnLocalDay(settings, zone, localDay.AddDays(i)))
            {
                if (utc > AsUtc(afterUtc)) return utc;
            }
        }
        throw new InvalidOperationException("No next backup occurrence found.");
    }

    /// <summary>Latest occurrence at or before <paramref name="nowUtc"/>, or null when none in the last 400 days.</summary>
    public static DateTime? LatestOccurrenceAtOrBeforeUtc(BackupSettings settings, DateTime nowUtc)
    {
        var zone = ResolveZone(settings.TimeZoneId);
        var localDay = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(AsUtc(nowUtc), zone));
        for (var i = 0; i < 400; i++)
        {
            var best = OccurrencesOnLocalDay(settings, zone, localDay.AddDays(-i))
                .Where(utc => utc <= AsUtc(nowUtc)).DefaultIfEmpty().Max();
            if (best != default) return best;
        }
        return null;
    }

    /// <summary>All occurrences on one local calendar day, in UTC, ascending.</summary>
    public static IReadOnlyList<DateTime> OccurrencesOnLocalDay(BackupSettings s, TimeZoneInfo zone, DateOnly day)
    {
        var times = new List<TimeSpan>();
        switch (s.Frequency)
        {
            case BackupFrequency.EverySixHours:
                for (var k = 0; k < 4; k++) times.Add(Wrap(s.TimeOfDay + TimeSpan.FromHours(6 * k)));
                break;
            case BackupFrequency.Daily:
                times.Add(s.TimeOfDay);
                break;
            case BackupFrequency.EveryThreeDays:
                var diff = day.DayNumber - s.ThreeDayAnchor.DayNumber;
                if (((diff % 3) + 3) % 3 == 0) times.Add(s.TimeOfDay);
                break;
            case BackupFrequency.Weekly:
                if (day.DayOfWeek == s.WeeklyDay) times.Add(s.TimeOfDay);
                break;
            case BackupFrequency.Monthly:
                var target = Math.Min(Math.Max(s.MonthlyDay, 1), DateTime.DaysInMonth(day.Year, day.Month));
                if (day.Day == target) times.Add(s.TimeOfDay);
                break;
        }
        return times.Select(t => ToUtc(day, t, zone)).Distinct().OrderBy(x => x).ToList();
    }

    private static TimeSpan Wrap(TimeSpan t) => TimeSpan.FromTicks(((t.Ticks % TimeSpan.TicksPerDay) + TimeSpan.TicksPerDay) % TimeSpan.TicksPerDay);

    private static DateTime ToUtc(DateOnly day, TimeSpan time, TimeZoneInfo zone)
    {
        var local = DateTime.SpecifyKind(day.ToDateTime(TimeOnly.MinValue) + time, DateTimeKind.Unspecified);
        if (zone.IsInvalidTime(local))
        {
            // Spring-forward gap: use the first valid minute after the gap.
            while (zone.IsInvalidTime(local)) local = local.AddMinutes(1);
        }
        if (zone.IsAmbiguousTime(local))
        {
            var offsets = zone.GetAmbiguousTimeOffsets(local);
            var first = offsets.Max();
            return DateTime.SpecifyKind(local - first, DateTimeKind.Utc);
        }
        return DateTime.SpecifyKind(TimeZoneInfo.ConvertTimeToUtc(local, zone), DateTimeKind.Utc);
    }

    private static DateTime AsUtc(DateTime d) => d.Kind == DateTimeKind.Utc ? d : DateTime.SpecifyKind(d, DateTimeKind.Utc);
}
