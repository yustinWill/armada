<?php

namespace App\Services\Hauling;

use App\Models\Period;
use Filament\Facades\Filament;

/** The current company's periods for pickers; "current" = the latest one that has started. */
class Periods
{
    public static function current(): ?Period
    {
        return Period::where('company_id', Filament::getTenant()->id)->where('starts_on', '<=', today()->toDateString())
            ->orderByDesc('starts_on')->first();
    }

    public static function options(): array
    {
        return Period::where('company_id', Filament::getTenant()->id)->orderByDesc('starts_on')->get()
            ->mapWithKeys(fn (Period $p) => [$p->id => "{$p->name} · {$p->starts_on->translatedFormat('j M')}–{$p->ends_on->translatedFormat('j M Y')}"])->all();
    }

    public static function find(mixed $id): ?Period
    {
        return $id ? Period::find($id) : static::current();
    }
}
