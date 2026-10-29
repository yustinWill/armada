<?php

namespace App\Filament\App\Resources\Hauling\Settlements\Pages;

use App\Filament\App\Resources\Hauling\Settlements\SettlementResource;
use Filament\Actions\Action;
use Filament\Resources\Pages\ViewRecord;
use Filament\Support\Icons\Heroicon;
use Illuminate\Database\Eloquent\Model;

class ViewSettlement extends ViewRecord
{
    protected static string $resource = SettlementResource::class;

    protected function resolveRecord(int|string $key): Model
    {
        return parent::resolveRecord($key)->load('partner', 'period');
    }

    protected function getHeaderActions(): array
    {
        return [Action::make('print')->label('Cetak')->icon(Heroicon::Printer)->color('gray')->alpineClickHandler('window.print()')];
    }
}
