<?php

namespace App\Filament\App\Resources\Shared\Periods\Pages;

use App\Filament\App\Resources\Shared\Periods\PeriodResource;
use Filament\Actions\CreateAction;
use Filament\Resources\Pages\ManageRecords;

class ManagePeriods extends ManageRecords
{
    protected static string $resource = PeriodResource::class;

    protected function getHeaderActions(): array
    {
        return [
            CreateAction::make(),
        ];
    }
}
