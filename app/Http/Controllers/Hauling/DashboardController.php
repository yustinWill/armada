<?php

namespace App\Http\Controllers\Hauling;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Invoice;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Trip;
use App\Models\Period;
use App\Services\Hauling\Periods;
use App\Services\Hauling\TruckProfit;
use App\Services\Hauling\TruckStatus;
use Carbon\CarbonPeriod;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Inertia\Inertia;

/**
 * The hauling Dasbor (called by the base DashboardController for HL). Its figures cover a scope the user picks
 * (user, 2026-10-30): one period (default the current one), all time, or a date range. What is true right now
 * (surat tugas on the road, claims waiting, open receivables, each truck's status) does not depend on it.
 */
class DashboardController extends Controller
{
    /** Spans longer than this are charted per month instead of per day. */
    private const DAILY_UP_TO = 62;

    public function __invoke(Request $request, Company $company)
    {
        [$view, $period, $from, $to] = self::scope($request);
        $rows = $from ? ($period ? TruckProfit::forPeriod($period) : TruckProfit::forRange($company->id, $from, $to)) : collect();
        $tolerance = Setting::for($company->id)->fuel_tolerance_pct;

        return Inertia::render('hauling/dashboard', [
            'scope' => self::scopeProp($view, $period, $from, $to),
            'periods' => self::periods(),
            'kpis' => [
                'trips' => $rows->sum('trips'), 'tonnes' => round($rows->sum('tonnes')), 'trucks' => $rows->where('trips', '>', 0)->count(),
                'income' => round($rows->sum('income')), 'profit' => round($rows->sum('profit')), 'lossTrucks' => $rows->where('profit', '<', 0)->count(),
                'fuelVariance' => $rows->sum('standard_liters') ? ($rows->sum('fuel_liters') - $rows->sum('standard_liters')) / $rows->sum('standard_liters') : 0,
                'fuelLiters' => round($rows->sum('fuel_liters')),
                // right now, whatever the scope
                'openTrips' => Trip::where('status', 'open')->count(),
                'pendingClaims' => FuelClaim::where('status', 'pending')->count(),
                'receivable' => round(Invoice::withSum('payments', 'amount')->get()->sum(fn (Invoice $i) => max(0, $i->amount - $i->payments_sum_amount))),
            ],
            'chart' => $from ? $this->chart($from, $to) : ['by' => 'day', 'points' => []],
            'compare' => $from ? $this->compare($company, $view, $period, $from, $to) : null,
            'pendingClaims' => FuelClaim::with('truck', 'driver')->withCount('trips')->where('status', 'pending')
                ->orderByRaw('(port_liters + wsta_liters) / NULLIF(standard_liters, 0) DESC')->limit(6)->get()
                ->map(fn (FuelClaim $c) => [
                    'id' => $c->id, 'date' => $c->date->translatedFormat('j M'), 'truck' => $c->truck->code, 'driver' => $c->driver->name,
                    'variance' => $c->variance(), 'over' => $c->isOver($tolerance), 'amount' => $c->amount,
                    'liters' => $c->liters(), 'standard' => $c->standard_liters, 'trips' => $c->trips_count,
                ]),
            'trucks' => TruckStatus::all($rows),
            'tolerance' => $tolerance,
        ]);
    }

    /** "1–27 Okt 2026", "13 Sep–30 Okt 2026", "20 Des 2026–5 Jan 2027": a month or year written once when shared. */
    public static function span(Carbon $a, Carbon $b): string
    {
        return match (true) {
            $a->isSameMonth($b) => $a->format('j').'–'.$b->translatedFormat('j M Y'),
            $a->isSameYear($b) => $a->translatedFormat('j M').'–'.$b->translatedFormat('j M Y'),
            default => $a->translatedFormat('j M Y').'–'.$b->translatedFormat('j M Y'),
        };
    }

    /** Every period of the company for the picker, oldest first, with its state (current = the latest started). */
    public static function periods(): array
    {
        $current = Periods::current()?->id;

        return Period::orderBy('starts_on')->get()->map(fn (Period $p) => [
            'id' => (string) $p->id, 'name' => $p->name, 'from' => $p->starts_on->toDateString(), 'to' => $p->ends_on->toDateString(),
            'closed' => (bool) $p->closed_at, 'started' => $p->starts_on->lte(today()), 'current' => $p->id === $current,
        ])->all();
    }

