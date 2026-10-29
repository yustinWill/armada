<?php

namespace App\Filament\App\Resources\Workshop\WorkOrders\Pages;

use App\Filament\App\Resources\Workshop\WorkOrders\WorkOrderResource;
use App\Models\Workshop\WorkOrder;
use App\Services\Numbers;
use Filament\Facades\Filament;
use Filament\Resources\Pages\CreateRecord;

class CreateWorkOrder extends CreateRecord
{
    protected static string $resource = WorkOrderResource::class;

    protected function mutateFormDataBeforeCreate(array $data): array
    {
        return $data + ['number' => Numbers::next(WorkOrder::class, Filament::getTenant()->id, 'WO', $data['in_at'])];
    }

    protected function afterCreate(): void
    {
        $this->record->refresh()->post();
    }

    protected function getRedirectUrl(): string
    {
        return $this->getResource()::getUrl('view', ['record' => $this->record]);
    }
}
