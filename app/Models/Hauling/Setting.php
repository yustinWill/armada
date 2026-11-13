<?php

namespace App\Models\Hauling;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;

/** One row per hauling company: advance %, fuel tolerance and fuel prices. */
#[Unguarded]
#[Table('hauling_settings')]
class Setting extends Model
{
    use BelongsToCompany;

    protected function casts(): array
    {
        return ['advance_pct' => 'float', 'fuel_tolerance_pct' => 'float', 'fuel_tolerance_liters' => 'float', 'fuel_price_port' => 'float', 'fuel_price_wsta' => 'float'];
    }

    /**
     * Litres a fuel claim may go over its standard before it is over: the larger of the percent of the standard and
     * the litres per ritase (user, 2026-11-13: a short route's 10% is a few litres, under the normal day-to-day swing).
     */
    public function fuelAllowance(float $standard, int $trips): float
    {
        return max($standard * $this->fuel_tolerance_pct, $this->fuel_tolerance_liters * $trips);
    }

    /** The same for a query on hauling_fuel_claims: [sql, bindings] of the allowance (CASE, not GREATEST: sqlite in tests). */
    public function fuelAllowanceSql(): array
    {
        $trips = '(SELECT COUNT(*) FROM hauling_trips WHERE hauling_trips.fuel_claim_id = hauling_fuel_claims.id)';

        return ["(CASE WHEN standard_liters * ? > ? * {$trips} THEN standard_liters * ? ELSE ? * {$trips} END)",
            [$this->fuel_tolerance_pct, $this->fuel_tolerance_liters, $this->fuel_tolerance_pct, $this->fuel_tolerance_liters]];
    }

    /** "10%" or "10% atau 8 L per ritase", for the pages. */
    public function fuelToleranceLabel(): string
    {
        $pct = rtrim(rtrim(number_format($this->fuel_tolerance_pct * 100, 1, ',', '.'), '0'), ',').'%';

        return $this->fuel_tolerance_liters > 0 ? $pct.' atau '.rtrim(rtrim(number_format($this->fuel_tolerance_liters, 1, ',', '.'), '0'), ',').' L per ritase' : $pct;
    }

    public static function for(int $companyId): self
    {
        return static::withoutGlobalScopes()->firstOrCreate(['company_id' => $companyId]);
    }
}
