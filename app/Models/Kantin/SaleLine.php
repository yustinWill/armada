<?php

namespace App\Models\Kantin;

use App\Models\Item;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Attributes\WithoutTimestamps;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Unguarded]
#[WithoutTimestamps]
class SaleLine extends Model
{
    protected $table = 'kantin_sale_lines';

    protected static function booted(): void
    {
        static::saving(fn (SaleLine $line) => $line->amount = round($line->qty * $line->price, 2));
    }

    protected function casts(): array
    {
        return ['qty' => 'float', 'price' => 'float', 'amount' => 'float', 'cost' => 'float', 'hpp' => 'float'];
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(Item::class);
    }
}
