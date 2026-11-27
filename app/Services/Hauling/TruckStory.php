<?php

namespace App\Services\Hauling;

use App\Models\Company;
use App\Models\Hauling\Expense;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\Period;
use App\Models\Workshop\WorkOrder;
use App\Support\BusinessTime;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Why a truck made or lost money in a scope, and what happened to it day by day (user, 2026-11-24).
 * Every rupiah comes from its Laba per Truk row (TruckProfit), so the story never disagrees with the report; the one
 * addition is the running total of a work order still open, which Hauling is billed only when the truck goes out.
 */
class TruckStory
{
    /**
     * Each day of [from, to] per truck: trip (a finished trip that day, as Laba per Truk's active days), workshop (a
     * Bengkel job open that day), idle, or future. Two queries for any number of trucks.
     *
     * @param  Collection<int, Truck>  $trucks
     * @return array<int, list<array{date: string, status: string, trips: int, job: ?string, since: ?string, until: ?string}>> keyed by truck id (since = the day it went in, until = the day it came out, null while still in)
     */
    public static function days(int $company, string $from, string $to, Collection $trucks): array
    {
        $trips = Trip::withoutGlobalScopes()->where('company_id', $company)->where('status', 'done')->whereIn('truck_id', $trucks->pluck('id'))
            ->whereBetween('date', [$from, $to])->get(['truck_id', 'date'])
            ->groupBy(fn (Trip $t) => $t->truck_id.'|'.$t->date->toDateString())->map->count();
        $jobs = self::jobs($trucks, $from, $to)->groupBy(fn (WorkOrder $wo) => $wo->vehicle->code);
        $today = BusinessTime::today()->toDateString();

        $out = [];
        foreach ($trucks as $truck) {
            $spans = ($jobs[$truck->code] ?? collect())->map(fn (WorkOrder $wo) => [BusinessTime::date($wo->in_at), $wo->out_at ? BusinessTime::date($wo->out_at) : $today, $wo->number, $wo->out_at ? BusinessTime::date($wo->out_at) : null]);
            for ($d = Carbon::parse($from); $d->toDateString() <= $to; $d->addDay()) {
                $day = $d->toDateString();
                $n = $trips[$truck->id.'|'.$day] ?? 0;
                [$since, , $job, $until] = $spans->first(fn ($s) => $s[0] <= $day && $s[1] >= $day) ?? [null, null, null, null];
                $out[$truck->id][] = ['date' => $day, 'trips' => $n, 'job' => $job, 'since' => $since, 'until' => $until,
                    'status' => $n ? 'trip' : ($job ? 'workshop' : ($day > $today ? 'future' : 'idle'))];
            }
        }

        return $out;
    }

    /** A span longer than this keeps only counts per truck: a cell per day would not fit. */
    public const GRID_UP_TO = 62;

    /**
     * Every truck's days in the span with its okupansi and laba (TruckProfit rows), most occupied first: the truck × day grid of
     * Kinerja Truk. `$days` is `days()` of those trucks when the caller already has it.
     */
    public static function grid(int $company, Collection $rows, string $from, string $to, ?array $days = null): Collection
    {
        $days ??= self::days($company, $from, $to, Truck::whereIn('id', $rows->keys())->get());
        $count = fn ($list) => collect(['trip', 'workshop', 'idle'])->mapWithKeys(fn ($s) => [$s => collect($list)->where('status', $s)->count()])->all();
        $daily = Carbon::parse($from)->diffInDays(Carbon::parse($to)) + 1 <= self::GRID_UP_TO;

        return $rows->sortByDesc(fn ($r) => [$r['occupancy'], $r['profit']])->values()->map(fn ($r) => Arr::only($r, ['truck_id', 'truck', 'partner', 'trips', 'profit', 'occupancy'])
            + ['days' => $count($days[$r['truck_id']] ?? []), 'cells' => $daily ? array_map(fn ($d) => Arr::only($d, ['date', 'status', 'trips', 'job']), $days[$r['truck_id']] ?? []) : []]);
    }

