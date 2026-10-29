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
        return ['advance_pct' => 'float', 'fuel_tolerance_pct' => 'float', 'fuel_price_port' => 'float', 'fuel_price_wsta' => 'float'];
    }

    public static function for(int $companyId): self
    {
        return static::withoutGlobalScopes()->firstOrCreate(['company_id' => $companyId]);
    }
}
