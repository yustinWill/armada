<?php

namespace App\Models\Shared;

use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use App\Models\Contact;
use App\Models\Period;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A staff member's posted pay for a period: base + overtime + bonus − deductions, payable until paid_at. */
#[Unguarded]
class PaySlip extends Model
{
    use BelongsToCompany, LockedByDate;

    public function lockDate(): ?CarbonInterface
    {
        return Period::withoutGlobalScopes()->find($this->period_id)?->ends_on; // a period's document is dated its last day
    }

    protected function casts(): array
    {
        return ['base_pay' => 'float', 'overtime' => 'float', 'bonus' => 'float', 'deductions' => 'float', 'net' => 'float', 'paid_at' => 'datetime'];
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(Period::class);
    }
}
