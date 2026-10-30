<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Filament\Models\Contracts\FilamentUser;
use Filament\Models\Contracts\HasTenants;
use Filament\Panel;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Collection;

#[Fillable(['name', 'email', 'password', 'is_owner', 'is_accountant'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable implements FilamentUser, HasTenants
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_owner' => 'boolean',
            'is_accountant' => 'boolean',
        ];
    }

    public function companies(): BelongsToMany
    {
        return $this->belongsToMany(Company::class)->withPivot('role'); // kepala | admin | kasir (App\Support\Access)
    }

    /** Owner and accountant see every company; anyone else the companies they have a role in. */
    public function canAccessPanel(Panel $panel): bool
    {
        return $panel->getId() === 'app' || $this->is_owner;
    }

    public function getTenants(Panel $panel): Collection
    {
        return $this->is_owner || $this->is_accountant ? Company::orderBy('id')->get() : $this->companies;
    }

    public function canAccessTenant(Model $tenant): bool
    {
        return $this->is_owner || $this->is_accountant || $this->companies()->whereKey($tenant)->exists();
    }
}
