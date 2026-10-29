<?php

namespace App\Models\Hauling;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Contact;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/** A customer's contract from a date: Rp per ton-km, which weight is billed, and the shrinkage tolerance. */
#[Unguarded]
#[Table('hauling_rates')]
class Rate extends Model
{
    use BelongsToCompany;

    public const BASES = ['destination' => 'Timbangan tujuan', 'pit' => 'Timbangan tambang', 'lowest' => 'Terendah dari keduanya'];

    protected function casts(): array
    {
        return ['valid_from' => Day::class, 'rate_ton_km' => 'float', 'shrink_tolerance_pct' => 'float'];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'customer_id');
    }

    /** The contract in force for $customerId on $date. */
    public static function for(int $customerId, $date): ?self
    {
        return static::withoutGlobalScopes()->where('customer_id', $customerId)
            ->where('valid_from', '<=', Carbon::parse($date)->toDateString())
            ->orderByDesc('valid_from')->first();
    }
}