    /**
     * What happened on each date (user, 2026-11-26: a click on a day of the fleet calendar opens it): the finished trips with their
     * truck, driver and route, and the trucks with a Bengkel job open that day (and whether they ran too). Keyed by date; $days is
     * days()'s result for the same trucks.
     *
     * @param  Collection<int, Truck>  $trucks
     * @return array<string, array{trips?: list<array>, workshop?: list<array>}>
     */
    public static function dayDetail(int $company, string $from, string $to, Collection $trucks, array $days): array
    {
        $plain = fn ($q) => $q->withoutGlobalScopes();
        $out = [];
        $trips = Trip::withoutGlobalScopes()->with(['truck' => $plain, 'driver' => $plain, 'route' => $plain])
            ->where('company_id', $company)->where('status', 'done')->whereIn('truck_id', $trucks->pluck('id'))->whereBetween('date', [$from, $to])
            ->orderBy('date')->orderBy('number')->get();
        foreach ($trips as $t) {
            $out[$t->date->toDateString()]['trips'][] = [
                'id' => $t->id, 'number' => $t->number, 'truck_id' => $t->truck_id, 'truck' => $t->truck?->code, 'driver_id' => $t->driver_id,
                'driver' => $t->driver?->label, 'route' => $t->route?->code, 'tonnes' => round(($t->billed_kg ?? 0) / 1000, 1),
            ];
        }
        $code = $trucks->pluck('code', 'id');
        foreach ($days as $truckId => $list) {
            foreach ($list as $d) {
                if ($d['job']) {
                    $out[$d['date']]['workshop'][] = ['truck_id' => $truckId, 'truck' => $code[$truckId] ?? null, 'job' => $d['job'], 'since' => $d['since'], 'until' => $d['until'], 'ran' => $d['status'] === 'trip'];
                }
            }
        }

        return $out;
    }

    /** Fewer other trucks than this that ran are nothing to compare with. */
    private const PEERS = 3;

    /** Days in the workshop from which they are a cause of their own. */
    private const LONG_JOB = 3;

