<?php

namespace App\Models\Shared;

use App\Models\Concerns\BelongsToCompany;
use App\Models\Contact;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A staff member on a company's payroll, with their base pay per period (App\Services\Payroll). */
#[Unguarded]
class Employee extends Model
{
    use BelongsToCompany;

    protected function casts(): array
    {
        return ['base_pay' => 'float'];
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }
}
