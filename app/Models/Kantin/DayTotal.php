<?php

namespace App\Models\Kantin;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;

/** A day's totals from the Lark sheet (sales the cashier never saw), added to that day's cashier sales. */
#[Unguarded]
class DayTotal extends Model
{
    use BelongsToCompany, LockedByDate;

    protected $table = 'kantin_day_totals';

    protected function casts(): array
    {
        return ['date' => Day::class, 'amount' => 'float', 'hpp' => 'float'];
    }
}
