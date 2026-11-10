<?php

namespace App\Models\Workshop;

use App\Casts\Day;
use App\Models\Concerns\LockedByDate;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** An instalment received on a credit work order. */
#[Unguarded]
class Receipt extends Model
{
    use LockedByDate;

    public function lockCompanyId(): ?int
    {
        return WorkOrder::withoutGlobalScopes()->whereKey($this->work_order_id)->value('company_id');
    }

    protected $table = 'workshop_receipts';

    protected function casts(): array
    {
        return ['date' => Day::class, 'amount' => 'float'];
    }

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }
}
