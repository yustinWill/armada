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