    /**
     * The truck's waterfall and its causes, against the other trucks: the median per rit of every other one that ran in the
     * scope (own and mitra; `peers` lists them), scaled to this truck's rit. Leasing is never compared: few trucks have one, and it runs whether or not they do.
     *
     * @param  Collection<int, array>  $rows  TruckProfit rows of the scope, keyed by truck id
     * @param  list<array{status: string}>  $days  this truck's days()
     */
    public static function explain(Truck $truck, Collection $rows, array $days, string $from, string $to): array
    {
        $row = $rows[$truck->id] ?? null;
        if (! $row) {
            return ['steps' => [], 'causes' => [], 'profit' => null, 'estimate' => 0, 'days' => [], 'parts' => []];
        }
        $ran = $rows->filter(fn ($r) => $r['trips'] > 0 && $r['truck_id'] !== $truck->id);
        $fleet = $ran->count() >= self::PEERS;
        $perRit = fn (string $k) => (float) $ran->map(fn ($r) => $r[$k] / $r['trips'])->median();
        $trips = $row['trips'];
        $bench = fn (string $k) => $perRit($k) * $trips;
        // the bill lands on the day the truck goes out, today at the earliest: a past scope has nothing to estimate
        $open = $to >= BusinessTime::today()->toDateString() ? self::jobs(collect([$truck]), $from, $to)->whereNull('out_at') : collect();
        $estimate = (float) $open->sum('total');

        $steps = collect(['income', 'wages', 'fuel', 'workshop', 'other', 'leasing'])
            ->map(fn ($k) => ['key' => $k, 'amount' => (float) $row[$k], 'fleet' => $fleet && $k !== 'leasing' ? round($bench($k), 2) : null])->all();
        if ($estimate > 0) {
            $steps[] = ['key' => 'estimate', 'amount' => $estimate, 'fleet' => null];
        }

        $count = fn (string $status) => count(array_filter($days, fn ($d) => $d['status'] === $status));
        $workshop = $count('workshop');
        $past = count(array_filter($days, fn ($d) => $d['status'] !== 'future'));
        $medianTrips = (float) $ran->pluck('trips')->median();
        $margin = $perRit('income') - $perRit('wages') - $perRit('fuel') - $perRit('workshop') - $perRit('other');
        $rp = fn (float $v) => 'Rp '.number_format(abs($v), 0, ',', '.');
        $why = array_filter([
            $workshop && $workshop < self::LONG_JOB ? "{$workshop} hari di bengkel" : null,
            $count('idle') >= 3 ? "{$count('idle')} hari nganggur" : null,
        ]);
        // `fleet`: the impact is the difference with the other trucks' median, else the amount itself
        $compared = ! $fleet ? collect() : collect([
            ['key' => 'trips', 'title' => "{$trips} rit", 'note' => 'median truk lain '.number_format($medianTrips, 0, ',', '.').' rit'.($why ? ' · '.implode(', ', $why) : ''),
                'impact' => ($trips - $medianTrips) * $margin],
            ['key' => 'income', 'title' => 'Pendapatan '.$rp($row['income']), 'note' => 'truk lain '.$rp($bench('income')).' untuk '.$trips.' rit', 'impact' => $row['income'] - $bench('income')],
            ['key' => 'fuel', 'title' => 'Solar '.($row['standard_liters'] > 0 ? sprintf('%+.0f%%', $row['fuel_variance'] * 100).' dari standar' : $rp($row['fuel'])),
                'note' => $rp($row['fuel']).' · truk lain '.$rp($bench('fuel')), 'impact' => $bench('fuel') - $row['fuel']],
            ['key' => 'workshop', 'title' => 'Bengkel '.$rp($row['workshop']), 'note' => 'truk lain '.$rp($bench('workshop')).' untuk '.$trips.' rit', 'impact' => $bench('workshop') - $row['workshop']],
            ['key' => 'other', 'title' => 'Biaya lain '.$rp($row['other']), 'note' => 'truk lain '.$rp($bench('other')), 'impact' => $bench('other') - $row['other']],
        ])->map(fn ($c) => $c + ['fleet' => true]);
        $causes = $compared->concat(array_filter([
            $row['leasing'] > 0 ? ['key' => 'leasing', 'title' => 'Leasing '.$rp($row['leasing']), 'note' => 'dihitung jalan atau tidak', 'impact' => -$row['leasing'], 'fleet' => false] : null,
            $estimate > 0 ? ['key' => 'estimate', 'title' => 'Bengkel belum ditagih ± '.$rp($estimate), 'note' => $open->pluck('number')->join(', ').' masih di bengkel', 'impact' => -$estimate, 'fleet' => false] : null,
        ]))->map(fn ($c) => ['impact' => round($c['impact'], 2)] + $c);

        // a loss is explained by what cost it most, a profit by what earned it most
        $loss = $row['profit'] - $estimate < 0;
        $causes = $causes->filter(fn ($c) => $loss ? $c['impact'] < 0 : $c['impact'] > 0)->sortBy(fn ($c) => $loss ? $c['impact'] : -$c['impact'])->values();
        // a long stay in the workshop comes first in a loss: what it cost isn't a figure in Laba per Truk, so it claims none
        if ($loss && $workshop >= self::LONG_JOB) {
            $causes->prepend(['key' => 'days', 'title' => "{$workshop} hari di bengkel", 'note' => "dari {$past} hari yang sudah lewat · ".collect($days)->pluck('job')->filter()->unique()->join(', '), 'impact' => null, 'fleet' => false]);
        }
        $causes = $causes->take(3)->values();

        return [
            'steps' => $steps, 'parts' => self::parts($truck, $from, $to, $open), 'trips' => $trips, 'medianTrips' => $fleet ? $medianTrips : null, 'margin' => $fleet ? round($margin, 2) : null,
            'peers' => $fleet ? $ran->map(fn ($r) => collect($r)->only('truck', 'trips', 'income', 'wages', 'fuel', 'workshop', 'other', 'profit')->all())->values()->all() : [],
            'causes' => $causes->all(), 'profit' => (float) $row['profit'], 'estimate' => $estimate,
            'fleetProfit' => $fleet ? (float) $ran->pluck('profit')->median() : null, 'occupancy' => (float) $row['occupancy'],
            'days' => array_map(fn ($d) => $d + ['label' => Carbon::parse($d['date'])->translatedFormat('j M')], $days),
        ];
    }

