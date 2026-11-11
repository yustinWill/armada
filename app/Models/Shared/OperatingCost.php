<?php

namespace App\Models\Shared;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use App\Models\Period;
use App\Services\Numbers;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/** Biaya operasional (user, 2026-11-11): a Bengkel or Kantin running cost, a beban in that company's Laba Rugi. */
#[Unguarded]
class OperatingCost extends Model
{
    use BelongsToCompany, LockedByDate;

    public const KINDS = [
        'electricity' => 'Listrik', 'water' => 'Air', 'rent' => 'Sewa', 'supplies' => 'Bahan habis pakai',
        'repair' => 'Perawatan & perbaikan', 'transport' => 'Transport & BBM', 'other' => 'Lainnya',
    ];

    protected function casts(): array
    {
        return ['date' => Day::class, 'amount' => 'float'];
    }

    /** A new cost numbered BO- on its date. */
    public static function record(array $data, int $companyId): self
    {
        return DB::transaction(fn () => static::create($data + ['company_id' => $companyId, 'number' => Numbers::next(self::class, $companyId, 'BO', $data['date'])]));
    }

    /** [[label, amount]] per kind in the period, for Laba Rugi; [] when there is none. */
    public static function forPeriod(Period $period): array
    {
        return static::withoutGlobalScopes()->where('company_id', $period->company_id)
            ->whereBetween('date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()])
            ->groupBy('kind')->selectRaw('kind, SUM(amount) amount')->orderBy('kind')->toBase()->get()
            ->map(fn ($r) => ['Biaya operasional · '.self::KINDS[$r->kind], (float) $r->amount])->all();
    }
}
