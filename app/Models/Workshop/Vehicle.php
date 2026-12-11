<?php

namespace App\Models\Workshop;

use App\Models\Concerns\BelongsToCompany;
use App\Models\Company;
use App\Models\Contact;
use App\Services\WorkshopBilling;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A vehicle the workshop serves. Internal = an Armada Hauling truck; its owner contact is set only for a partner truck. */
#[Unguarded]
class Vehicle extends Model
{
    use BelongsToCompany;

    protected $table = 'workshop_vehicles';

    public const TYPES = ['internal' => 'Internal', 'external' => 'Eksternal', 'franchise' => 'Franchise'];

    public const HAULING = '[HL] Armada Hauling';

    /** The Hauling company that runs the truck with this code (WorkshopBilling::truck), once per request. */
    public static function haulingCompany(string $code): ?Company
    {
        $all = app()->bound('vehicles.hauling') ? app('vehicles.hauling') : app()->instance('vehicles.hauling', new \ArrayObject);
        if (! $all->offsetExists($code)) {
            $all[$code] = ($truck = WorkshopBilling::truck($code)) ? Company::cached($truck->company_id) : null;
        }

        return $all[$code];
    }

    /** "[H2] Borneo Hauling": who an own truck's jobs are billed to. */
    public static function haulingOf(string $code): string
    {
        return ($c = self::haulingCompany($code)) ? "[{$c->code}] {$c->name}" : self::HAULING;
    }

    /** "kt1234xy" -> "KT 1234 XY", so one truck never gets two codes. */
    public static function plate(?string $code): string
    {
        return preg_replace(['/^([A-Z]+)\s*(\d)/', '/(\d)\s*([A-Z]+)$/'], '$1 $2', strtoupper(trim((string) $code)));
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'contact_id');
    }

    public function workOrders(): HasMany
    {
        return $this->hasMany(WorkOrder::class);
    }

    /** "[HRN 12] Internal · Mitra A"; needs `owner` loaded. */
    public function getLabelAttribute(): string
    {
        return "[{$this->code}] ".self::TYPES[$this->type].' · '.($this->owner?->name ?? self::haulingCompany($this->code)?->name ?? 'Armada Hauling');
    }

    /** A hauling truck owned by a partner: its jobs are paid potong from the partner's settlement. */
    public function isPartnerTruck(): bool
    {
        return $this->type === 'internal' && $this->contact_id !== null;
    }
}