    /**
     * The records each waterfall step adds up from: a step's rows sum to its amount.
     *
     * @param  Collection<int, WorkOrder>  $open  the jobs estimated
     * @return array<string, list<array{title: string, note: string, amount: float, href: ?string}>>
     */
    private static function parts(Truck $truck, string $from, string $to, Collection $open): array
    {
        $day = fn ($d) => Carbon::parse($d)->translatedFormat('j M');
        $l = fn (float $v) => number_format($v, 0, ',', '.').' L';
        $in = fn ($q) => $q->where('truck_id', $truck->id)->whereBetween('date', [$from, $to])->orderBy('date')->orderBy('number')->get();
        $trips = $in(Trip::with('route.origin', 'route.destination', 'driver')->where('status', 'done'));
        $trip = fn (Trip $t, float $amount) => ['title' => $t->number, 'amount' => $amount, 'href' => route('hauling.trips.show', ['trip' => $t->id]),
            'note' => "{$day($t->date)} · {$t->route->origin->name} → {$t->route->destination->name} · ".number_format($t->billed_kg / 1000, 1, ',', '.')." t · {$t->driver->name}"];
        $expenses = $in(Expense::query());
        $expense = fn (Expense $e) => ['title' => $e->kind === 'workshop' ? ($e->note ?: $e->number) : Expense::KINDS[$e->kind], 'note' => "{$day($e->date)} · ".($e->kind === 'workshop' ? $e->number : ($e->note ?: $e->number)),
            'amount' => $e->amount, 'href' => null];

        // as TruckProfit: a closed period's leasing as charged, the open ones' share of the month, together at most the sisa
        $left = $truck->leasing_left > 0 ? $truck->leasing_left : INF;
        $charged = DB::table('hauling_leasing_charges')->where('truck_id', $truck->id)->pluck('amount', 'period_id');
        $periods = Period::withoutGlobalScopes()->where('company_id', $truck->company_id)->where('starts_on', '<=', $to)->where('ends_on', '>=', $from)->orderBy('starts_on')->get();
        $leasing = $periods->map(function (Period $p) use ($truck, $charged, &$left) {
            if ($p->leasing_charged_at) {
                return ['title' => $p->name, 'note' => 'dicatat saat periode dikunci', 'amount' => (float) ($charged[$p->id] ?? 0), 'href' => null];
            }
            $amount = min($truck->leasing_per_month * $p->monthShare(), $left);
            $left -= $amount;

            return ['title' => $p->name, 'note' => ($p->monthShare() < 1 ? 'separuh' : 'seluruh').' leasing bulanan Rp '.number_format($truck->leasing_per_month, 0, ',', '.'), 'amount' => $amount, 'href' => null];
        });
        if ($periods->isEmpty()) {
            $leasing->push(['title' => 'Leasing bulanan', 'note' => 'belum ada periode di rentang ini', 'amount' => min($truck->leasing_per_month, $left), 'href' => null]);
        }

        return [
            'income' => $trips->map(fn (Trip $t) => $trip($t, $t->income))->all(),
            'wages' => $trips->map(fn (Trip $t) => $trip($t, $t->wage))->all(),
            'fuel' => $in(FuelClaim::withCount('trips'))->map(fn (FuelClaim $c) => ['title' => $c->number, 'amount' => $c->amount, 'href' => route('hauling.fuel-claims.show', ['claim' => $c->id]),
                'note' => "{$day($c->date)} · {$l($c->liters())}, standar {$l($c->standard_liters)} (".sprintf('%+.0f%%', $c->variance() * 100).") · {$c->trips_count} rit"])->all(),
            'workshop' => $expenses->where('kind', 'workshop')->map($expense)->values()->all(),
            'other' => $expenses->where('kind', '!=', 'workshop')->map($expense)->values()->all(),
            'leasing' => $leasing->filter(fn ($r) => $r['amount'] > 0)->values()->all(),
            'estimate' => $open->map(fn (WorkOrder $wo) => ['title' => $wo->number, 'note' => ($wo->complaint ?: 'tanpa keluhan tercatat').' · sejak '.$day(BusinessTime::date($wo->in_at)), 'amount' => (float) $wo->total, 'href' => null])->values()->all(),
        ];
    }

