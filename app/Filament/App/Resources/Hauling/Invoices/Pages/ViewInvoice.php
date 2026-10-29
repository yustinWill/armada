<?php

namespace App\Filament\App\Resources\Hauling\Invoices\Pages;

use App\Filament\App\Resources\Hauling\Invoices\InvoiceResource;
use Filament\Actions\Action;
use Filament\Resources\Pages\ViewRecord;
use Filament\Support\Icons\Heroicon;
use Illuminate\Database\Eloquent\Model;

class ViewInvoice extends ViewRecord
{
    protected static string $resource = InvoiceResource::class;

    protected function resolveRecord(int|string $key): Model
    {
        return parent::resolveRecord($key)->load('customer', 'trips.route')->loadSum('payments', 'amount');
    }

    protected function getHeaderActions(): array
    {
        return [Action::make('print')->label('Cetak')->icon(Heroicon::Printer)->color('gray')->alpineClickHandler('window.print()')];
    }
}
