<?php

namespace App\Filament\App\Resources\Shared\Purchases\Pages;

use App\Filament\App\Resources\Shared\Purchases\PurchaseResource;
use App\Models\Purchase;
use App\Services\Numbers;
use Filament\Facades\Filament;
use Filament\Resources\Pages\CreateRecord;

class CreatePurchase extends CreateRecord
{
    protected static string $resource = PurchaseResource::class;

    protected function mutateFormDataBeforeCreate(array $data): array
    {
        return $data + ['number' => Numbers::next(Purchase::class, Filament::getTenant()->id, 'PB', $data['date'])];
    }

    protected function afterCreate(): void
    {
        $this->record->refresh()->post();
    }
}
