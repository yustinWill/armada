<?php

namespace App\Models\Hauling;

use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Period;
use App\Services\Kantin\Debts;
use App\Services\Numbers;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * A driver's period pay: wages of the period's finished trips − the advances paid at departure
 * − every open potong of the driver dated up to the period's end (workshop, fuel excess, any company), which it
 * settles, plus their open kantin kredit when the maker ticked them ($kantin, Kantin\Debts).
 */
#[Unguarded]
#[Table('hauling_slips')]
class Slip extends Model
{
    use BelongsToCompany, LockedByDate;

    public function lockDate(): ?CarbonInterface
    {
        return Period::withoutGlobalScopes()->find($this->period_id)?->ends_on; // a period's document is dated its last day
    }

    protected function casts(): array
    {
        return ['wages' => 'float', 'advances' => 'float', 'deductions' => 'float', 'net' => 'float', 'paid_at' => 'datetime'];
    }

    /** Slips for every driver with unslipped finished trips in the period; returns how many were made. */
    public static function generate(Period $period, array $kantin = []): int
    {
        return DB::transaction(function () use ($period, $kantin) {
            $trips = Trip::withoutGlobalScopes()->where('company_id', $period->company_id)->where('status', 'done')
                ->whereNull('slip_id')->whereNull('source')->whereBetween('date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()])->get()->groupBy('driver_id');
            $made = 0;
            foreach ($trips as $driverId => $list) {
                if (static::where('period_id', $period->id)->where('driver_id', $driverId)->exists()) {
                    continue; // ponytail: a late trip after the slip stays unslipped; shown on the slip page
                }
                if (in_array($driverId, $kantin)) {
                    Debts::include($driverId, $period->ends_on->toDateString());
                }
                // only potong up to the period's end: a slip made late must not take next period's deductions
                $open = Deduction::withoutGlobalScopes()->open()->where('contact_id', $driverId)->where('date', '<=', $period->ends_on->toDateString())->get();
                // deductions beyond the pay carry to the next slip, as a settlement carries its loss (user, 2026-11-07)
                $carry = max(0, $open->sum('amount') - ($list->sum('wage') - $list->sum('advance')));
                $slip = static::create([
                    'company_id' => $period->company_id, 'period_id' => $period->id, 'driver_id' => $driverId,
                    'number' => Numbers::next(self::class, $period->company_id, 'SS', $period->ends_on),
                    'trip_count' => $list->count(), 'wages' => $list->sum('wage'), 'advances' => $list->sum('advance'),
                    'deductions' => $open->sum('amount') - $carry,
                    'net' => $list->sum('wage') - $list->sum('advance') - $open->sum('amount') + $carry,
                ]);
                Trip::whereIn('id', $list->pluck('id'))->update(['slip_id' => $slip->id]);
                Deduction::withoutGlobalScopes()->whereIn('id', $open->pluck('id'))->update(['settled_at' => now(), 'settled_by' => "slip:{$slip->id}"]);
                if ($carry > 0) {
                    Deduction::create([
                        'company_id' => $period->company_id, 'contact_id' => $driverId, 'date' => $period->ends_on->toDateString(),
                        'amount' => $carry, 'source' => 'slip', 'source_id' => $slip->id, 'note' => "Sisa potongan {$slip->number}",
                    ]);
                }
                $made++;
            }

            return $made;
        });
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(Period::class);
    }

    public function driver(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'driver_id');
    }

    public function trips(): HasMany
    {
        return $this->hasMany(Trip::class);
    }

    /**
     * The potong rows this slip netted (any company). An attribute, not a relation: a relation built from $this->id
     * is empty when eager-loaded, which hid them on the slip page.
     */
    public function getSettledDeductionsAttribute(): Collection
    {
        return Deduction::withoutGlobalScopes()->with('company')->where('settled_by', "slip:{$this->id}")->orderBy('date')->get();
    }
}
