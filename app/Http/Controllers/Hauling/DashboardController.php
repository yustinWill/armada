<?php

namespace App\Http\Controllers\Hauling;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Invoice;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\Period;
use App\Services\Hauling\Activity;
use App\Services\Hauling\Productivity;
use App\Services\Hauling\TruckProfit;
use App\Services\Hauling\TruckStatus;
use App\Services\Hauling\TruckStory;
use App\Support\Access;
use App\Support\BusinessTime;
use App\Support\Scope;
use Carbon\CarbonPeriod;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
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

    /** Aktivitas: the Dasbor's feed in full, 30 at a time ("Lebih lama" asks for the rows before the last one shown), one kind or all. */
    public function activity(Request $request, Company $company)
    {
        $kind = in_array($request->query('jenis'), Activity::KINDS, true) ? $request->query('jenis') : null;
        $before = rescue(fn () => $request->query('sebelum') ? Carbon::parse($request->query('sebelum')) : null, report: false);
        $items = Activity::latest(31, $before, $kind);

        return Inertia::render('hauling/activity', [
            'items' => $items->take(30)->values(), 'more' => $items->count() > 30, 'kind' => $kind, 'before' => $before ? $request->query('sebelum') : null,
        ]);
    }

    public function __invoke(Request $request, Company $company)
    {
        [$view, $period, $from, $to] = Scope::read($request, 'month', first: fn () => Trip::where('status', 'done')->min('date'));
        $rows = $from ? ($period ? TruckProfit::forPeriod($period) : TruckProfit::forRange($company->id, $from, $to)) : collect();
        $tolerance = Setting::for($company->id)->fuel_tolerance_pct;
        // laba is for the roles with reports (user, 2026-12-01): a Kasir sees the work, not what a truck earned
        $costs = Access::allows($request->user(), $company, 'reports');
        $compare = $from ? $this->compare($company, $view, $period, $from, $to) : null;
        if ($compare && ! $costs) {
            $compare['profit'] = null;
        }

        return Inertia::render('hauling/dashboard', [
            'scope' => Scope::prop($view, $period, $from, $to),
            'periods' => Scope::periods(),
            'kpis' => [
                'trips' => $rows->sum('trips'), 'tonnes' => round($rows->sum('tonnes')), 'trucks' => $rows->where('trips', '>', 0)->count(),
                'income' => round($rows->sum('income')), 'profit' => $costs ? round($rows->sum('profit')) : null, 'lossTrucks' => $costs ? $rows->where('profit', '<', 0)->count() : 0,
                'fuelVariance' => $rows->sum('standard_liters') ? ($rows->sum('fuel_liters') - $rows->sum('standard_liters')) / $rows->sum('standard_liters') : 0,
                'fuelLiters' => round($rows->sum('fuel_liters')),
                // right now, whatever the scope
                ...$this->now(Setting::for($company->id)),
            ],
            'chart' => $from ? $this->chart($from, $to) : ['by' => 'day', 'points' => []],
            // where the money went, what the routes earned and which trucks burn above standard, in the scope (user, 2026-11-26)
            'money' => $costs ? collect(['income', 'wages', 'fuel', 'workshop', 'other', 'leasing', 'profit'])->mapWithKeys(fn ($k) => [$k => round($rows->sum($k))]) : null,
            'routes' => $this->routeIncome($from, $to),
            // the drivers who hauled most in the scope (user, 2026-11-27: here, not on the owner's Ringkasan)
            'drivers' => $this->drivers($company, $from, $to),
            'fuelByTruck' => $rows->where('standard_liters', '>', 0)->where('fuel_variance', '>', 0)->sortByDesc('fuel_variance')->take(8)->values()
                ->map(fn ($r) => ['truck' => $r['truck'], 'variance' => round($r['fuel_variance'], 4), 'liters' => round($r['fuel_liters'] - $r['standard_liters'])]),
            'truckProfit' => $costs ? $this->truckProfit($rows) : null,
            'compare' => $compare,
            ...$this->fleet($company, $rows, $from, $to),
            'activity' => Activity::latest(6),
            'trucks' => TruckStatus::all($rows, $costs),
            'tolerance' => $tolerance,
        ]);
    }

    /** Laba per truk that ran in the scope, best first; over ten trucks it is the best seven and the worst three, so the losers are never cut off. */
    private function truckProfit(Collection $rows): array
    {
        $ran = $rows->where('trips', '>', 0)->sortByDesc('profit')->values();
        $shown = $ran->count() > 10 ? $ran->take(7)->concat($ran->slice(-3)) : $ran;

        return [
            'total' => $ran->count(), 'loss' => $ran->where('profit', '<', 0)->count(), 'avg' => $ran->count() ? round($ran->avg('profit')) : 0,
            'rows' => $shown->map(fn ($r) => ['id' => $r['truck_id'], 'truck' => $r['truck'], 'profit' => round($r['profit']), 'income' => round($r['income']), 'trips' => $r['trips']])->values(),
        ];
    }

    /** The routes that earned most in the scope: trips, tonnes and income. */
    private function routeIncome(?string $from, ?string $to): array
    {
        if (! $from) {
            return [];
        }
        $rows = Trip::where('status', 'done')->whereBetween('date', [$from, $to])->groupBy('route_id')
            ->selectRaw('route_id, COUNT(*) trips, SUM(billed_kg) kg, SUM(income) income')->orderByDesc('income')->limit(8)->get();
        $routes = \App\Models\Hauling\Route::whereIn('id', $rows->pluck('route_id'))->get()->keyBy('id');

        return $rows->map(fn ($r) => ['id' => $r->route_id, 'code' => $routes[$r->route_id]->code, 'trips' => (int) $r->trips,
            'tonnes' => round($r->kg / 1000, 1), 'income' => (float) $r->income])->all();
    }

    /** The "Saat ini" counts with what makes them actionable: how long the oldest waits, what is over, what is overdue. */
    private function now(Setting $s): array
    {
        $open = Trip::where('status', 'open')->with('truck:id,code', 'driver')->orderBy('created_at')->get();
        $late = $open->filter(fn ($t) => $t->created_at->lt(now()->subDay()));
        $pending = FuelClaim::where('status', 'pending')->withCount('trips')->with('truck:id,code', 'driver')->get();
        $over = $pending->filter(fn (FuelClaim $c) => $c->isOver($s));
        $unpaid = Invoice::withSum('payments', 'amount')->with('customer')->get()->map(fn (Invoice $i) => ['i' => $i, 'left' => max(0, $i->amount - $i->payments_sum_amount)])->where('left', '>', 0);
        $overdue = $unpaid->filter(fn ($u) => BusinessTime::overdue($u['i']->due_on));
        $today = BusinessTime::today();

        return [
            'openTrips' => $open->count(), 'openOldest' => BusinessTime::iso($open->first()?->created_at),
            'openLate' => $late->count(),
            'pendingClaims' => $pending->count(), 'pendingAmount' => round($pending->sum('amount')),
            'pendingOver' => $over->count(), 'pendingOldest' => $pending->min('date')?->translatedFormat('j M'),
            'receivable' => round($unpaid->sum('left')), 'receivableCustomers' => $unpaid->pluck('i.customer_id')->unique()->count(),
            'overdue' => round($overdue->sum('left')), 'overdueInvoices' => $overdue->count(),
            // the named items behind the counts, for "Perlu tindakan": five of each, the worst first (user, 2026-11-27)
            'todo' => [
                'trips' => $late->take(5)->map(fn (Trip $t) => ['id' => $t->id, 'number' => $t->number, 'truck' => $t->truck?->code, 'driver' => $t->driver?->name, 'since' => BusinessTime::iso($t->created_at)])->values(),
                'claims' => $over->sortByDesc(fn (FuelClaim $c) => $c->excessAmount($s))->take(5)
                    ->map(fn (FuelClaim $c) => ['id' => $c->id, 'number' => $c->number, 'truck' => $c->truck?->code, 'driver' => $c->driver?->name, 'variance' => round($c->variance(), 4), 'excess' => round($c->excessAmount($s))])->values(),
                'invoices' => $overdue->sortBy(fn ($u) => $u['i']->due_on->toDateString())->take(5)
                    ->map(fn ($u) => ['id' => $u['i']->id, 'number' => $u['i']->number, 'customer' => $u['i']->customer?->name, 'left' => round($u['left']), 'late' => (int) $u['i']->due_on->diffInDays($today)])->values(),
            ],
        ];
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
            [$rows, $label] = [TruckProfit::forPeriod($before), "{$before->name} · ".Scope::span($before->starts_on, $before->ends_on)];
        } else {
            $length = Carbon::parse($from)->diffInDays(Carbon::parse($to));
            $end = Carbon::parse($from)->subDay();
            $start = $end->copy()->subDays($length);
            [$rows, $label] = [TruckProfit::forRange($company->id, $start->toDateString(), $end->toDateString()), Scope::span($start, $end)];
        }

        return ['label' => $label, 'trips' => $rows->sum('trips'), 'tonnes' => round($rows->sum('tonnes')), 'income' => round($rows->sum('income')), 'profit' => round($rows->sum('profit'))];
    }

    /** The fleet's truck-days per date, and what each day was made of (the calendar). The per-truck grid is Kinerja Truk's. */
    private function fleet(Company $company, Collection $rows, ?string $from, ?string $to): array
    {
        if (! $from || $rows->isEmpty()) {
            return ['fleetDays' => [], 'dayDetail' => (object) []];
        }
        $fleet = Truck::whereIn('id', $rows->keys())->get();
        $days = TruckStory::days($company->id, $from, $to, $fleet);
        $count = fn ($list) => collect(['trip', 'workshop', 'idle'])->mapWithKeys(fn ($s) => [$s => collect($list)->where('status', $s)->count()])->all();

        return [
            'dayDetail' => TruckStory::dayDetail($company->id, $from, $to, $fleet, $days),
            'fleetDays' => collect($days)->flatten(1)->where('status', '!=', 'future')->groupBy('date')->sortKeys()
                ->map(fn ($list, $date) => ['date' => $date, 'label' => Carbon::parse($date)->translatedFormat('j M'), 'rit' => (int) collect($list)->sum(fn ($r) => $r['trips'] ?? 0)] + $count($list))->values(),
        ];
    }

    /** The five drivers with most finished rit in the scope (ties by tonnes), and how many drove at all. */
    private function drivers(Company $company, ?string $from, ?string $to): array
    {
        $all = $from ? Productivity::byDriverIn($company->id, $from, $to)->sortByDesc(fn ($r) => [$r['trips'], $r['tonnes']])->values() : collect();

        return [
            'total' => $all->count(), 'avgTrips' => round((float) $all->avg('trips'), 1),
            'top' => $all->take(5)->map(fn ($r) => \Illuminate\Support\Arr::only($r, ['driver_id', 'driver', 'trips', 'tonnes', 'income', 'days', 'trucks']))->values(),
        ];
    }

    /** Tonnes, trips and income per day, or per month for long spans. */
    private function chart(string $from, string $to): array
    {
        $days = Trip::where('status', 'done')->whereBetween('date', [$from, $to])
            ->groupBy('date')->selectRaw('date, SUM(billed_kg) / 1000.0 t, COUNT(*) n, SUM(income) income')->get()
            ->keyBy(fn ($r) => $r->date->toDateString());
        $monthly = Carbon::parse($from)->diffInDays(Carbon::parse($to)) + 1 > self::DAILY_UP_TO;
        $buckets = [];
        foreach (CarbonPeriod::create($from, $to) as $d) {
            $key = $monthly ? $d->format('Y-m') : $d->toDateString();
            $buckets[$key] ??= ['label' => $monthly ? $d->translatedFormat('M Y') : $d->format('j/n'), 'from' => $d->toDateString(), 'to' => ($monthly ? $d->copy()->endOfMonth() : $d)->toDateString(), 't' => 0, 'trips' => 0, 'income' => 0];
            $r = $days[$d->toDateString()] ?? null;
            $buckets[$key]['t'] += (float) ($r->t ?? 0);
            $buckets[$key]['trips'] += (int) ($r->n ?? 0);
            $buckets[$key]['income'] += (float) ($r->income ?? 0);
        }

        return ['by' => $monthly ? 'month' : 'day', 'points' => array_values(array_map(fn ($b) => ['t' => round($b['t'], 1), 'income' => round($b['income'])] + $b, $buckets))];
    }
}
