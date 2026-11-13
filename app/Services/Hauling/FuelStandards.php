<?php

namespace App\Services\Hauling;

use App\Models\Hauling\Route;
use App\Models\Hauling\Trip;

/**
 * Sets each route's standard liters to what trips on it actually used (user, 2026-10-30: fuel ran ~27% over the
 * old standards on every truck, so the standards were stale). A claim covering several trips is spread over them by
 * their standard liters. Trips already issued keep the standard they were issued with.
 */
class FuelStandards
{
    /**
     * @param  ?array<string>  $only  route codes to change (the preview lets the owner leave out a route measured on few trips)
     * @return array<string, array{id: int, way: string, old: float, new: float, trips: int}> keyed by route code; only routes with claimed trips
     */
    public static function calibrate(int $companyId, string $from, string $to, bool $apply = true, ?array $only = null): array
    {
        $actual = Trip::withoutGlobalScopes()->join('hauling_fuel_claims as c', 'c.id', '=', 'hauling_trips.fuel_claim_id')
            ->where('hauling_trips.company_id', $companyId)->where('hauling_trips.status', 'done')
            ->whereBetween('hauling_trips.date', [$from, $to])->where('c.standard_liters', '>', 0)
            ->groupBy('hauling_trips.route_id')
            ->selectRaw('hauling_trips.route_id, COUNT(*) trips, SUM((c.port_liters + c.wsta_liters) * hauling_trips.standard_liters / c.standard_liters) liters')
            ->get()->keyBy('route_id');

        $changes = [];
        foreach (Route::withoutGlobalScopes()->with('origin', 'destination')->where('company_id', $companyId)->whereIn('id', $actual->keys())->orderBy('code')->get() as $route) {
            if ($only !== null && ! in_array($route->code, $only, true)) {
                continue;
            }
            $new = round($actual[$route->id]->liters / $actual[$route->id]->trips);
            $changes[$route->code] = ['id' => $route->id, 'way' => "{$route->origin?->name} → {$route->destination?->name}", 'old' => $route->standard_liters, 'new' => $new, 'trips' => (int) $actual[$route->id]->trips];
            $apply && $route->update(['standard_liters' => $new]);
        }

        return $changes;
    }
}
