<?php

namespace App\Services\Hauling;

use App\Models\Company;
use App\Models\Hauling\Truck;
use App\Models\Period;
use Illuminate\Support\Facades\DB;

/**
 * Sisa leasing counts down when a period closes (user, 2026-11-15): once the tanggal penguncian reaches a period's last
 * day, each truck's leasing in it (what TruckProfit showed while it was open) is recorded in hauling_leasing_charges and
 * taken off the truck's leasing_left, oldest period first. A period is charged once (periods.leasing_charged_at); moving the lock
 * back keeps the charge, so locking again charges nothing twice. A sisa of 0 means not tracked: charged as before.
 */
class Leasing
{
    /** @return int periods charged */
    public static function close(Company $company, bool $countDown = true): int
    {
        if (! $company->locked_until) {
            return 0;
        }
        $periods = Period::withoutGlobalScopes()->where('company_id', $company->id)->whereNull('leasing_charged_at')
            ->where('ends_on', '<=', $company->locked_until->toDateString())->orderBy('starts_on')->get();

        return DB::transaction(function () use ($periods, $countDown) {
            foreach ($periods as $period) {
                $charges = TruckProfit::forPeriod($period)->filter(fn ($r) => $r['leasing'] > 0);
                DB::table('hauling_leasing_charges')->insertOrIgnore($charges->map(fn ($r) => [
                    'company_id' => $period->company_id, 'period_id' => $period->id, 'truck_id' => $r['truck_id'],
                    'amount' => $r['leasing'], 'created_at' => now(), 'updated_at' => now(),
                ])->values()->all());
                if ($countDown) {
                    // a sisa of 0 = not tracked: charged, nothing to count down. Reaching 0 = lunas, so the leasing stops too
                    // (else the truck would read as not tracked and be charged again). An open period's leasing is at most the sisa.
                    Truck::withoutGlobalScopes()->whereIn('id', $charges->keys())->where('leasing_left', '>', 0)->get()
                        ->each(fn (Truck $t) => Truck::withoutGlobalScopes()->whereKey($t->id)->update(($left = round($t->leasing_left - $charges[$t->id]['leasing'], 2)) > 0
                            ? ['leasing_left' => $left] : ['leasing_left' => 0, 'leasing_per_period' => 0]));
                }
                // a bulk update: the period itself is locked by now (LockedByDate)
                Period::withoutGlobalScopes()->whereKey($period->id)->update(['leasing_charged_at' => now()]);
            }

            return $periods->count();
        });
    }
}
