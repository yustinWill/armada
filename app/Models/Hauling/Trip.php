<?php

namespace App\Models\Hauling;

use App\Casts\Day;
use App\Models\Attachment;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use App\Models\Contact;
use App\Models\Period;
use App\Models\User;
use App\Services\Numbers;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * A Surat Tugas (status open) that becomes a trip once its weights are in (done).
 * Route, wage and contract values are copied at issue, so a later master change doesn't rewrite history.
 * Income = km × Rp/ton-km × billed tonnes; billed kg follows the customer's weight basis.
 */
#[Unguarded]
#[Table('hauling_trips')]
class Trip extends Model
{
    use BelongsToCompany, LockedByDate;

    public const STATUSES = ['open' => 'Berangkat', 'done' => 'Selesai', 'cancelled' => 'Batal'];

    protected $attributes = ['status' => 'open'];

    protected function casts(): array
    {
        return [
            'date' => Day::class, 'km' => 'float', 'standard_liters' => 'float', 'wage' => 'float', 'advance' => 'float',
            'rate_ton_km' => 'float', 'shrink_tolerance_pct' => 'float',
            'pit_kg' => 'float', 'destination_kg' => 'float', 'billed_kg' => 'float', 'income' => 'float',
            'port_liters' => 'float', 'port_fuel_amount' => 'float', 'arrived_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (Trip $trip) {
            if ($trip->pit_kg !== null && $trip->destination_kg !== null) {
                $trip->billed_kg = self::billedKg($trip->weight_basis, $trip->pit_kg, $trip->destination_kg);
                $trip->income = round($trip->km * $trip->rate_ton_km * $trip->billed_kg / 1000, 2);
                $trip->status = $trip->status === 'open' ? 'done' : $trip->status;
            }
            $trip->refuseIfPaidOut();
        });
    }

    /**
     * A trip can't be added to, finished in, or moved into a period whose slip for its driver or settlement for its
     * mitra truck is already made: those are copies, and the generators skip a driver or mitra who has one (user, 2026-11-17).
     */
    private function refuseIfPaidOut(): void
    {
        if ($this->source || $this->slip_id || $this->status === 'cancelled' || ! $this->date
            || ($this->exists && ! $this->isDirty(['date', 'driver_id', 'truck_id', 'status']))) {
            return;
        }
        $day = $this->date->toDateString();
        $period = Period::withoutGlobalScopes()->where('company_id', $this->company_id)->where('starts_on', '<=', $day)->where('ends_on', '>=', $day)->first();
        $truck = Truck::withoutGlobalScopes()->with('partner')->find($this->truck_id);
        $slip = $period ? Slip::withoutGlobalScopes()->with('driver')->where('period_id', $period->id)->where('driver_id', $this->driver_id)->first() : null;
        $settlement = $period && $truck?->partner_id ? Settlement::withoutGlobalScopes()->where('period_id', $period->id)->where('partner_id', $truck->partner_id)->first() : null;
        $made = $slip ? "slip sopir {$slip->number} ({$slip->driver->name})" : ($settlement ? "settlement {$settlement->number} ({$truck->partner->name})" : null);
        abort_if((bool) $made, 409, "Surat tugas tanggal {$this->date->translatedFormat('j M Y')} tidak bisa dicatat atau diselesaikan: {$made} untuk {$period?->name} sudah dibuat. "
            .'Catat dengan tanggal di periode berjalan, atau batalkan surat tugas ini.');
    }

    public static function billedKg(string $basis, float $pitKg, float $destinationKg): float
    {
        return match ($basis) {
            'pit' => $pitKg,
            'lowest' => min($pitKg, $destinationKg),
            default => $destinationKg,
        };
    }

    /** A new Surat Tugas: the posted fields plus the snapshot, numbered on its date. */
    public static function issue(array $data): self
    {
        $snapshot = static::snapshot($data);

        return DB::transaction(fn () => static::create($data + $snapshot + [
            'number' => $data['number'] ?? Numbers::next(self::class, $snapshot['company_id'], 'ST', $data['date']),
        ]));
    }

    /**
     * What a Surat Tugas copies from the masters for its truck, route, customer and date: km, standard liters,
     * the truck's wage on the route, the advance, and the customer's contract in force that day.
     */
    public static function snapshot(array $data): array
    {
        $route = Route::findOrFail($data['route_id']);
        $truck = Truck::findOrFail($data['truck_id']);
        $rate = Rate::for($data['customer_id'], $data['date'])
            ?? throw ValidationException::withMessages(['customer_id' => 'Pelanggan ini belum punya tarif pada tanggal itu.']);
        $wage = $route->wageFor($truck);

        return [
            'company_id' => $truck->company_id,
            'km' => $route->km,
            'standard_liters' => $route->standard_liters,
            'wage' => $wage,
            'advance' => round($wage * Setting::for($truck->company_id)->advance_pct, 2),
            'rate_ton_km' => $rate->rate_ton_km,
            'weight_basis' => $rate->weight_basis,
            'shrink_tolerance_pct' => $rate->shrink_tolerance_pct,
        ];
    }

    public function shrinkPct(): ?float
    {
        return $this->pit_kg ? ($this->pit_kg - $this->destination_kg) / $this->pit_kg : null;
    }

    public function isShrinkOver(): bool
    {
        return $this->shrinkPct() !== null && $this->shrinkPct() > $this->shrink_tolerance_pct;
    }

    public function departer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'departed_by');
    }

    public function arriver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'arrived_by');
    }

    public function attachments(): MorphMany
    {
        return $this->morphMany(Attachment::class, 'attachable');
    }

    public function truck(): BelongsTo
    {
        return $this->belongsTo(Truck::class);
    }

    public function driver(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'driver_id');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'customer_id');
    }

    public function route(): BelongsTo
    {
        return $this->belongsTo(Route::class);
    }

    public function fuelClaim(): BelongsTo
    {
        return $this->belongsTo(FuelClaim::class);
    }

    public function slip(): BelongsTo
    {
        return $this->belongsTo(Slip::class);
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }
}
