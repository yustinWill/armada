<?php

namespace App\Models;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * The potong ledger: $contact owes $company. A sale paid "potong" writes one row; the next pay slip
 * or partner settlement of that contact nets every open row (any company) and stamps settled_at.
 */
#[Unguarded]
class Deduction extends Model
{
    use BelongsToCompany, LockedByDate;

    protected function casts(): array
    {
        return ['date' => Day::class, 'amount' => 'float', 'settled_at' => 'datetime'];
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function scopeOpen(Builder $q): void
    {
        $q->whereNull('settled_at');
    }
}
