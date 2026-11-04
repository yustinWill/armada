<?php

namespace App\Services;

use App\Support\BusinessTime;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/** Document numbers <PREFIX>-{YY}{MM}-{NNNN}, counted per company and month. Call inside the transaction that saves the document. */
class Numbers
{
    // ponytail: one lock for all companies, held until the saver commits, so saves queue; rows per company if the queue ever shows.
    public static function next(string $modelClass, int $companyId, string $prefix, $date = null, string $column = 'number'): string
    {
        DB::table('number_lock')->lockForUpdate()->sole();
        $stem = $prefix.'-'.($date ? Carbon::parse($date) : BusinessTime::today())->format('ym').'-';
        // locking read: a plain one sees the transaction's snapshot, which can predate the save this one just queued behind
        $last = $modelClass::withoutGlobalScopes()->where('company_id', $companyId)
            ->where($column, 'like', $stem.'%')->lockForUpdate()->max($column);

        return $stem.str_pad((string) ((int) substr((string) $last, -4) + 1), 4, '0', STR_PAD_LEFT);
    }
}
