<?php

namespace App\Filament\App\Resources\Kantin\Sales\Pages;

use App\Filament\App\Resources\Kantin\Sales\SaleResource;
use Filament\Resources\Pages\ViewRecord;
use Illuminate\Database\Eloquent\Model;

class ViewSale extends ViewRecord
{
    protected static string $resource = SaleResource::class;

    protected function resolveRecord(int|string $key): Model
    {
        return parent::resolveRecord($key)->load('contact', 'lines.item', 'deduction');
    }

    protected function getHeaderActions(): array
    {
        return [SaleResource::voidAction()->successRedirectUrl(SaleResource::getUrl())];
    }
}
