<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Attributes\WithoutTimestamps;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Unguarded]
#[WithoutTimestamps]
class PurchaseLine extends Model
{
    protected static function booted(): void
    {
        static::saving(fn (PurchaseLine $line) => $line->amount = round($line->qty * $line->price, 2));
    }

    protected function casts(): array
    {
        return ['qty' => 'float', 'pack_size' => 'float', 'price' => 'float', 'amount' => 'float'];
    }

    public function purchase(): BelongsTo
    {
        return $this->belongsTo(Purchase::class);
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(Item::class);
    }
}
