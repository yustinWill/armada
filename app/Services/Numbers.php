<?php

namespace App\Services;

use App\Support\BusinessTime;
use Illuminate\Support\Carbon;

/** Document numbers <PREFIX>-{YY}{MM}-{NNNN}, counted per company and month. */
class Numbers
{
    // ponytail: max()+1 without a lock; two saves in the same second can collide. Add a counters table with lockForUpdate before go-live (riyo's TransactionNumberService).
    public static function next(string $modelClass, int $companyId, string $prefix, $date = null, string $column = 'number'): string
    {
        $stem = $prefix.'-'.($date ? Carbon::parse($date) : BusinessTime::today())->format('ym').'-';
        $last = $modelClass::withoutGlobalScopes()->where('company_id', $companyId)
            ->where($column, 'like', $stem.'%')->max($column);

        return $stem.str_pad((string) ((int) substr((string) $last, -4) + 1), 4, '0', STR_PAD_LEFT);
    }
}
