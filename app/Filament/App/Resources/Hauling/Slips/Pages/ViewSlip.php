<?php

namespace App\Filament\App\Resources\Hauling\Slips\Pages;

use App\Filament\App\Resources\Hauling\Slips\SlipResource;
use Filament\Actions\Action;
use Filament\Resources\Pages\ViewRecord;
use Filament\Support\Icons\Heroicon;
use Illuminate\Database\Eloquent\Model;

class ViewSlip extends ViewRecord
{
    protected static string $resource = SlipResource::class;

    protected function resolveRecord(int|string $key): Model
    {
        return parent::resolveRecord($key)->load('driver', 'period', 'trips.truck', 'trips.route', 'settledDeductions.company');
    }

    protected function getHeaderActions(): array
    {
        return [Action::make('print')->label('Cetak')->icon(Heroicon::Printer)->color('gray')->alpineClickHandler('window.print()')];
    }
}
