<?php

namespace App\Models;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;

/** A pay/settlement period of one company (default 1–15 and 16–end of month). */
#[Unguarded]
class Period extends Model
{
    use BelongsToCompany, LockedByDate;

    /** A period that starts on or before the lock can't change: its trips and slips are locked. */
    public function lockDate(): ?CarbonInterface
    {
        return $this->starts_on;
    }

    /** Fully inside the locked range: shown as Terkunci. */
    public function isLocked(): bool
    {
        return (bool) Company::cached($this->company_id)?->isLocked($this->ends_on);
    }

    protected function casts(): array
    {
        return ['starts_on' => Day::class, 'ends_on' => Day::class, 'closed_at' => 'datetime'];
    }
}
