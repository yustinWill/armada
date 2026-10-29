<?php

namespace App\Filament\App\Resources\Kantin\Sales\Pages;

use App\Filament\App\Pages\Kantin\Kasir;
use App\Filament\App\Resources\Kantin\Sales\SaleResource;
use Filament\Actions\Action;
use Filament\Resources\Pages\ListRecords;
use Filament\Support\Icons\Heroicon;

class ListSales extends ListRecords
{
    protected static string $resource = SaleResource::class;

    protected function getHeaderActions(): array
    {
        return [Action::make('kasir')->label('Buka Kasir')->icon(Heroicon::OutlinedCalculator)->url(Kasir::getUrl())];
    }
}
