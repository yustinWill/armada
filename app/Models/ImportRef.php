<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Unguarded;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;

/** Which source record (a Lark row) an imported armada row came from; see the import_refs migration. */
#[Unguarded]
class ImportRef extends Model
{
    public const UPDATED_AT = null;

    public static function has(string $source, string $base, string $table, string $recordId): bool
    {
        return static::where(compact('source', 'base', 'table') + ['record_id' => $recordId])->exists();
    }

    public static function remember(string $source, string $base, string $table, string $recordId, Model $model): void
    {
        static::firstOrCreate(compact('source', 'base', 'table') + ['record_id' => $recordId, 'model_type' => $model->getMorphClass(), 'model_id' => $model->getKey()]);
    }

    public function model(): MorphTo
    {
        return $this->morphTo();
    }
}
