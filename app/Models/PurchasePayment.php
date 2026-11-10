<?php

namespace App\Models;

use App\Casts\Day;
use App\Models\Concerns\LockedByDate;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** An instalment paid to the supplier on a credit purchase. */
#[Unguarded]
class PurchasePayment extends Model
{
    use LockedByDate;

    public function lockCompanyId(): ?int
    {
        return Purchase::withoutGlobalScopes()->whereKey($this->purchase_id)->value('company_id');
    }

    protected function casts(): array
    {
        return ['date' => Day::class, 'amount' => 'float'];
    }

    public function purchase(): BelongsTo
    {
        return $this->belongsTo(Purchase::class);
    }
}
