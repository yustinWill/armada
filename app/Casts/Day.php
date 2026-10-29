<?php

namespace App\Casts;

use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Support\Carbon;

/**
 * A date-only column, always stored as Y-m-d. Eloquent's `date` cast stores "2026-09-13 00:00:00" on sqlite,
 * so `where('date', '<=', '2026-09-13')` misses that same day. Use `Day::class` for every date-only column.
 */
class Day implements CastsAttributes
{
    public function get($model, string $key, mixed $value, array $attributes): ?Carbon
    {
        return $value === null ? null : Carbon::parse($value)->startOfDay();
    }

    public function set($model, string $key, mixed $value, array $attributes): ?string
    {
        return $value === null || $value === '' ? null : Carbon::parse($value)->toDateString();
    }
}
