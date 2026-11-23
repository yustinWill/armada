<?php

namespace App\Services\Hauling;

use App\Models\Hauling\Expense;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\Period;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Truck P&L for a period, the one source for the hauling and owner reports and partner settlements:
 *   profit = income − driver wages − fuel claims − workshop bills − other expenses − leasing
 * A partner truck also carries its previous period's loss (net = profit + carried).
 * Four grouped queries, whatever the number of trucks.
 */
class TruckProfit
{
    /** @return Collection<int, array> keyed by truck id */
    public static function forPeriod(Period $period, bool $carry = true): Collection
    {
        return self::forRange($period->company_id, $period->starts_on->toDateString(), $period->ends_on->toDateString(), $carry);
    }

    /**
     * The same over any date range (the Dasbor's "semua waktu" and its own range). Leasing is charged once for each of
     * the company's periods the range touches (once for a period); a partner's carried loss only makes sense for one
     * period ($carry).
     *
     * @return Collection<int, array> keyed by truck id
     */
    public static function forRange(int $company, string $from, string $to, bool $carry = false): Collection
    {
        $days = Carbon::parse($from)->diffInDays(Carbon::parse($to)) + 1;
        // leasing: a closed period's as charged when it closed (Leasing::close); each open one per_period, at most the sisa
        $touched = Period::withoutGlobalScopes()->where('company_id', $company)->where('starts_on', '<=', $to)->where('ends_on', '>=', $from)->get(['id', 'starts_on', 'ends_on', 'leasing_charged_at']);
        $closed = $touched->whereNotNull('leasing_charged_at')->pluck('id');
        // a monthly leasing: half in a half-month period (Period::monthShare)
        $openShare = $touched->isEmpty() ? 1.0 : $touched->whereNull('leasing_charged_at')->sum(fn (Period $p) => $p->monthShare());
        $charged = DB::table('hauling_leasing_charges')->whereIn('period_id', $closed)->groupBy('truck_id')->selectRaw('truck_id, SUM(amount) amount')->pluck('amount', 'truck_id');

        $trips = Trip::withoutGlobalScopes()->where('company_id', $company)->where('status', 'done')->whereBetween('date', [$from, $to])
            ->groupBy('truck_id')
            ->selectRaw('truck_id, COUNT(*) trips, SUM(billed_kg) kg, SUM(income) income, SUM(wage) wages, COUNT(DISTINCT date) active_days')
            ->get()->keyBy('truck_id');
        $fuel = FuelClaim::withoutGlobalScopes()->where('company_id', $company)->whereBetween('date', [$from, $to])
            ->groupBy('truck_id')
            ->selectRaw('truck_id, SUM(amount) amount, SUM(port_liters + wsta_liters) liters, SUM(standard_liters) standard')
            ->get()->keyBy('truck_id');
        $costs = Expense::withoutGlobalScopes()->where('company_id', $company)->whereBetween('date', [$from, $to])
            ->groupBy('truck_id')
            ->selectRaw("truck_id, SUM(CASE WHEN kind = 'workshop' THEN amount ELSE 0 END) workshop, SUM(CASE WHEN work_order_id IS NOT NULL THEN amount ELSE 0 END) wsta, SUM(CASE WHEN kind = 'workshop' THEN 0 ELSE amount END) other")
            ->get()->keyBy('truck_id');

        // a truck still costs its leasing in a period it doesn't run (user, 2026-11-13/14): in the table, in Laba Rugi, and
        // for a partner's truck in their settlement (a loss like any other, carried when the net goes negative)
        $idle = Truck::withoutGlobalScopes()->where('company_id', $company)->where('active', true)->pluck('id');
        $ids = $trips->keys()->merge($fuel->keys())->merge($costs->keys())->merge($idle)->unique();
        $previous = $carry ? Period::where('company_id', $company)->where('ends_on', '<', $from)->orderByDesc('ends_on')->first() : null;
        $prevLoss = $previous ? static::forPeriod($previous, false)->filter(fn ($r) => ! $r['own'] && $r['profit'] < 0)->map->profit : collect();

        return Truck::withoutGlobalScopes()->with('partner')->whereIn('id', $ids)->orderBy('code')->get()
            ->mapWithKeys(function (Truck $truck) use ($trips, $fuel, $costs, $days, $prevLoss, $openShare, $charged) {
                $t = $trips[$truck->id] ?? null;
                $f = $fuel[$truck->id] ?? null;
                $c = $costs[$truck->id] ?? null;
                $row = [
                    'truck_id' => $truck->id, 'truck' => $truck->code, 'label' => $truck->label, 'own' => $truck->isOwn(),
                    'partner_id' => $truck->partner_id, 'partner' => $truck->partner?->name,
                    'trips' => (int) ($t->trips ?? 0), 'tonnes' => (float) ($t->kg ?? 0) / 1000,
                    'income' => (float) ($t->income ?? 0), 'wages' => (float) ($t->wages ?? 0),
                    'fuel' => (float) ($f->amount ?? 0), 'workshop' => (float) ($c->workshop ?? 0), 'wsta' => (float) ($c->wsta ?? 0), 'other' => (float) ($c->other ?? 0),
                    // a sisa of 0 = not tracked (Leasing::close zeroes the leasing itself once paid off)
                    'leasing' => (float) ($charged[$truck->id] ?? 0) + ($truck->leasing_left > 0 ? min($truck->leasing_per_month * $openShare, $truck->leasing_left) : $truck->leasing_per_month * $openShare),
                    'active_days' => (int) ($t->active_days ?? 0), 'occupancy' => ($t->active_days ?? 0) / $days,
                    'fuel_liters' => (float) ($f->liters ?? 0), 'standard_liters' => (float) ($f->standard ?? 0),
                ];
                $row['profit'] = $row['income'] - $row['wages'] - $row['fuel'] - $row['workshop'] - $row['other'] - $row['leasing'];
                $row['fuel_variance'] = $row['standard_liters'] > 0 ? ($row['fuel_liters'] - $row['standard_liters']) / $row['standard_liters'] : 0;
                $row['carried'] = (float) ($prevLoss[$truck->id] ?? 0);
                $row['net'] = $row['profit'] + $row['carried'];

                return [$truck->id => $row];
            });
    }
}
