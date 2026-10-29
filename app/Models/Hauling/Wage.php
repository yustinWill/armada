<?php

namespace App\Models\Hauling;

use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Attributes\WithoutTimestamps;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Driver pay per trip for one truck on one route (the sheet's Master Upah). */
#[Unguarded]
#[WithoutTimestamps]
#[Table('hauling_wages')]
class Wage extends Model
{
    protected function casts(): array
    {
        return ['amount' => 'float'];
    }

    public function truck(): BelongsTo
    {
        return $this->belongsTo(Truck::class);
    }
}
