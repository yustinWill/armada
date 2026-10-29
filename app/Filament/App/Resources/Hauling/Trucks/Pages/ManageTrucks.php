<?php

namespace App\Filament\App\Resources\Hauling\Trucks\Pages;

use App\Filament\App\Resources\Hauling\Trucks\TruckResource;
use Filament\Actions\CreateAction;
use Filament\Resources\Pages\ManageRecords;

class ManageTrucks extends ManageRecords
{
    protected static string $resource = TruckResource::class;

    protected function getHeaderActions(): array
    {
        return [CreateAction::make()->label('Tambah truk')->modalWidth('4xl')];
    }
}
