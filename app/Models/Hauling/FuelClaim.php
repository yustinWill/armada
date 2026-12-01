<?php

namespace App\Models\Hauling;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\User;
use App\Services\Hauling\FuelBalance;
use App\Services\Numbers;
use App\Support\BusinessTime;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

/**
 * A driver's fuel reimbursement for one or more trips, checked against the routes' standard liters.
 * Over the tolerance, the admin either approves it or deducts the excess from the driver's next slip.
 */
#[Unguarded]
#[Table('hauling_fuel_claims')]
class FuelClaim extends Model
{
    use BelongsToCompany, LockedByDate;

    public const STATUSES = ['pending' => 'Menunggu', 'approved' => 'Disetujui', 'deducted' => 'Dipotong'];

    protected $attributes = ['status' => 'pending'];

    protected function casts(): array
    {
        return [
            'date' => Day::class, 'port_liters' => 'float', 'wsta_liters' => 'float', 'port_price' => 'float',
            'wsta_price' => 'float', 'standard_liters' => 'float', 'amount' => 'float', 'decided_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (FuelClaim $claim) {
            $claim->amount = round($claim->port_liters * $claim->port_price + $claim->wsta_liters * $claim->wsta_price, 2);
            // a Mitra truck's claim in a settled period: refused, as its Biaya Lain; deciding it doesn't change the cost
            if ($claim->exists && ! $claim->isDirty(['date', 'truck_id', 'amount'])) {
                return;
            }
            $claim->exists && Settlement::refuseIfCovers($claim->original(), 'Klaim solar');
            Settlement::refuseIfCovers($claim, 'Klaim solar');
        });
        static::deleting(fn (FuelClaim $claim) => Settlement::refuseIfCovers($claim->original(), 'Klaim solar'));
    }

    public function liters(): float
    {
        return $this->port_liters + $this->wsta_liters;
    }

    /** (claimed − standard) ÷ standard; 0.27 = 27% over. */
    public function variance(): float
    {
        return $this->standard_liters > 0 ? ($this->liters() - $this->standard_liters) / $this->standard_liters : 0;
    }

    public function tripCount(): int
    {
        return $this->trips_count ?? ($this->relationLoaded('trips') ? $this->trips->count() : $this->trips()->count());
    }

    /** Standard + the tolerance (Setting::fuelAllowance: the larger of the percent and the litres per ritase). */
    public function allowedLiters(Setting $s): float
    {
        return $this->standard_liters + $s->fuelAllowance($this->standard_liters, $this->tripCount());
    }

    public function isOver(Setting $s): bool
    {
        return $this->liters() > $this->allowedLiters($s) + 0.0001;
    }

    /** Rupiah of the liters above the allowed liters, at the claim's average price per liter. */
    public function excessAmount(Setting $s): float
    {
        $excessLiters = $this->liters() - $this->allowedLiters($s);

        return $excessLiters > 0.0001 && $this->liters() > 0 ? round($excessLiters * $this->amount / $this->liters(), 2) : 0;
    }

    /** Create or update a claim at the company's current fuel prices, numbered KS-, then link its trips. */
    public static function record(array $data, int $companyId, ?self $claim = null): self
    {
        $tripIds = $data['trip_ids'] ?? [];
        unset($data['trip_ids']);
        $s = Setting::for($companyId);
        $data += ['port_price' => $s->fuel_price_port, 'wsta_price' => $s->fuel_price_wsta];
        if ($claim) {
            $claim->update($data);
        } else {
            $claim = DB::transaction(fn () => static::create($data + [
                'company_id' => $companyId, 'created_by' => auth()->id(),
                'number' => Numbers::next(self::class, $companyId, 'KL', $data['date']),
            ]));
        }
        $claim->syncTrips($tripIds);

        return $claim;
    }

    /**
     * Recount the standard liters from the linked trips; call after (re)linking trips. When every trip had its port fuel
     * recorded at Tiba (user, 2026-11-03), the port litres and their price come from those receipts, not from the form.
     */
    public function syncTrips(array $tripIds): void
    {
        Trip::where('fuel_claim_id', $this->id)->whereNotIn('id', $tripIds)->update(['fuel_claim_id' => null]);
        Trip::whereIn('id', $tripIds)->update(['fuel_claim_id' => $this->id]);
        $trips = Trip::whereIn('id', $tripIds)->get(['standard_liters', 'port_liters', 'port_fuel_amount']);
        $fromTiba = $trips->isNotEmpty() && $trips->every(fn (Trip $t) => $t->port_liters !== null);
        $liters = $trips->sum('port_liters');
        $this->update(['standard_liters' => $trips->sum('standard_liters')] + ($fromTiba ? [
            'port_liters' => $liters, 'port_price' => $liters > 0 ? round($trips->sum('port_fuel_amount') / $liters, 2) : $this->port_price,
        ] : []));
    }

    public function deductExcess(Setting $s): void
    {
        $deduction = Deduction::create([
            'company_id' => $this->company_id, 'contact_id' => $this->driver_id, 'date' => $this->date,
            'amount' => $this->excessAmount($s), 'source' => 'fuel_claim', 'source_id' => $this->id,
            'note' => "Kelebihan solar {$this->number}",
        ]);
        $this->update(['status' => 'deducted', 'deduction_id' => $deduction->id, 'decided_at' => now(), 'decided_by' => auth()->id()]);
    }

    public function approve(): void
    {
        $this->update(['status' => 'approved', 'decided_at' => now(), 'decided_by' => auth()->id()]);
    }

    /** Whether the decision can still be taken back: decided, and its potong (if any) on no slip yet. */
    public function undoable(): bool
    {
        return $this->status !== 'pending' && ! $this->deduction?->settled_by;
    }

    /** Takes the decision back (user, 2026-12-01): the claim waits again and its potong row goes. */
    public function undecide(): void
    {
        DB::transaction(function () {
            $deduction = $this->deduction;
            $this->update(['status' => 'pending', 'deduction_id' => null, 'decided_at' => null, 'decided_by' => null]);
            $deduction?->delete();
        });
    }

    /**
     * The calculation behind the claim's Selisih, step by step, and its timeline, for the "why" panel.
     * Each step: [label, formula, result].
     */
    public function explain(Setting $s): array
    {
        $this->loadMissing('trips.route.origin', 'trips.route.destination', 'creator', 'decider', 'deduction');
        $n = fn ($v, $d = 0) => number_format($v, $d, ',', '.');
        $allowed = $this->allowedLiters($s);
        $byPct = $this->standard_liters * $s->fuel_tolerance_pct;
        $byLiters = $s->fuel_tolerance_liters * $this->tripCount();
        $pct = rtrim(rtrim($n($s->fuel_tolerance_pct * 100, 1), '0'), ',').'%';
        $avgPrice = $this->liters() > 0 ? $this->amount / $this->liters() : 0;
        $settledSlip = $this->deduction?->settled_by && str_starts_with($this->deduction->settled_by, 'slip:')
            ? Slip::withoutGlobalScopes()->find((int) substr($this->deduction->settled_by, 5)) : null;

        return [
            'over' => $this->isOver($s), 'toleranceLabel' => $s->fuelToleranceLabel(),
            'trips' => $this->trips->sortBy('date')->values()->map(fn (Trip $t) => [
                'id' => $t->id, 'number' => $t->number, 'date' => $t->date->translatedFormat('j M'),
                'route' => "{$t->route->code} · {$t->route->origin->name} → {$t->route->destination->name}", 'km' => $t->km, 'standard' => $t->standard_liters,
            ]),
            'steps' => array_values(array_filter([
                ['Standar', 'jumlah standar liter rute dari '.$this->trips->count().' ritase', $n($this->standard_liters).' L'],
                ['Diklaim', "{$n($this->port_liters)} L pelabuhan + {$n($this->wsta_liters)} L tangki WSTA", $n($this->liters()).' L'],
                ['Selisih', "({$n($this->liters())} − {$n($this->standard_liters)}) L, ÷ {$n($this->standard_liters)} L", sprintf('%+d L · %+.1f%%', round($this->liters() - $this->standard_liters), $this->variance() * 100)],
                ['Batas toleransi', $s->fuel_tolerance_liters > 0
                    ? "{$n($this->standard_liters)} L + yang lebih besar: {$pct} ({$n($byPct, 1)} L) atau {$n($s->fuel_tolerance_liters, 1)} L × {$this->tripCount()} ritase ({$n($byLiters, 1)} L)"
                    : "{$n($this->standard_liters)} L × (1 + {$pct})", $n($allowed, 1).' L'],
                $this->excessAmount($s) > 0
                    ? ['Kelebihan', "({$n($this->liters())} − {$n($allowed, 1)}) L × Rp {$n($avgPrice)}/L rata-rata", 'Rp '.$n($this->excessAmount($s))]
                    : ['Kelebihan', 'di bawah batas toleransi', 'Rp 0'],
                ['Nilai klaim', "{$n($this->port_liters)} L × Rp {$n($this->port_price)} + {$n($this->wsta_liters)} L × Rp {$n($this->wsta_price)}", 'Rp '.$n($this->amount)],
            ])),
            'tank' => $this->tank(),
            'slip' => $settledSlip?->only('id', 'number'),
            'timeline' => array_values(array_filter([
                ['Klaim dicatat', BusinessTime::iso($this->created_at), $this->creator?->name],
                $this->status === 'approved' ? ['Disetujui tanpa potongan', BusinessTime::iso($this->decided_at), $this->decider?->name] : null,
                $this->status === 'deducted' ? ['Kelebihan dipotong (Rp '.$n($this->deduction?->amount ?? 0).')', BusinessTime::iso($this->decided_at), $this->decider?->name] : null,
                $settledSlip ? ["Dipotong di slip {$settledSlip->number}", BusinessTime::day($this->deduction->settled_at), null] : null,
                $this->status === 'pending' ? ['Menunggu keputusan', null, null] : null,
            ])),
        ];
    }

    /**
     * Possible double entries (user, 2026-11-03): for each claim, the truck's other claims on the same date. A trip can sit
     * on only one claim, so the same fill entered twice shows as two claims on one day, each on different trips.
     *
     * @return array<int, list<array{id: int, number: string}>>
     */
    public static function sameDay(iterable $claims): array
    {
        $claims = collect($claims);
        if ($claims->isEmpty()) {
            return [];
        }
        $key = fn (self $c) => $c->truck_id.'|'.$c->date->toDateString();
        $all = static::withoutGlobalScopes()->whereIn('truck_id', $claims->pluck('truck_id')->unique())
            ->whereIn('date', $claims->map(fn (self $c) => $c->date->toDateString())->unique())
            ->get(['id', 'number', 'truck_id', 'date'])->groupBy($key);

        return $claims->mapWithKeys(fn (self $c) => [$c->id => $all[$key($c)]->where('id', '!=', $c->id)->map->only('id', 'number')->values()->all()])
            ->filter()->all();
    }

    /** The truck's estimated fuel in the tank at the end of this claim's day (App\Services\Hauling\FuelBalance). */
    private function tank(): array
    {
        return ['capacity' => $this->truck->tank_liters, 'level' => FuelBalance::events($this->truck, $this->date->toDateString())->last()['balance'] ?? 0];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }

    public function deduction(): BelongsTo
    {
        return $this->belongsTo(Deduction::class);
    }

    public function trips(): HasMany
    {
        return $this->hasMany(Trip::class);
    }

    public function truck(): BelongsTo
    {
        return $this->belongsTo(Truck::class);
    }

    public function driver(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'driver_id');
    }
}
