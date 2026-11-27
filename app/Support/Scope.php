<?php

namespace App\Support;

use App\Models\Period;
use App\Services\Hauling\Periods;
use Illuminate\Http\Request;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;

/**
 * What a page covers, read from the standard period picker's query (user, 2026-11-03: one time filter everywhere):
 * ?period=<id>, ?view=all, or ?view=range&from=&to=. Pages of the current company (/{company}/…).
 */
class Scope
{
    /**
     * @param  string  $default  what a page opens on: 'month' (the calendar month of the current period, user 2026-11-26: the default of a page that takes a
     *                           range, so a month of two half-month periods reads as one), 'period' (the current one; a page made per period) or 'all' (work lists, so nothing waiting hides)
     * @param  ?callable  $first  for 'all': the earliest date with data, so the label can say from when; null = open-ended
     * @return array{0: string, 1: ?Period, 2: ?string, 3: ?string} view, the period (period view), from, to
     */
    public static function read(Request $request, string $default = 'period', ?callable $first = null): array
    {
        $date = fn (string $key) => preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $request->query($key)) ? $request->query($key) : null;
        if ($default === 'month' && ! $request->filled('view') && ! $request->filled('period')) {
            return self::monthOf(Periods::current()?->starts_on ?? BusinessTime::today());
        }
        $view = in_array($request->query('view'), ['period', 'all', 'range'], true) ? $request->query('view')
            : ($request->filled('period') ? 'period' : $default);
        if ($view === 'range' && ($from = $date('from')) && ($to = $date('to'))) {
            return ['range', null, min($from, $to), max($from, $to)];
        }
        if ($view === 'all') {
            $start = $first ? $first() : null;

            return ['all', null, $start ? substr((string) $start, 0, 10) : null, BusinessTime::today()->toDateString()];
        }
        $period = Periods::find($request->query('period')) ?? Periods::current();

        return ['period', $period, $period?->starts_on->toDateString(), $period?->ends_on->toDateString()];
    }

    /** The calendar month of a day as a range view (capped at today): what a page opens on (see read()'s 'month'). */
    public static function monthOf(CarbonInterface $day): array
    {
        return ['range', null, $day->copy()->startOfMonth()->toDateString(), min($day->copy()->endOfMonth()->toDateString(), BusinessTime::today()->toDateString())];
    }

    /**
     * The code Owner\Figures knows a scope by, when it is one it can work out (salaries and commissions belong to whole periods):
     * the period's own, or `YYYY-MM` for a range that is one calendar month from its first day; null for any other range.
     */
    public static function figuresCode(?Period $period, ?string $from, ?string $to): ?string
    {
        if ($period) {
            return $period->code;
        }
        if (! $from || ! $to) {
            return null;
        }
        [$start, $end] = [Carbon::parse($from), Carbon::parse($to)];

        return $start->day === 1 && $start->format('Y-m') === $end->format('Y-m') ? $start->format('Y-m') : null;
    }

    /** What PeriodPicker shows as its value. */
    public static function prop(string $view, ?Period $period, ?string $from, ?string $to): array
    {
        return [
            'view' => $view, 'period' => $period ? (string) $period->id : null, 'from' => $from, 'to' => $to,
            'label' => match (true) {
                $view === 'all' && ! $from => 'Semua waktu',
                ! $from => 'Belum ada data',
                (bool) $period => "{$period->name} · ".self::span($period->starts_on, $period->ends_on),
                default => ($view === 'all' ? 'Semua waktu · ' : '').self::span(Carbon::parse($from), Carbon::parse($to)),
            },
        ];
    }

    /** Props for a page made per period (slips, payroll, commission): the picker's value and its periods. */
    public static function forPeriod(?Period $period): array
    {
        return ['scope' => self::prop('period', $period, $period?->starts_on->toDateString(), $period?->ends_on->toDateString()), 'choices' => self::periods()];
    }

    /** The company's periods for PeriodPicker, oldest first. */
    public static function periods(): array
    {
        $current = Periods::current()?->id;

        return Period::orderBy('starts_on')->get()->map(fn (Period $p) => [
            'id' => (string) $p->id, 'name' => $p->name, 'from' => $p->starts_on->toDateString(), 'to' => $p->ends_on->toDateString(),
            'closed' => $p->isLocked(), 'started' => $p->starts_on->lte(BusinessTime::today()), 'current' => $p->id === $current,
        ])->all();
    }

    /** "1–27 Okt 2026", "27 Okt–5 Nov 2026", "28 Des 2025–5 Jan 2026". */
    public static function span(Carbon $a, Carbon $b): string
    {
        return match (true) {
            $a->isSameMonth($b) => $a->format('j').'–'.$b->translatedFormat('j M Y'),
            $a->isSameYear($b) => $a->translatedFormat('j M').'–'.$b->translatedFormat('j M Y'),
            default => $a->translatedFormat('j M Y').'–'.$b->translatedFormat('j M Y'),
        };
    }

    /** Limit a query's date column to the scope ('all' with no start = no limit). */
    public static function apply($query, ?string $from, ?string $to, string $column = 'date')
    {
        return $query->when($from, fn ($q) => $q->whereBetween($column, [$from, $to]));
    }
}
