<?php

namespace App\Services\Hauling;

use App\Models\Company;
use App\Models\Hauling\Expense;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\Workshop\WorkOrder;
use App\Support\BusinessTime;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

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
     * @return array<int, list<array{date: string, status: string, trips: int, job: ?string}>> keyed by truck id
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
            $spans = ($jobs[$truck->code] ?? collect())->map(fn (WorkOrder $wo) => [BusinessTime::date($wo->in_at), $wo->out_at ? BusinessTime::date($wo->out_at) : $today, $wo->number]);
            for ($d = Carbon::parse($from); $d->toDateString() <= $to; $d->addDay()) {
                $day = $d->toDateString();
                $n = $trips[$truck->id.'|'.$day] ?? 0;
                $job = $spans->first(fn ($s) => $s[0] <= $day && $s[1] >= $day)[2] ?? null;
                $out[$truck->id][] = ['date' => $day, 'trips' => $n, 'job' => $job,
                    'status' => $n ? 'trip' : ($job ? 'workshop' : ($day > $today ? 'future' : 'idle'))];
            }
        }

        return $out;
    }

    /** Fewer trucks than this that ran are no fleet to compare with. */
    private const PEERS = 3;

    /** Days in the workshop from which they are a cause of their own. */
    private const LONG_JOB = 3;

    /**
     * The truck's waterfall and its causes, against the fleet: the median per rit of every truck that ran in the scope,
     * scaled to this truck's rit. Leasing is never compared: few trucks have one, and it runs whether or not they do.
     *
     * @param  Collection<int, array>  $rows  TruckProfit rows of the scope, keyed by truck id
     * @param  list<array{status: string}>  $days  this truck's days()
     */
    public static function explain(Truck $truck, Collection $rows, array $days, string $from, string $to): array
    {
        $row = $rows[$truck->id] ?? null;
        if (! $row) {
            return ['steps' => [], 'causes' => [], 'profit' => null, 'estimate' => 0, 'days' => []];
        }
        $ran = $rows->filter(fn ($r) => $r['trips'] > 0);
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
        // `fleet`: the impact is the difference with the fleet's median, else the amount itself
        $compared = ! $fleet ? collect() : collect([
            ['title' => "{$trips} rit", 'note' => 'median armada '.number_format($medianTrips, 0, ',', '.').' rit'.($why ? ' · '.implode(', ', $why) : ''),
                'impact' => ($trips - $medianTrips) * $margin],
            ['title' => 'Pendapatan '.$rp($row['income']), 'note' => 'armada '.$rp($bench('income')).' untuk '.$trips.' rit', 'impact' => $row['income'] - $bench('income')],
            ['title' => 'Solar '.($row['standard_liters'] > 0 ? sprintf('%+.0f%%', $row['fuel_variance'] * 100).' dari standar' : $rp($row['fuel'])),
                'note' => $rp($row['fuel']).' · armada '.$rp($bench('fuel')), 'impact' => $bench('fuel') - $row['fuel']],
            ['title' => 'Bengkel '.$rp($row['workshop']), 'note' => 'armada '.$rp($bench('workshop')).' untuk '.$trips.' rit', 'impact' => $bench('workshop') - $row['workshop']],
            ['title' => 'Biaya lain '.$rp($row['other']), 'note' => 'armada '.$rp($bench('other')), 'impact' => $bench('other') - $row['other']],
        ])->map(fn ($c) => $c + ['fleet' => true]);
        $causes = $compared->concat(array_filter([
            $row['leasing'] > 0 ? ['title' => 'Leasing '.$rp($row['leasing']), 'note' => 'dihitung jalan atau tidak', 'impact' => -$row['leasing'], 'fleet' => false] : null,
            $estimate > 0 ? ['title' => 'Bengkel belum ditagih ± '.$rp($estimate), 'note' => $open->pluck('number')->join(', ').' masih di bengkel', 'impact' => -$estimate, 'fleet' => false] : null,
        ]))->map(fn ($c) => ['impact' => round($c['impact'], 2)] + $c);

        // a loss is explained by what cost it most, a profit by what earned it most
        $loss = $row['profit'] - $estimate < 0;
        $causes = $causes->filter(fn ($c) => $loss ? $c['impact'] < 0 : $c['impact'] > 0)->sortBy(fn ($c) => $loss ? $c['impact'] : -$c['impact'])->values();
        // a long stay in the workshop comes first in a loss: what it cost isn't a figure in Laba per Truk, so it claims none
        if ($loss && $workshop >= self::LONG_JOB) {
            $causes->prepend(['title' => "{$workshop} hari di bengkel", 'note' => "dari {$past} hari yang sudah lewat · ".collect($days)->pluck('job')->filter()->unique()->join(', '), 'impact' => null, 'fleet' => false]);
        }
        $causes = $causes->take(3)->values();

        return [
            'steps' => $steps, 'causes' => $causes->all(), 'profit' => (float) $row['profit'], 'estimate' => $estimate,
            'fleetProfit' => $fleet ? (float) $ran->pluck('profit')->median() : null, 'occupancy' => (float) $row['occupancy'],
            'days' => array_map(fn ($d) => $d + ['label' => Carbon::parse($d['date'])->translatedFormat('j M')], $days),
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
