<?php

namespace App\Models;

use App\Casts\Day;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** An instalment paid to the supplier on a credit purchase. */
#[Unguarded]
class PurchasePayment extends Model
{
    protected function casts(): array
    {
        return ['date' => Day::class, 'amount' => 'float'];
    }

    public function purchase(): BelongsTo
    {
        return $this->belongsTo(Purchase::class);
    }
}
