<?php

namespace App\Services\Hauling;

use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\TankCheck;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use Illuminate\Support\Collection;

/**
 * A truck's estimated fuel in the tank (user, 2026-11-03): + the litres of each fuel claim on its date, − the route
 * standard of each trip, carried from the first one. Leftover fuel carries to the next fill, so a top-up never reads as
 * overuse. It starts at 0 (the real opening level is unknown), which makes "above the tank's capacity" a floor on the
 * litres used beyond standard: the real level can't be below 0 nor above capacity.
 */
class FuelBalance
{
    /**
     * Every claim fill, trip (not cancelled), port fill at a trip's Tiba and tank check up to $to, oldest first; on one
     * day a claim's fill comes first (a truck fills, then drives), a port fill after its trip, and a check last (it reads
     * the tank at the end of the day) and sets the balance to its reading. Each: date, kind (fill|trip|arrival|check), id, number, driver (for a check: who recorded it), liters (+ fill, − trip,
     * the correction for a check), balance after it; a check also has its note.
     */
    public static function events(Truck $truck, ?string $to = null): Collection
    {
        $upTo = fn ($q) => $to ? $q->where('date', '<=', $to) : $q;
        // a claim adds what its trips' Tiba did not already count (its WSTA litres, or port litres typed on the claim)
        $fills = $upTo(FuelClaim::withoutGlobalScopes()->with('driver', 'trips:id,fuel_claim_id,port_liters')->where('truck_id', $truck->id))->get()
            ->map(fn (FuelClaim $c) => ['date' => $c->date->toDateString(), 'kind' => 'fill', 'id' => $c->id, 'number' => $c->number, 'driver' => $c->driver?->name, 'driverId' => $c->driver_id,
                'liters' => max(0, $c->liters() - $c->trips->sum('port_liters'))]);
        $trips = $upTo(Trip::withoutGlobalScopes()->with('driver')->where('truck_id', $truck->id)->where('status', '!=', 'cancelled'))->get();
        $arrivals = $trips->filter(fn (Trip $t) => $t->port_liters > 0)
            ->map(fn (Trip $t) => ['date' => $t->date->toDateString(), 'kind' => 'arrival', 'id' => $t->id, 'number' => $t->number, 'driver' => $t->driver?->name, 'driverId' => $t->driver_id, 'liters' => $t->port_liters]);
        $trips = $trips->map(fn (Trip $t) => ['date' => $t->date->toDateString(), 'kind' => 'trip', 'id' => $t->id, 'number' => $t->number, 'driver' => $t->driver?->name, 'driverId' => $t->driver_id, 'liters' => -$t->standard_liters]);

        $checks = $upTo(TankCheck::withoutGlobalScopes()->whereNull('deleted_at')->with('creator')->where('truck_id', $truck->id))->get()
            ->map(fn (TankCheck $c) => ['date' => $c->date->toDateString(), 'kind' => 'check', 'id' => $c->id, 'number' => 'Cek tangki', 'driver' => $c->creator?->name, 'level' => $c->liters, 'note' => $c->note]);

        $balance = 0.0;
        $order = ['fill' => 0, 'trip' => 1, 'arrival' => 2, 'check' => 3]; // a trip's port fill comes after the trip itself

        return $fills->concat($trips)->concat($arrivals)->concat($checks)->sortBy(fn ($e) => [$e['date'], $order[$e['kind']], $e['kind'] === 'check' ? $e['id'] : $e['number']])->values()
            ->map(function ($e) use (&$balance) {
                if ($e['kind'] === 'check') {
                    $e['liters'] = round($e['level'] - $balance, 2);
                    unset($e['level']);
                }
                $balance += $e['liters'];

                return $e + ['balance' => round($balance, 2)];
            });
    }
}
