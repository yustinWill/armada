<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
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

    /** A mechanic made in a Bengkel (Mekanik or Kontak) works there until their Bengkels are set on Mekanik. */
    protected static function booted(): void
    {
        static::saved(function (self $c) {
            $here = app()->bound(Company::CURRENT) ? app(Company::CURRENT) : null;
            if ($c->is_mechanic && $here?->kind === Company::WORKSHOP && ! $c->bengkels()->exists()) {
                $c->bengkels()->attach($here->id);
            }
        });
    }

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

    /** The Bengkel(s) a mechanic works in (workshop_mechanics): their Dasbor, Papan Mekanik, job picker and Komisi list them. */
    public function bengkels(): BelongsToMany
    {
        return $this->belongsToMany(Company::class, 'workshop_mechanics');
    }

    /** Mechanics of one Bengkel, plus anyone in $also (still on its open jobs, or with work in a period being paid). */
    public function scopeMechanicsOf(Builder $q, int $companyId, iterable $also = []): void
    {
        $also = collect($also)->all();
        $q->role('mechanic')->where(fn ($q) => $q->whereHas('bengkels', fn ($b) => $b->whereKey($companyId))->orWhereIn('id', $also));
    }

    public function deductions(): HasMany
    {
        return $this->hasMany(Deduction::class);
    }
}
