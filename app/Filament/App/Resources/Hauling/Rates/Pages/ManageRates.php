<?php

namespace App\Filament\App\Resources\Hauling\Rates\Pages;

use App\Filament\App\Resources\Hauling\Rates\RateResource;
use Filament\Actions\CreateAction;
use Filament\Resources\Pages\ManageRecords;

class ManageRates extends ManageRecords
{
    protected static string $resource = RateResource::class;

    protected function getHeaderActions(): array
    {
        return [CreateAction::make()->label('Tambah tarif')->modalWidth('4xl')];
    }
}
