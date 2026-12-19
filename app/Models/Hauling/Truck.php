<?php

namespace App\Models\Hauling;

use App\Casts\Day;
use App\Models\Company;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Contact;
use App\Models\Workshop\Vehicle;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** An own truck (partner_id null) or a partner's truck run by us and settled with the partner each period. */
#[Unguarded]
class Truck extends Model
{
    use BelongsToCompany;

    /** Every truck is also a vehicle in every Bengkel, so a work order can be opened for it; WorkshopBilling bills the job back by this code. */
    protected static function booted(): void
    {
        static::saved(function (self $truck) {
            app()->forgetInstance('vehicles.hauling'); // Vehicle::haulingCompany's lookups
            if (! $truck->wasRecentlyCreated && ! $truck->wasChanged(['code', 'partner_id'])) {
                return;
            }
            foreach (Company::ofKind(Company::WORKSHOP)->pluck('id') as $ws) {
                $vehicle = Vehicle::withoutGlobalScopes()->firstOrNew(['company_id' => $ws, 'code' => $truck->code]);
                if (! $vehicle->exists || $vehicle->type === 'internal') { // an outside vehicle with this plate is left as Bengkel set it
                    $vehicle->fill(['type' => 'internal', 'contact_id' => $truck->partner_id])->save();
                }
            }
        });
    }

    protected function casts(): array
    {
        return [
            'in_service_on' => Day::class, 'active' => 'boolean',
            'tank_liters' => 'float', 'leasing_per_month' => 'float', 'leasing_left' => 'float', 'dp_per_month' => 'float', 'dp_left' => 'float',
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
