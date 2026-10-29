<?php

namespace App\Filament\App\Resources\Workshop\Mechanics\Pages;

use App\Filament\App\Resources\Workshop\Mechanics\MechanicResource;
use Filament\Actions\CreateAction;
use Filament\Resources\Pages\ManageRecords;

class ManageMechanics extends ManageRecords
{
    protected static string $resource = MechanicResource::class;

    protected function getHeaderActions(): array
    {
        return [CreateAction::make()->mutateDataUsing(fn (array $data) => $data + ['is_mechanic' => true])];
    }
}
