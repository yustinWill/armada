<?php

namespace App\Filament\App\Widgets\Kantin;

use App\Models\Company;
use App\Services\Kantin\Report;
use Filament\Facades\Filament;
use Filament\Widgets\Widget;

/** The pack-vs-unit price problem: goods bought above their sell price. Hidden when there is none. */
class PriceNotice extends Widget
{
    protected static ?int $sort = -20;

    protected int|string|array $columnSpan = 'full';

    protected string $view = 'filament.kantin.price-notice-widget';

    public static function canView(): bool
    {
        return Filament::getTenant()?->code === Company::KANTIN && Report::overpriced(Filament::getTenant())->isNotEmpty();
    }

    protected function getViewData(): array
    {
        return ['items' => Report::overpriced(Filament::getTenant())];
    }
}
