<?php

namespace App\Models\Hauling;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Contact;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** An own truck (partner_id null) or a partner's truck run by us and settled with the partner each period. */
#[Unguarded]
class Truck extends Model
{
    use BelongsToCompany;

    protected function casts(): array
    {
        return [
            'in_service_on' => Day::class, 'active' => 'boolean',
            'tank_liters' => 'float', 'leasing_per_period' => 'float', 'leasing_left' => 'float', 'dp_per_period' => 'float', 'dp_left' => 'float',
        ];
    }

    public function partner(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'partner_id');
    }

    public function trips(): HasMany
    {
        return $this->hasMany(Trip::class);
    }

    public function isOwn(): bool
    {
        return $this->partner_id === null;
    }

    /** "[AL 81] Hino 500 · Mitra A"; needs partner loaded for partner trucks. */
    public function getLabelAttribute(): string
    {
        return "[{$this->code}] ".collect([$this->model, $this->partner?->name])->filter()->implode(' · ');
    }
}
