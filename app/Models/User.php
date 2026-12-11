<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

#[Fillable(['name', 'email', 'password', 'is_owner', 'is_accountant', 'is_active'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * A new password (own, or set by the owner at /pengguna) or being made Nonaktif signs the user out everywhere
     * else: their other sessions are deleted and "remember me" cookies stop working.
     */
    protected static function booted(): void
    {
        static::updating(function (User $user) {
            if ($user->isDirty('password') || ($user->isDirty('is_active') && ! $user->is_active)) {
                $user->remember_token = Str::random(60);
            }
        });
        static::updated(function (User $user) {
            if ($user->wasChanged('password') || ($user->wasChanged('is_active') && ! $user->is_active)) {
                DB::table('sessions')->where('user_id', $user->id)->where('id', '!=', session()->getId())->delete();
            }
        });
    }

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_owner' => 'boolean',
            'is_accountant' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    public function companies(): BelongsToMany
    {
        return $this->belongsToMany(Company::class)->withPivot('role'); // kepala | admin | kasir (App\Support\Access)
    }

    /** Owner and accountant see every company; anyone else the companies they have a role in. */
    public function accessibleCompanies(): Collection
    {
        return $this->is_owner || $this->is_accountant ? Company::listed()->get() : $this->companies->sortBy(fn ($c) => [array_search($c->kind, array_keys(Company::KINDS)), $c->id])->values();
    }

    public function canOpen(Company $company): bool
    {
        return $this->is_owner || $this->is_accountant || $this->companies->contains('id', $company->id);
    }
}
