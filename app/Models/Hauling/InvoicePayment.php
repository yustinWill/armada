<?php

namespace App\Models\Hauling;

use App\Casts\Day;
use App\Models\Concerns\LockedByDate;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Unguarded]
#[Table('hauling_invoice_payments')]
class InvoicePayment extends Model
{
    use LockedByDate;

    public function lockCompanyId(): ?int
    {
        return Invoice::withoutGlobalScopes()->whereKey($this->invoice_id)->value('company_id');
    }

    public const METHODS = ['transfer' => 'Transfer', 'cash' => 'Tunai', 'offset' => 'Potong utang kita'];

    protected function casts(): array
    {
        return ['date' => Day::class, 'amount' => 'float'];
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }
}
