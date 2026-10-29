<?php

namespace App\Models\Workshop;

use App\Models\Item;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Attributes\WithoutTimestamps;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Unguarded]
#[WithoutTimestamps]
class OpnameLine extends Model
{
    protected $table = 'workshop_opname_lines';

    protected function casts(): array
    {
        return ['system_qty' => 'float', 'counted_qty' => 'float', 'diff' => 'float', 'unit_cost' => 'float'];
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(Item::class);
    }
}
