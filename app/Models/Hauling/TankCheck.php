<?php

namespace App\Models\Hauling;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use App\Models\User;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Cek tangki: the litres actually in a truck's tank at the end of a day; the tank estimate (FuelBalance) continues from it. */
#[Unguarded]
#[Table('hauling_tank_checks')]
class TankCheck extends Model
{
    use BelongsToCompany, LockedByDate, SoftDeletes;

    protected function casts(): array
    {
        return ['date' => Day::class, 'liters' => 'float'];
    }

    public function truck(): BelongsTo
    {
        return $this->belongsTo(Truck::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function remover(): BelongsTo
    {
        return $this->belongsTo(User::class, 'deleted_by');
    }
}
