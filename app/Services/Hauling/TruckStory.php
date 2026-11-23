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

    /**
     * The truck's waterfall and its causes, against the fleet: the median per rit of every truck that ran in the scope,
     * scaled to this truck's rit (leasing is fixed, so it is compared with the fleet's median leasing).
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
        $perRit = fn (string $k) => $ran->isEmpty() ? 0.0 : (float) $ran->map(fn ($r) => $r[$k] / $r['trips'])->median();
        $trips = $row['trips'];
        $bench = fn (string $k) => $k === 'leasing' ? (float) $rows->pluck('leasing')->median() : $perRit($k) * $trips;
        $open = self::jobs(collect([$truck]), $from, $to)->whereNull('out_at');
        $estimate = (float) $open->sum('total');

        $steps = collect(['income', 'wages', 'fuel', 'workshop', 'other', 'leasing'])
            ->map(fn ($k) => ['key' => $k, 'amount' => (float) $row[$k], 'fleet' => round($bench($k), 2)])->all();
        if ($estimate > 0) {
            $steps[] = ['key' => 'estimate', 'amount' => $estimate, 'fleet' => null];
        }

        $count = fn (string $status) => count(array_filter($days, fn ($d) => $d['status'] === $status));
        $medianTrips = (float) $ran->pluck('trips')->median();
        $margin = $perRit('income') - $perRit('wages') - $perRit('fuel') - $perRit('workshop') - $perRit('other');
        $rp = fn (float $v) => 'Rp '.number_format(abs($v), 0, ',', '.');
        $why = array_filter([
            $count('workshop') ? "{$count('workshop')} hari di bengkel" : null,
            $count('idle') >= 3 ? "{$count('idle')} hari nganggur" : null,
        ]);
        $causes = collect([
            ['title' => "{$trips} rit", 'note' => 'median armada '.number_format($medianTrips, 0, ',', '.').' rit'.($why ? ' · '.implode(', ', $why) : ''),
                'impact' => ($trips - $medianTrips) * $margin],
            ['title' => 'Pendapatan '.$rp($row['income']), 'note' => 'armada '.$rp($bench('income')).' untuk '.$trips.' rit', 'impact' => $row['income'] - $bench('income')],
            ['title' => 'Solar '.($row['standard_liters'] > 0 ? sprintf('%+.0f%%', $row['fuel_variance'] * 100).' dari standar' : $rp($row['fuel'])),
                'note' => $rp($row['fuel']).' · armada '.$rp($bench('fuel')), 'impact' => $bench('fuel') - $row['fuel']],
            ['title' => 'Bengkel '.$rp($row['workshop']), 'note' => 'armada '.$rp($bench('workshop')).' untuk '.$trips.' rit', 'impact' => $bench('workshop') - $row['workshop']],
            ['title' => 'Biaya lain '.$rp($row['other']), 'note' => 'armada '.$rp($bench('other')), 'impact' => $bench('other') - $row['other']],
            ['title' => 'Leasing '.$rp($row['leasing']), 'note' => 'tetap jalan walau tidak jalan · median armada '.$rp($bench('leasing')), 'impact' => $bench('leasing') - $row['leasing']],
            $estimate > 0 ? ['title' => 'Bengkel belum ditagih ± '.$rp($estimate), 'note' => $open->pluck('number')->join(', ').' masih di bengkel', 'impact' => -$estimate] : null,
        ])->filter()->map(fn ($c) => ['impact' => round($c['impact'], 2)] + $c);

        // a loss is explained by what cost it most, a profit by what earned it most
        $loss = $row['profit'] - $estimate < 0;
        $causes = $causes->filter(fn ($c) => $loss ? $c['impact'] < 0 : $c['impact'] > 0)->sortBy(fn ($c) => $loss ? $c['impact'] : -$c['impact'])->take(3)->values();

        return [
            'steps' => $steps, 'causes' => $causes->all(), 'profit' => (float) $row['profit'], 'estimate' => $estimate,
            'fleetProfit' => (float) $ran->pluck('profit')->median(), 'occupancy' => (float) $row['occupancy'],
            'days' => array_map(fn ($d) => $d + ['label' => Carbon::parse($d['date'])->translatedFormat('j M')], $days),
        ];
    }

    /**
     * What happened, oldest first: trips, jobs in and out of the Bengkel (with the days spent), fuel claims and costs.
     *
     * @return list<array{date: string, at: string, kind: string, title: string, note: string, href: ?string}>
     */
    public static function events(Truck $truck, string $from, string $to): array
    {
        $rp = fn (float $v) => 'Rp '.number_format($v, 0, ',', '.');
        $day = fn ($d) => Carbon::parse($d)->translatedFormat('j M');
        $out = collect();

        Trip::with('route.origin', 'route.destination', 'driver')->where('truck_id', $truck->id)->whereBetween('date', [$from, $to])->orderBy('date')->orderBy('number')->get()
            ->each(fn (Trip $t) => $out->push(['date' => $t->date->toDateString(), 'kind' => $t->status === 'cancelled' ? 'batal' : ($t->status === 'done' ? 'trip' : 'jalan'),
                'title' => "{$t->number} · {$t->route->origin->name} → {$t->route->destination->name}",
                'note' => match ($t->status) {
                    'done' => number_format($t->billed_kg / 1000, 1, ',', '.')." t · pendapatan {$rp($t->income)} · sopir {$t->driver->name}",
                    'cancelled' => "batal · uang jalan {$rp($t->advance)} kembali",
                    default => "berangkat, belum tiba · sopir {$t->driver->name}",
                }, 'href' => route('hauling.trips.show', ['trip' => $t->id])]));

        foreach (self::jobs(collect([$truck]), $from, $to) as $wo) {
            $in = BusinessTime::date($wo->in_at);
            $until = $wo->out_at ? BusinessTime::date($wo->out_at) : BusinessTime::today()->toDateString();
            $n = (int) Carbon::parse($in)->diffInDays(Carbon::parse($until)) + 1;
            if ($in >= $from) {
                $out->push(['date' => $in, 'kind' => 'masuk', 'title' => "Masuk bengkel · {$wo->number}", 'note' => $wo->complaint ?: 'tanpa keluhan tercatat', 'href' => null]);
            }
            $out->push($wo->out_at
                ? ['date' => $until, 'kind' => 'keluar', 'title' => "Keluar bengkel · {$wo->number}", 'note' => "{$n} hari di bengkel · tagihan {$rp($wo->total)}", 'href' => null]
                : ['date' => $until, 'kind' => 'bengkel', 'title' => "Masih di bengkel · {$wo->number}", 'note' => "{$n} hari sejak {$day($in)} · perkiraan {$rp($wo->total)} belum ditagih", 'href' => null]);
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
            ->whereNull('source')->where('in_at', '<=', Carbon::parse($to)->endOfDay())
            ->where(fn ($q) => $q->whereNull('out_at')->orWhere('out_at', '>=', $from))->orderBy('in_at')->get();
    }
}