    /**
     * What happened, oldest first: trips, jobs in and out of the Bengkel (with the days spent), fuel claims and costs.
     *
     * @return list<array{date: string, at: string, kind: string, title: string, note: string, href: ?string, tonnes?: float, income?: float}>
     */
    public static function events(Truck $truck, string $from, string $to): array
    {
        $rp = fn (float $v) => 'Rp '.number_format($v, 0, ',', '.');
        $day = fn ($d) => Carbon::parse($d)->translatedFormat('j M');
        $today = BusinessTime::today()->toDateString();
        $out = collect();

        Trip::with('route.origin', 'route.destination', 'driver')->where('truck_id', $truck->id)->whereBetween('date', [$from, $to])->orderBy('date')->orderBy('number')->get()
            ->each(fn (Trip $t) => $out->push(['date' => $t->date->toDateString(), 'kind' => $t->status === 'cancelled' ? 'batal' : ($t->status === 'done' ? 'trip' : 'jalan'),
                'title' => "{$t->number} · {$t->route->origin->name} → {$t->route->destination->name}",
                'note' => match ($t->status) {
                    'done' => number_format($t->billed_kg / 1000, 1, ',', '.')." t · pendapatan {$rp($t->income)} · sopir {$t->driver->name}",
                    'cancelled' => "batal · uang jalan {$rp($t->advance)} kembali",
                    default => "berangkat, belum tiba · sopir {$t->driver->name}",
                }, 'href' => route('hauling.trips.show', ['trip' => $t->id])] + ($t->status === 'done' ? ['tonnes' => $t->billed_kg / 1000, 'income' => $t->income] : [])));

        foreach (self::jobs(collect([$truck]), $from, $to) as $wo) {
            $in = BusinessTime::date($wo->in_at);
            $left = $wo->out_at && BusinessTime::date($wo->out_at) <= $to;
            $until = $left ? BusinessTime::date($wo->out_at) : min($to, $today); // the scope's end when it stayed longer
            $n = (int) Carbon::parse($in)->diffInDays(Carbon::parse($until)) + 1;
            if ($in >= $from) {
                $out->push(['date' => $in, 'kind' => 'masuk', 'title' => "Masuk bengkel · {$wo->number}", 'note' => $wo->complaint ?: 'tanpa keluhan tercatat', 'href' => null]);
            }
            $out->push($left
                ? ['date' => $until, 'kind' => 'keluar', 'title' => "Keluar bengkel · {$wo->number}", 'note' => "{$n} hari di bengkel · tagihan {$rp($wo->total)}", 'href' => null]
                : ['date' => $until, 'kind' => 'bengkel', 'title' => "Masih di bengkel · {$wo->number}", 'note' => "{$n} hari sejak {$day($in)} · ".match (true) {
                    $wo->out_at !== null => "keluar {$day(BusinessTime::date($wo->out_at))}",
                    $to < $today => 'belum keluar sampai hari ini',
                    $wo->total > 0 => "perkiraan {$rp($wo->total)} belum ditagih",
                    default => 'belum ada barang atau jasa dicatat',
                }, 'href' => null]);
        }

        FuelClaim::withCount('trips')->where('truck_id', $truck->id)->whereBetween('date', [$from, $to])->get()
            ->each(fn (FuelClaim $c) => $out->push(['date' => $c->date->toDateString(), 'kind' => 'solar', 'title' => "Klaim solar {$c->number}",
                'note' => "{$c->trips_count} rit · ".sprintf('%+.0f%%', $c->variance() * 100).' dari standar · '.strtolower(FuelClaim::STATUSES[$c->status]),
                'href' => route('hauling.fuel-claims.show', ['claim' => $c->id])]));

        Expense::where('truck_id', $truck->id)->whereNull('work_order_id')->whereBetween('date', [$from, $to])->get()
            ->each(fn (Expense $e) => $out->push(['date' => $e->date->toDateString(), 'kind' => 'biaya', 'title' => Expense::KINDS[$e->kind].' · '.$rp($e->amount),
                'note' => $e->note ?: $e->number, 'href' => null]));

        $order = ['masuk' => 0, 'jalan' => 1, 'trip' => 1, 'batal' => 1, 'solar' => 2, 'biaya' => 3, 'keluar' => 4, 'bengkel' => 5];

        return $out->sortBy(fn ($e) => $e['date'].$order[$e['kind']])->values()->map(fn ($e) => ['at' => $day($e['date'])] + $e)->all();
    }

    /** The Bengkel jobs on these trucks (matched by code, as WorkshopBilling bills them) that overlap [from, to]. */
    private static function jobs(Collection $trucks, string $from, string $to): Collection
    {
        return WorkOrder::withoutGlobalScopes()->with(['vehicle' => fn ($q) => $q->withoutGlobalScopes()])
            ->whereHas('company', fn ($q) => $q->where('code', Company::WORKSHOP))
            ->whereHas('vehicle', fn ($q) => $q->withoutGlobalScopes()->where('type', 'internal')->whereIn('code', $trucks->pluck('code')))
            ->whereNull('source')->where('in_at', '<=', BusinessTime::at("{$to} 23:59:59"))
            ->where(fn ($q) => $q->whereNull('out_at')->orWhere('out_at', '>=', BusinessTime::at("{$from} 00:00:00")))->orderBy('in_at')->get();
    }
}
