<?php

namespace App\Filament\App\Resources\Workshop\Opnames\Pages;

use App\Filament\App\Resources\Workshop\Opnames\OpnameResource;
use Filament\Actions\CreateAction;
use Filament\Resources\Pages\ListRecords;

class ListOpnames extends ListRecords
{
    protected static string $resource = OpnameResource::class;

    protected function getHeaderActions(): array
    {
        return [CreateAction::make()->label('Opname baru')];
    }
}
