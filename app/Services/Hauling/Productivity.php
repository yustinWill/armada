<?php

namespace App\Services\Hauling;

use App\Models\Contact;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Route;
use App\Models\Hauling\Trip;
use App\Models\Period;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/** Per driver and per route for a period: trips, tonnes, income, wages, fuel against standard. Grouped queries only. */
class Productivity
{
    public static function byDriver(Period $period): Collection
    {
        return self::byDriverIn($period->company_id, $period->starts_on->toDateString(), $period->ends_on->toDateString());
    }

    /** byDriver() for any span (a month, a range), most tonnes first. */
    public static function byDriverIn(int $company, string $from, string $to): Collection
    {
        $days = Carbon::parse($from)->diffInDays(Carbon::parse($to)) + 1;
        $fuel = self::claims($company, $from, $to)->groupBy('driver_id')
            ->selectRaw('driver_id, SUM(port_liters + wsta_liters) liters, SUM(standard_liters) standard')->get()->keyBy('driver_id');
        $names = Contact::whereIn('id', self::trips($company, $from, $to)->distinct()->pluck('driver_id'))->get()->keyBy('id');

        return self::trips($company, $from, $to)->groupBy('driver_id')
            ->selectRaw('driver_id, COUNT(*) trips, SUM(billed_kg) kg, SUM(income) income, SUM(wage) wages, COUNT(DISTINCT date) days, COUNT(DISTINCT truck_id) trucks')
            ->get()->mapWithKeys(fn ($r) => [$r->driver_id => self::row($r, $fuel[$r->driver_id] ?? null) + [
                'driver_id' => $r->driver_id, 'driver' => $names[$r->driver_id]->label, 'days' => (int) $r->days, 'occupancy' => $r->days / $days, 'trucks' => (int) $r->trucks,
            ]])->sortByDesc('tonnes');
    }

    public static function byRoute(Period $period): Collection
    {
        return self::byRouteIn($period->company_id, $period->starts_on->toDateString(), $period->ends_on->toDateString());
    }

    /** The same over any date range (the report opens on a month). */
    public static function byRouteIn(int $company, string $from, string $to): Collection
    {
        $routes = Route::with('origin', 'destination')->whereIn('id', self::trips($company, $from, $to)->distinct()->pluck('route_id'))->get()->keyBy('id');
        // fuel per route = each claim spread over its trips by their standard liters
        $fuel = Trip::withoutGlobalScopes()->join('hauling_fuel_claims as c', 'c.id', '=', 'hauling_trips.fuel_claim_id')
            ->where('hauling_trips.company_id', $company)->where('hauling_trips.status', 'done')
            ->whereBetween('hauling_trips.date', [$from, $to])
            ->where('c.standard_liters', '>', 0)->groupBy('hauling_trips.route_id')
            ->selectRaw('hauling_trips.route_id, SUM(1.0 * (c.port_liters + c.wsta_liters) * hauling_trips.standard_liters / c.standard_liters) liters, SUM(hauling_trips.standard_liters) standard')
            ->get()->keyBy('route_id');

        return self::trips($company, $from, $to)->groupBy('route_id')
            ->selectRaw('route_id, COUNT(*) trips, SUM(billed_kg) kg, SUM(income) income, SUM(wage) wages, COUNT(DISTINCT truck_id) trucks')
            ->get()->mapWithKeys(fn ($r) => [$r->route_id => self::row($r, $fuel[$r->route_id] ?? null) + [
                'route' => $routes[$r->route_id]->label, 'km' => $routes[$r->route_id]->km, 'trucks' => (int) $r->trucks,
            ]])->sortByDesc('trips');
    }

    /** Per truck, its routes in the period (rit, ton, pendapatan, upah): Lark's "Report Houling" pivot, opened under each truck in Laba per Truk. */
    public static function routesByTruck(Period $period): Collection
    {
        return self::routesByTruckIn($period->company_id, $period->starts_on->toDateString(), $period->ends_on->toDateString());
    }

    /** The same over any date range (Kinerja Truk follows the picker's range). */
    public static function routesByTruckIn(int $company, string $from, string $to): Collection
    {
        $rows = Trip::withoutGlobalScopes()->where('company_id', $company)->where('status', 'done')->whereBetween('date', [$from, $to])
            ->groupBy('truck_id', 'route_id')
            ->selectRaw('truck_id, route_id, COUNT(*) trips, SUM(billed_kg) kg, SUM(income) income, SUM(wage) wages')->get();
        $routes = Route::with('origin', 'destination')->whereIn('id', $rows->pluck('route_id')->unique())->get()->keyBy('id');

        return $rows->groupBy('truck_id')->map(fn ($list) => $list->map(fn ($r) => [
            'route' => $routes[$r->route_id]->label, 'trips' => (int) $r->trips, 'tonnes' => $r->kg / 1000, 'income' => (float) $r->income, 'wages' => (float) $r->wages,
        ])->sortByDesc('income')->values());
    }

    private static function row($r, $fuel): array
    {
        $liters = (float) ($fuel->liters ?? 0);
        $standard = (float) ($fuel->standard ?? 0);

        return [
            'trips' => (int) $r->trips, 'tonnes' => $r->kg / 1000, 'income' => (float) $r->income, 'wages' => (float) $r->wages,
            'tonnes_per_trip' => $r->kg / 1000 / $r->trips, 'fuel_liters' => $liters, 'standard_liters' => $standard,
            'fuel_variance' => $standard > 0 ? ($liters - $standard) / $standard : 0,
        ];
    }

    private static function trips(int|Period $company, ?string $from = null, ?string $to = null)
    {
        [$company, $from, $to] = self::span($company, $from, $to);

        return Trip::withoutGlobalScopes()->where('company_id', $company)->where('status', 'done')->whereBetween('date', [$from, $to]);
    }

    private static function claims(int|Period $company, ?string $from = null, ?string $to = null)
    {
        [$company, $from, $to] = self::span($company, $from, $to);

        return FuelClaim::withoutGlobalScopes()->where('company_id', $company)->whereBetween('date', [$from, $to]);
    }

    /** A period, or a company with its dates, as [company, from, to]. */
    private static function span(int|Period $company, ?string $from, ?string $to): array
    {
        return $company instanceof Period ? [$company->company_id, $company->starts_on->toDateString(), $company->ends_on->toDateString()] : [$company, $from, $to];
    }
}
