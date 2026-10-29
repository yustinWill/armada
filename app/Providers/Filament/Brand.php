<?php

namespace App\Providers\Filament;

use Filament\Panel;
use Filament\Support\Colors\Color;
use Filament\Support\Enums\Width;

/** What both panels share: login, look, and the save-safety switches. */
class Brand
{
    public static function apply(Panel $panel): Panel
    {
        return $panel
            ->login()
            ->brandName('armada')
            ->colors([
                'primary' => Color::Sky,
                'gray' => Color::Zinc,
                'danger' => Color::Rose,
                'warning' => Color::Amber,
                'success' => Color::Emerald,
                'info' => Color::Blue,
            ])
            ->font('Inter')
            ->maxContentWidth(Width::Full)
            ->sidebarCollapsibleOnDesktop()
            ->spa()
            ->unsavedChangesAlerts()
            ->databaseTransactions();
    }
}
