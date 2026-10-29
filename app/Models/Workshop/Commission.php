<?php

namespace App\Models\Workshop;

use App\Models\Concerns\BelongsToCompany;
use App\Models\Contact;
use App\Models\Period;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A mechanic's posted commission for a period: payable until paid_at. Written by App\Services\Workshop\Commissions. */
#[Unguarded]
class Commission extends Model
{
    use BelongsToCompany;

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
