<?php

namespace App\Services\Hauling;

use App\Models\Company;
use App\Models\Hauling\Settlement;
use App\Models\Hauling\Truck;
use App\Models\Period;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Sisa leasing counts down when a period closes (user, 2026-11-15): once the tanggal penguncian reaches a period's last
 * day, each truck's leasing in it (what TruckProfit showed while it was open) is recorded in hauling_leasing_charges and
 * taken off the truck's leasing_left, oldest period first. A period is charged once (periods.leasing_charged_at); moving the lock
 * back keeps the charge, so locking again charges nothing twice. A sisa of 0 means not tracked: charged as before.
 */
class Leasing
{
    /**
     * What locking to $until would charge, for the lock dialog (user, 2026-11-16): the real close, rolled back, so the
     * preview can't differ from what Simpan does. Per period: each truck's charge and sisa after, and the partners with a
     * charged truck but no settlement (one can't be made once the period is locked, so they'd never bear that leasing).
     */
    public static function preview(Company $company, string $until): array
    {
        $company = (clone $company)->setAttribute('locked_until', $until);
        DB::beginTransaction();
        try {
            $periods = self::due($company);
            $trucks = Truck::withoutGlobalScopes()->with('partner')->where('company_id', $company->id)->get()->keyBy('id');
            $left = $trucks->map(fn (Truck $t) => $t->leasing_left > 0 ? $t->leasing_left : null); // running sisa; null = not tracked
            self::close($company);
            $settled = Settlement::withoutGlobalScopes()->whereIn('period_id', $periods->pluck('id'))->get()->groupBy('period_id')->map->pluck('partner_id');

            return $periods->map(function (Period $p) use ($trucks, $settled, $left) {
                $charges = DB::table('hauling_leasing_charges')->where('period_id', $p->id)->get()->map(fn ($c) => [
                    'truck' => $trucks[$c->truck_id]->code, 'partner_id' => $trucks[$c->truck_id]->partner_id, 'partner' => $trucks[$c->truck_id]->partner?->name,
                    'amount' => (float) $c->amount, // sisa after this period; 0 = lunas
                    'left' => $left[$c->truck_id] === null ? null : ($left[$c->truck_id] = max(0.0, round($left[$c->truck_id] - $c->amount, 2))),
                ])->sortBy('truck')->values();
                $unsettled = $charges->whereNotNull('partner_id')->reject(fn ($c) => ($settled[$p->id] ?? collect())->contains($c['partner_id']))
                    ->groupBy('partner')->map(fn ($cs, $name) => ['partner' => $name, 'trucks' => $cs->pluck('truck')->all(), 'amount' => $cs->sum('amount')])->values();

                return ['name' => $p->name, 'total' => $charges->sum('amount'), 'trucks' => $charges->map(fn ($c) => collect($c)->except('partner_id')->all())->all(), 'unsettled' => $unsettled->all()];
            })->filter(fn ($p) => $p['total'] > 0)->values()->all(); // a company without trucks (Bengkel, Kantin): nothing
        } finally {
            DB::rollBack();
        }
    }

    /** Periods the lock has reached whose leasing isn't charged yet, oldest first. */
    private static function due(Company $company): Collection
    {
        return $company->locked_until ? Period::withoutGlobalScopes()->where('company_id', $company->id)->whereNull('leasing_charged_at')
            ->where('ends_on', '<=', $company->locked_until->toDateString())->orderBy('starts_on')->get() : new Collection;
    }

    /** @return int periods charged */
    public static function close(Company $company, bool $countDown = true): int
    {
        $periods = self::due($company);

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
