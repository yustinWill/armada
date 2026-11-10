<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Auth;

/**
 * Riwayat perubahan: every create, change and delete a signed-in user makes on an App\Models record (AppServiceProvider
 * listens to all of them). Imports, seeders and the scheduler run without a user and aren't logged. Hidden attributes
 * (password, remember_token) never go in. Rows that only follow from another record (SKIP) are left out: their
 * document's own row says what changed. A bulk query update or delete fires no model event and isn't logged.
 */
#[Unguarded]
class ChangeLog extends Model
{
    public const UPDATED_AT = null;

    public const ACTIONS = ['created' => 'Tambah', 'updated' => 'Ubah', 'deleted' => 'Hapus'];

    private const SKIP = [
        self::class, StockMovement::class, ImportRef::class, Kantin\DayTotal::class, Kantin\SaleLine::class, PurchaseLine::class,
        Workshop\WorkOrderLine::class, Workshop\LineMechanic::class, Workshop\OpnameLine::class, Workshop\MechanicRecap::class,
    ];

    protected function casts(): array
    {
        return ['changes' => 'array', 'created_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public static function record(string $action, Model $model): void
    {
        if (! Auth::id() || ! str_starts_with($model::class, 'App\\Models\\') || in_array($model::class, self::SKIP, true)) {
            return;
        }
        $hidden = array_flip([...$model->getHidden(), 'created_at', 'updated_at']);
        $changes = $action === 'updated'
            ? collect(array_diff_key($model->getChanges(), $hidden))->map(fn ($after, $key) => [$model->getRawOriginal($key), $after])->all()
            : array_diff_key($action === 'deleted' ? $model->getRawOriginal() : $model->getAttributes(), $hidden);
        if (! $changes) {
            return;
        }
        $company = $model->getAttribute('company_id') ?? (app()->bound(Company::CURRENT) ? app(Company::CURRENT)->id : null);
        static::create([
            'company_id' => $model instanceof Company ? $model->getKey() : $company,
            'user_id' => Auth::id(), 'action' => $action, 'subject_type' => $model::class, 'subject_id' => $model->getKey(),
            'label' => $model->getAttribute('number') ?? $model->getAttribute('code') ?? $model->getAttribute('name') ?? $model->getAttribute('plate'),
            'changes' => $changes,
        ]);
    }
}
