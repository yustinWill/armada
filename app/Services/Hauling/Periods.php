<?php

namespace App\Services\Hauling;

use App\Models\Company;
use App\Models\Period;
use App\Support\BusinessTime;

/** The current company's periods for pickers; "current" = the latest one that has started. */
class Periods
{
    /** The company in the URL. */
    private static function companyId(): int
    {
        return app(Company::CURRENT)->id;
    }

    public static function current(): ?Period
    {
        return Period::where('company_id', self::companyId())->where('starts_on', '<=', BusinessTime::today()->toDateString())
            ->orderByDesc('starts_on')->first();
    }

    public static function options(): array
    {
        return Period::where('company_id', self::companyId())->orderByDesc('starts_on')->get()
            ->mapWithKeys(fn (Period $p) => [$p->id => "{$p->name} · {$p->starts_on->translatedFormat('j M')}–{$p->ends_on->translatedFormat('j M Y')}"])->all();
    }

    public static function find(mixed $id): ?Period
    {
        return $id ? Period::find($id) : static::current();
    }
}
