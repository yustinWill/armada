<?php

namespace App\Models\Hauling;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Pit → port with its distance, the fuel one trip should take, and the default driver wage. */
#[Unguarded]
#[Table('hauling_routes')]
class Route extends Model
{
    use BelongsToCompany;

    protected function casts(): array
    {
        return ['km' => 'float', 'standard_liters' => 'float', 'default_wage' => 'float'];
    }

    public function origin(): BelongsTo
    {
        return $this->belongsTo(Place::class);
    }

    public function destination(): BelongsTo
    {
        return $this->belongsTo(Place::class);
    }

    public function wages(): HasMany
    {
        return $this->hasMany(Wage::class);
    }

    /** "[RTS-03-PLB] Pit C → Pelabuhan Utama · 59 km"; needs origin and destination loaded. */
    public function getLabelAttribute(): string
    {
        return "[{$this->code}] {$this->origin?->name} → {$this->destination?->name} · ".(float) $this->km.' km';
    }

    public function wageFor(Truck $truck): float
    {
        return (float) (Wage::where('route_id', $this->id)->where('truck_id', $truck->id)->value('amount') ?? $this->default_wage);
    }
}
