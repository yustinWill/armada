<?php

namespace App\Models\Workshop;

use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use App\Models\Contact;
use App\Models\Period;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A mechanic's posted commission for a period: payable until paid_at. Written by App\Services\Workshop\Commissions. */
#[Unguarded]
class Commission extends Model
{
    use BelongsToCompany, LockedByDate;

    public function lockDate(): ?CarbonInterface
    {
        return Period::withoutGlobalScopes()->find($this->period_id)?->ends_on; // a period's document is dated its last day
    }

    protected $table = 'workshop_commissions';

    protected function casts(): array
    {
        return ['share' => 'float', 'deductions' => 'float', 'net' => 'float', 'paid_at' => 'datetime'];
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
