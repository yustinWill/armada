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

    /**
     * A Mitra truck's cost in a period whose settlement is made is refused (user, 2026-11-16): the settlement is a copy
     * of that period's laba, so the cost would never reach the partner (or, deleted, stay charged). A save that changes
     * nothing (a work order synced again) passes.
     */
    protected static function booted(): void
    {
        static::saving(function (self $e) {
            if ($e->exists && ! $e->isDirty()) {
                return;
            }
            $e->exists && $e->refuseIfSettled($e->original());
            $e->refuseIfSettled($e);
        });
        static::deleting(fn (self $e) => $e->refuseIfSettled($e->original()));
    }

    private function refuseIfSettled(self $e): void
    {
        $truck = $e->truck_id ? Truck::withoutGlobalScopes()->with('partner')->find($e->truck_id) : null;
        if (! $truck?->partner_id || ! $e->date) {
            return;
        }
        $day = $e->date->toDateString();
        $settlement = Settlement::withoutGlobalScopes()->where('partner_id', $truck->partner_id)
            ->whereHas('period', fn ($q) => $q->withoutGlobalScopes()->where('company_id', $e->company_id)->where('starts_on', '<=', $day)->where('ends_on', '>=', $day))->first();
        abort_if((bool) $settlement, 409, "Biaya truk {$truck->code} tanggal {$e->date->translatedFormat('j M Y')} sudah masuk settlement {$settlement?->number} ({$truck->partner->name}), "
            .'jadi tidak bisa ditambah, diubah atau dihapus. Catat koreksinya di periode berjalan.');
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
