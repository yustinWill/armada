<?php

namespace App\Filament\Concerns;

use Filament\Facades\Filament;

/**
 * Shows a resource or page only in the listed companies of /app:
 *   use ForCompanies; protected static array $companies = [Company::WORKSHOP];
 */
trait ForCompanies
{
    public static function canAccess(array $parameters = []): bool
    {
        return in_array(Filament::getTenant()?->code, static::$companies, true);
    }
}
