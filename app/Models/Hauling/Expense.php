<?php

namespace App\Models\Hauling;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use App\Services\Numbers;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;

/** A cost charged to a truck: road costs on a trip, or a Bengkel WSTA bill (kind workshop). */
#[Unguarded]
#[Table('hauling_expenses')]
class Expense extends Model
{
    use BelongsToCompany, LockedByDate;

    public const KINDS = [
        'toll' => 'Tol', 'parking' => 'Parkir', 'tire' => 'Ban di jalan', 'fine' => 'Tilang', 'tow' => 'Derek',
        'workshop' => 'Tagihan bengkel', 'other' => 'Lainnya',
    ];

    protected function casts(): array
    {
        return ['date' => Day::class, 'amount' => 'float'];
    }

    /** A Mitra truck's cost in a settled period is refused (Settlement::refuseIfCovers); a save that changes nothing (a work order synced again) passes. */
    protected static function booted(): void
    {
        static::saving(function (self $e) {
            if ($e->exists && ! $e->isDirty()) {
                return;
            }
            $e->exists && Settlement::refuseIfCovers($e->original(), 'Biaya');
            Settlement::refuseIfCovers($e, 'Biaya');
        });
        static::deleting(fn (self $e) => Settlement::refuseIfCovers($e->original(), 'Biaya'));
    }

    /** A new expense numbered BL- on its date. */
    public static function record(array $data, int $companyId): self
    {
        return DB::transaction(fn () => static::create($data + ['company_id' => $companyId, 'number' => Numbers::next(self::class, $companyId, 'BL', $data['date'])]));
    }

    public function truck(): BelongsTo
    {
        return $this->belongsTo(Truck::class);
    }

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }
}
