<?php

namespace App\Filament\App\Resources\Shared\Purchases\Pages;

use App\Filament\App\Resources\Shared\Purchases\PurchaseResource;
use Filament\Actions\EditAction;
use Filament\Resources\Pages\ViewRecord;
use Illuminate\Database\Eloquent\Model;

class ViewPurchase extends ViewRecord
{
    protected static string $resource = PurchaseResource::class;

    protected function resolveRecord(int|string $key): Model
    {
        return parent::resolveRecord($key)->load('contact', 'lines.item');
    }

    protected function getHeaderActions(): array
    {
        return [EditAction::make()];
    }
}
