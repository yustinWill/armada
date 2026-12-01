<?php

namespace App\Services\Hauling;

use App\Models\Company;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\Workshop\WorkOrder;
use App\Support\BusinessTime;
use Illuminate\Support\Collection;

/**
 * What each truck is doing now, for the Dasbor: on a trip (an open surat tugas), in the workshop (an unfinished work
 * order on the internal vehicle with the same code, as WorkshopBilling matches them), ready, or switched off.
 * A ready truck idle IDLE_DAYS or more since its last trip is flagged, and so is a surat tugas open STUCK_DAYS or more:
 * a pit-to-port trip takes hours, so its weights were most likely never entered (user, 2026-11-16).
 */
class TruckStatus
{
    public const STATUSES = ['trip' => 'Jalan', 'workshop' => 'Di bengkel', 'idle' => 'Siap', 'inactive' => 'Nonaktif'];

    public const IDLE_DAYS = 3;

    public const STUCK_DAYS = 2;

    /**
     * @param  Collection  $period  TruckProfit::forPeriod rows keyed by truck id (trips and profit this period)
     * @param  bool  $profit  false for a role without reports: no laba (user, 2026-12-01)
     */
    public static function all(Collection $period, bool $profit = true): array
    {
        $trucks = Truck::with('partner')->orderBy('code')->get();
        $open = Trip::with('route.origin', 'route.destination', 'driver')->where('status', 'open')->orderBy('date')->get()->keyBy('truck_id');
        $last = Trip::where('status', 'done')->groupBy('truck_id')->selectRaw('truck_id, MAX(date) last')->pluck('last', 'truck_id');
        // the workshop's rows: without the company scope, which here is Hauling's
        $vehicles = fn ($q) => $q->withoutGlobalScopes();
        $workshop = WorkOrder::withoutGlobalScopes()->with(['vehicle' => $vehicles])->whereNull('out_at')
            ->whereHas('vehicle', fn ($q) => $vehicles($q)->where('type', 'internal')->whereIn('code', $trucks->pluck('code')))
            ->whereHas('company', fn ($q) => $q->where('code', Company::WORKSHOP))
            ->orderBy('in_at')->get()->keyBy(fn (WorkOrder $wo) => $wo->vehicle->code);

        return $trucks->map(function (Truck $t) use ($open, $last, $workshop, $period, $profit) {
            $trip = $open[$t->id] ?? null;
            $job = $workshop[$t->code] ?? null;
            $idle = isset($last[$t->id]) ? (int) BusinessTime::today()->diffInDays($last[$t->id], true) : null;
            [$status, $detail, $since] = match (true) {
                ! $t->active => ['inactive', 'Tidak dipakai', null],
                (bool) $trip => ['trip', "{$trip->number} · {$trip->route->origin->name} → {$trip->route->destination->name} · sopir {$trip->driver->name}", $trip->date->translatedFormat('j M')],
                (bool) $job => ['workshop', "{$job->number}".($job->complaint ? " · {$job->complaint}" : ''), BusinessTime::iso($job->in_at)],
                default => ['idle', $idle === null ? 'Belum pernah jalan' : ($idle === 0 ? 'Jalan terakhir hari ini' : "Jalan terakhir {$idle} hari lalu"), null],
            };
            $p = $period[$t->id] ?? null;

            return [
                'id' => $t->id, 'code' => $t->code, 'plate' => $t->plate, 'own' => $t->isOwn(), 'partner' => $t->partner?->name,
                'status' => $status, 'detail' => $detail, 'since' => $since,
                'idleLong' => $status === 'idle' && $idle !== null && $idle >= self::IDLE_DAYS,
                'stuck' => $status === 'trip' && BusinessTime::today()->diffInDays($trip->date, true) >= self::STUCK_DAYS,
                'trips' => $p['trips'] ?? 0, 'profit' => $profit ? ($p['profit'] ?? null) : null, 'fuelVariance' => $p['fuel_variance'] ?? 0,
                // how the laba is made up, for its hover (user, 2026-11-16: the loss arrow compares with nothing but zero)
                'profitParts' => $p && $profit ? array_map('floatval', array_intersect_key($p, array_flip(['income', 'wages', 'fuel', 'workshop', 'other', 'leasing']))) : null,
                'tripId' => $trip?->id, 'workOrderId' => $job?->id,
            ];
        })->values()->all();
    }
}
