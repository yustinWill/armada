<?php

namespace App\Models\Hauling;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Contact;
use App\Models\Deduction;
use App\Services\Numbers;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A driver's fuel reimbursement for one or more trips, checked against the routes' standard liters.
 * Over the tolerance, the admin either approves it or deducts the excess from the driver's next slip.
 */
#[Unguarded]
#[Table('hauling_fuel_claims')]
class FuelClaim extends Model
{
    use BelongsToCompany;

    public const STATUSES = ['pending' => 'Menunggu', 'approved' => 'Disetujui', 'deducted' => 'Dipotong'];

    protected $attributes = ['status' => 'pending'];

    protected function casts(): array
    {
        return [
            'date' => Day::class, 'port_liters' => 'float', 'wsta_liters' => 'float', 'port_price' => 'float',
            'wsta_price' => 'float', 'standard_liters' => 'float', 'amount' => 'float',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (FuelClaim $claim) {
            $claim->amount = round($claim->port_liters * $claim->port_price + $claim->wsta_liters * $claim->wsta_price, 2);
        });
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

    public function isOver(float $tolerance): bool
    {
        return $this->variance() > $tolerance;
    }

    /** Rupiah of the liters above standard × (1 + tolerance), at the claim's average price per liter. */
    public function excessAmount(float $tolerance): float
    {
        $excessLiters = $this->liters() - $this->standard_liters * (1 + $tolerance);

        return $excessLiters > 0 && $this->liters() > 0 ? round($excessLiters * $this->amount / $this->liters(), 2) : 0;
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
            $claim = static::create($data + [
                'company_id' => $companyId,
                'number' => Numbers::next(self::class, $companyId, 'KS', $data['date']),
            ]);
        }
        $claim->syncTrips($tripIds);

        return $claim;
    }

    /** Recount the standard liters from the linked trips; call after (re)linking trips. */
    public function syncTrips(array $tripIds): void
    {
        Trip::where('fuel_claim_id', $this->id)->whereNotIn('id', $tripIds)->update(['fuel_claim_id' => null]);
        Trip::whereIn('id', $tripIds)->update(['fuel_claim_id' => $this->id]);
        $this->update(['standard_liters' => Trip::whereIn('id', $tripIds)->sum('standard_liters')]);
    }

    public function deductExcess(float $tolerance): void
    {
        $deduction = Deduction::create([
            'company_id' => $this->company_id, 'contact_id' => $this->driver_id, 'date' => $this->date,
            'amount' => $this->excessAmount($tolerance), 'source' => 'fuel_claim', 'source_id' => $this->id,
            'note' => "Kelebihan solar {$this->number}",
        ]);
        $this->update(['status' => 'deducted', 'deduction_id' => $deduction->id]);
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
