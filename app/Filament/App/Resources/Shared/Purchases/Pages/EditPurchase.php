<?php

namespace App\Filament\App\Resources\Shared\Purchases\Pages;

use App\Filament\App\Resources\Shared\Purchases\PurchaseResource;
use Filament\Actions\ViewAction;
use Filament\Resources\Pages\EditRecord;

class EditPurchase extends EditRecord
{
    protected static string $resource = PurchaseResource::class;

    protected function getHeaderActions(): array
    {
        return [ViewAction::make()];
    }

    protected function afterSave(): void
    {
        $this->record->refresh()->post();
    }
}
