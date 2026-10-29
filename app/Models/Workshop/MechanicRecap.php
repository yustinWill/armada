<?php

namespace App\Models\Workshop;

use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;

/** A mechanic's work in a period from before the system (the Lark recap), added to that period's commission. */
#[Unguarded]
class MechanicRecap extends Model
{
    protected $table = 'workshop_mechanic_recaps';

    protected function casts(): array
    {
        return ['share' => 'float'];
    }
}
