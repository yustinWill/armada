<?php

namespace App\Filament\App\Resources\Shared\Contacts\Pages;

use App\Filament\App\Resources\Shared\Contacts\ContactResource;
use Filament\Actions\CreateAction;
use Filament\Resources\Pages\ManageRecords;

class ManageContacts extends ManageRecords
{
    protected static string $resource = ContactResource::class;

    protected function getHeaderActions(): array
    {
        return [
            CreateAction::make(),
        ];
    }
}
