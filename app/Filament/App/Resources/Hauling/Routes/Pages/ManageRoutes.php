<?php

namespace App\Filament\App\Resources\Hauling\Routes\Pages;

use App\Filament\App\Resources\Hauling\Routes\RouteResource;
use Filament\Actions\CreateAction;
use Filament\Resources\Pages\ManageRecords;

class ManageRoutes extends ManageRecords
{
    protected static string $resource = RouteResource::class;

    protected function getHeaderActions(): array
    {
        return [CreateAction::make()->label('Tambah rute')->modalWidth('4xl')];
    }
}
