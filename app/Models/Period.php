<?php

namespace App\Models;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use App\Support\BusinessTime;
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

    /** Half a month (20 days or fewer, e.g. 1–14 or 15–end) or a whole one: the share of a monthly leasing or DP it charges (user, 2026-11-24). */
    public function monthShare(): float
    {
        return $this->starts_on->diffInDays($this->ends_on) + 1 <= 20 ? 0.5 : 1.0;
    }

    /** Salaries are monthly (user, 2026-11-24): the period that ends on the month's last day pays them. */
    public function paysSalary(): bool
    {
        return $this->ends_on->toDateString() === $this->ends_on->copy()->endOfMonth()->toDateString();
    }

    /** The half-month after the company's latest period (1–14, then 15–end), for the Tambah periode form. */
    public static function nextHalf(?self $last): array
    {
        $start = $last ? $last->ends_on->copy()->addDay() : BusinessTime::today();
        $first = $start->day <= 14;
        $start = $first ? $start->copy()->startOfMonth() : $start->copy()->day(15);
        $end = $first ? $start->copy()->day(14) : $start->copy()->endOfMonth();
        $n = $first ? 1 : 2;

        return ['code' => $start->format('Y-m')."-P{$n}", 'name' => $start->translatedFormat('M')." periode {$n}",
            'starts_on' => $start->toDateString(), 'ends_on' => $end->toDateString()];
    }

    protected function casts(): array
    {
        return ['starts_on' => Day::class, 'ends_on' => Day::class, 'closed_at' => 'datetime'];
    }
}
