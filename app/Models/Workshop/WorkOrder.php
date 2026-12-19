<?php

namespace App\Models\Workshop;

use App\Casts\Day;
use App\Models\Concerns\BelongsToCompany;
use App\Models\Concerns\LockedByDate;
use App\Models\Contact;
use App\Models\Deduction;
use App\Services\Stock;
use App\Services\WorkshopBilling;
use App\Support\BusinessTime;
use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A job on one vehicle: parts and services. While out_at is empty the vehicle is still in the workshop and nothing
 * is posted; once it is out, post() takes the parts out of stock at moving-average HPP and, for potong, writes the Deduction.
 */
#[Unguarded]
class WorkOrder extends Model
{
    use BelongsToCompany, LockedByDate;

    protected $table = 'workshop_work_orders';

    public const PAYMENTS = ['cash' => 'Tunai', 'credit' => 'Kredit', 'potong' => 'Potong'];

    // ponytail: one split for the workshop; make it a company setting when a second split exists.
    public const MECHANIC_SHARE = 0.6;

    public const CREDIT_DAYS = 30;

    protected static function booted(): void
    {
        static::saving(fn (WorkOrder $wo) => $wo->date = BusinessTime::date($wo->out_at)); // the day it went out, in WITA
    }

    protected function casts(): array
    {
        return [
            'in_at' => 'datetime', 'out_at' => 'datetime', 'date' => Day::class, 'due_on' => Day::class,
            'parts_total' => 'float', 'service_total' => 'float', 'total' => 'float', 'cost' => 'float',
        ];
    }

    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    /** Billed to; null = Armada Hauling (intercompany). */
    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function driver(): BelongsTo
    {
        return $this->belongsTo(Contact::class, 'driver_id');
    }

    public function mechanics(): BelongsToMany
    {
        return $this->belongsToMany(Contact::class, 'workshop_work_order_mechanics', 'work_order_id', 'contact_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(WorkOrderLine::class, 'work_order_id');
    }

    public function partLines(): HasMany
    {
        return $this->lines()->whereHas('item', fn ($q) => $q->where('kind', '!=', 'service'));
    }

    public function serviceLines(): HasMany
    {
        return $this->lines()->whereHas('item', fn ($q) => $q->where('kind', 'service'));
    }

    public function receipts(): HasMany
    {
        return $this->hasMany(Receipt::class, 'work_order_id');
    }

    public function scopeDone(Builder $q): void
    {
        $q->whereNotNull('out_at');
    }

    public function scopeOpen(Builder $q): void
    {
        $q->whereNull('out_at');
    }

    /** Finished credit work orders with `paid` summed (Piutang). */
    public function scopeCredit(Builder $q): void
    {
        $q->done()->where('payment', 'credit')->with('vehicle', 'contact')->withSum('receipts as paid', 'amount');
    }

    /** Credit work orders with something left to pay. */
    public function scopeUnpaid(Builder $q): void
    {
        $q->credit()->whereRaw('workshop_work_orders.total > (SELECT COALESCE(SUM(r.amount), 0) FROM workshop_receipts r WHERE r.work_order_id = workshop_work_orders.id)');
    }

    /** Internal vehicles are intercompany: billed to Armada Hauling as the truck's expense (WorkshopBilling); a partner bears it in their settlement. */
    public const BILLINGS = ['hauling' => 'Antar-perusahaan · Hauling', 'partner' => 'Antar-perusahaan · lewat settlement mitra', 'customer' => 'Pelanggan luar'];

    /** A key of BILLINGS; needs `vehicle`. */
    public function getBillingAttribute(): string
    {
        return $this->vehicle->type !== 'internal' ? 'customer' : ($this->vehicle->contact_id ? 'partner' : 'hauling');
    }

    public function getBillToAttribute(): string
    {
        return $this->contact?->label ?? Vehicle::haulingOf($this->vehicle->code);
    }

    /** Re-post after every save: totals, even mechanic shares, stock out at average HPP, the potong row, and the hauling bill. */
    public function post(): void
    {
        $this->loadMissing('vehicle');
        Stock::unpost('work_order', $this->id);
        // ponytail: a potong already netted on a slip keeps its amount; editing a settled job needs a correction row.
        Deduction::withoutGlobalScopes()->where('source', 'work_order')->where('source_id', $this->id)->whereNull('settled_at')->delete();

        $lines = $this->lines()->with('item', 'mechanics')->get();
        foreach ($lines as $line) {
            $move = $this->out_at && $line->item->kind !== 'service'
                ? Stock::post($line->item, $this->date, -$line->qty, null, 'work_order', $this->id, "{$this->number} · {$this->vehicle->code}")
                : null;
            $line->update(['unit_cost' => $move?->unit_cost]);
            if ($n = $line->mechanics->count()) {
                $line->mechanics()->updateExistingPivot($line->mechanics->pluck('id')->all(), ['share' => round(1 / $n, 6)]);
            }
        }

        [$services, $parts] = $lines->partition(fn ($l) => $l->item->kind === 'service');
        $this->update([
            'parts_total' => $parts->sum('amount'),
            'service_total' => $services->sum('amount'),
            'total' => $lines->sum('amount'),
            'cost' => $parts->sum(fn ($l) => round($l->qty * (float) $l->unit_cost, 2)),
            'due_on' => $this->payment === 'credit' && $this->date ? ($this->due_on ?? $this->date->copy()->addDays(self::CREDIT_DAYS)) : null,
        ]);

        // a hauling truck is billed to Hauling (below), never potong: a partner already bears it through truck P&L
        if ($this->out_at && $this->payment === 'potong' && $this->contact_id && $this->total > 0 && $this->vehicle->type !== 'internal'
            && ! Deduction::withoutGlobalScopes()->where('source', 'work_order')->where('source_id', $this->id)->exists()) {
            Deduction::create([
                'company_id' => $this->company_id, 'contact_id' => $this->contact_id, 'date' => $this->date, 'amount' => $this->total,
                'source' => 'work_order', 'source_id' => $this->id, 'note' => "{$this->number} · {$this->vehicle->code}",
            ]);
        }

        WorkshopBilling::sync($this);
    }
}
