<?php

namespace App\Filament\App\Widgets\Kantin;

use App\Models\Company;
use Filament\Facades\Filament;

/** Shows a dashboard widget only on /app/KT. */
trait KantinOnly
{
    public static function canView(): bool
    {
        return Filament::getTenant()?->code === Company::KANTIN;
    }
}
