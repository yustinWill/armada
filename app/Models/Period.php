<?php

namespace App\Models;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;

/** A pay/settlement period of one company (default 1–15 and 16–end of month). */
#[Unguarded]
class Period extends Model
{
    use BelongsToCompany;

    protected function casts(): array
    {
        return ['starts_on' => Day::class, 'ends_on' => Day::class, 'closed_at' => 'datetime'];
    }
}