    /** What PeriodPicker shows as its value. */
    public static function scopeProp(string $view, ?Period $period, ?string $from, ?string $to): array
    {
        return [
            'view' => $view, 'period' => $period ? (string) $period->id : null, 'from' => $from, 'to' => $to,
            'label' => match (true) {
                ! $from => 'Belum ada data',
                (bool) $period => "{$period->name} · ".self::span($period->starts_on, $period->ends_on),
                default => ($view === 'all' ? 'Semua waktu · ' : '').self::span(Carbon::parse($from), Carbon::parse($to)),
            },
        ];
    }

    /** @return array{0: string, 1: ?Period, 2: ?string, 3: ?string} view, the period (period view), from, to */
    public static function scope(Request $request): array
    {
        $date = fn (string $key) => preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $request->query($key)) ? $request->query($key) : null;
        $view = in_array($request->query('view'), ['period', 'all', 'range'], true) ? $request->query('view') : 'period';
        if ($view === 'range' && ($from = $date('from')) && ($to = $date('to'))) {
            return ['range', null, min($from, $to), max($from, $to)];
        }
        if ($view === 'all') {
            $first = Trip::where('status', 'done')->min('date');

            return ['all', null, $first ? substr((string) $first, 0, 10) : null, today()->toDateString()];
        }
        $period = Periods::find($request->query('period')) ?? Periods::current();

        return ['period', $period, $period?->starts_on->toDateString(), $period?->ends_on->toDateString()];
    }

    /**
     * The same totals for what came just before (user, 2026-10-30): the previous period, or an equally long range ending
     * the day before; none for all time. Null when there is nothing before.
     */
    private function compare(Company $company, string $view, ?Period $period, string $from, string $to): ?array
    {
        if ($view === 'all') {
            return null;
        }
        if ($period) {
            $before = Period::where('starts_on', '<', $period->starts_on->toDateString())->orderByDesc('starts_on')->first();
            if (! $before) {
                return null;
            }
            [$rows, $label] = [TruckProfit::forPeriod($before), "{$before->name} · ".self::span($before->starts_on, $before->ends_on)];
        } else {
            $length = Carbon::parse($from)->diffInDays(Carbon::parse($to));
            $end = Carbon::parse($from)->subDay();
            $start = $end->copy()->subDays($length);
            [$rows, $label] = [TruckProfit::forRange($company->id, $start->toDateString(), $end->toDateString()), self::span($start, $end)];
        }

        return ['label' => $label, 'trips' => $rows->sum('trips'), 'tonnes' => round($rows->sum('tonnes')), 'income' => round($rows->sum('income')), 'profit' => round($rows->sum('profit'))];
    }

    /** Tonnes, trips and income per day, or per month for long spans. */
    private function chart(string $from, string $to): array
    {
        $days = Trip::where('status', 'done')->whereBetween('date', [$from, $to])
            ->groupBy('date')->selectRaw('date, SUM(billed_kg) / 1000 t, COUNT(*) n, SUM(income) income')->get()
            ->keyBy(fn ($r) => $r->date->toDateString());
        $monthly = Carbon::parse($from)->diffInDays(Carbon::parse($to)) + 1 > self::DAILY_UP_TO;
        $buckets = [];
        foreach (CarbonPeriod::create($from, $to) as $d) {
            $key = $monthly ? $d->format('Y-m') : $d->toDateString();
            $buckets[$key] ??= ['label' => $monthly ? $d->translatedFormat('M Y') : $d->format('j/n'), 't' => 0, 'trips' => 0, 'income' => 0];
            $r = $days[$d->toDateString()] ?? null;
            $buckets[$key]['t'] += (float) ($r->t ?? 0);
            $buckets[$key]['trips'] += (int) ($r->n ?? 0);
            $buckets[$key]['income'] += (float) ($r->income ?? 0);
        }

        return ['by' => $monthly ? 'month' : 'day', 'points' => array_values(array_map(fn ($b) => ['t' => round($b['t'], 1), 'income' => round($b['income'])] + $b, $buckets))];
    }
}
