<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** One master for customers, suppliers, drivers, mechanics, staff and truck partners, shared by all companies. */
#[Unguarded]
class Contact extends Model
{
    public const ROLES = [
        'customer' => 'Pelanggan',
        'supplier' => 'Pemasok',
        'driver' => 'Sopir',
        'mechanic' => 'Mekanik',
        'staff' => 'Karyawan',
        'partner' => 'Mitra truk',
    ];

    protected function casts(): array
    {
        return collect(self::ROLES)->mapWithKeys(fn ($l, $r) => ["is_{$r}" => 'boolean'])->all() + ['active' => 'boolean'];
    }

    /**
     * A picker option. An inactive contact is still sent, flagged: the picker hides it unless a document already uses it,
     * so editing an old document keeps showing who it was (components/pick.tsx).
     */
    public function option(): array
    {
        return ['value' => $this->id, 'label' => $this->label] + ($this->active ? [] : ['inactive' => true]);
    }

    /** "[D-04] Dedi Santoso", the label every picker and list uses. */
    public function getLabelAttribute(): string
    {
        return "[{$this->code}] {$this->name}";
    }

    public function scopeRole(Builder $q, string $role): void
    {
        $q->where("is_{$role}", true);
    }

    public function deductions(): HasMany
    {
        return $this->hasMany(Deduction::class);
    }
}
