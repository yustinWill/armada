<?php

namespace App\Filament\App\Resources\Workshop\WorkOrders\Pages;

use App\Filament\App\Resources\Workshop\WorkOrders\WorkOrderResource;
use Filament\Actions\EditAction;
use Filament\Resources\Pages\ViewRecord;
use Illuminate\Database\Eloquent\Model;

class ViewWorkOrder extends ViewRecord
{
    protected static string $resource = WorkOrderResource::class;

    protected function resolveRecord(int|string $key): Model
    {
        return parent::resolveRecord($key)->load('vehicle.owner', 'contact', 'driver', 'mechanics', 'receipts',
            'partLines.item', 'serviceLines.item', 'serviceLines.mechanics');
    }

    protected function getHeaderActions(): array
    {
        return [WorkOrderResource::finishAction()->after(fn () => $this->redirect(WorkOrderResource::getUrl('view', ['record' => $this->record]))), EditAction::make()];
    }
}
