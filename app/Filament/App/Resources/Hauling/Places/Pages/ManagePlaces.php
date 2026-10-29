<?php

namespace App\Filament\App\Resources\Hauling\Places\Pages;

use App\Filament\App\Resources\Hauling\Places\PlaceResource;
use Filament\Actions\CreateAction;
use Filament\Resources\Pages\ManageRecords;

class ManagePlaces extends ManageRecords
{
    protected static string $resource = PlaceResource::class;

    protected function getHeaderActions(): array
    {
        return [CreateAction::make()->label('Tambah lokasi')->modalWidth('4xl')];
    }
}
