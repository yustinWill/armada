<?php

namespace App\Support;

use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;

/**
 * The server keeps instants in UTC and each viewer sees them in their own zone (user, 2026-11-03). Turning an instant
 * into a business DATE (a work order's day, the current period, "today", a document number's month) uses one zone for
 * everyone, config('app.business_timezone') (WITA), so the same job never lands on different days for different people.
 */
final class BusinessTime
{
    public static function zone(): string
    {
        return config('app.business_timezone');
    }

    /** Today in the business zone, as a date (midnight, app zone) that compares with the date columns. */
    public static function today(): Carbon
    {
        return Carbon::parse(Carbon::now(self::zone())->toDateString());
    }

    /** Past its due date: the due day itself may still be paid on time, so late starts the day after (user, 2026-12-01). */
    public static function overdue(?CarbonInterface $due): bool
    {
        return $due !== null && $due->lt(self::today());
    }

    /** A wall-clock time in the business zone ("2026-10-01 10:00") as a UTC instant: sample data, imports. */
    public static function at(string $local): Carbon
    {
        return Carbon::parse($local, self::zone())->utc();
    }

    /** The business date an instant falls on. */
    public static function date(?CarbonInterface $instant): ?string
    {
        return $instant?->copy()->setTimezone(self::zone())->toDateString();
    }

    /** The business date an instant falls on, formatted ("3 Nov 2026"): for dates of instants, never their time. */
    public static function day(?CarbonInterface $instant, string $format = 'j M Y'): ?string
    {
        return $instant?->copy()->setTimezone(self::zone())->translatedFormat($format);
    }

    /** An instant for the page: UTC ISO, which the browser shows in the viewer's zone (lib/format stamp/clock). */
    public static function iso(?CarbonInterface $instant): ?string
    {
        return $instant?->toIso8601ZuluString();
    }

    /** A date-time typed in the viewer's zone (a datetime-local field) as a UTC instant. */
    public static function fromClient(?string $local): ?Carbon
    {
        return filled($local) ? Carbon::parse($local, self::clientZone())->utc() : null;
    }

    /** An instant as the viewer's datetime-local value (for an edit form). */
    public static function toClient(?CarbonInterface $instant): string
    {
        return $instant ? $instant->copy()->setTimezone(self::clientZone())->format('Y-m-d\TH:i') : '';
    }

    /** The viewer's zone, from the `tz` cookie the app sets on load; the business zone until it has. */
    public static function clientZone(): string
    {
        $tz = request()?->cookie('tz');

        return is_string($tz) && in_array($tz, timezone_identifiers_list(), true) ? $tz : self::zone();
    }
}
