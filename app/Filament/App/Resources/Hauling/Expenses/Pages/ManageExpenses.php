<?php

namespace App\Filament\App\Resources\Hauling\Expenses\Pages;

use App\Filament\App\Resources\Hauling\Expenses\ExpenseResource;
use Filament\Actions\CreateAction;
use Filament\Resources\Pages\ManageRecords;

class ManageExpenses extends ManageRecords
{
    protected static string $resource = ExpenseResource::class;

    protected function getHeaderActions(): array
    {
        return [CreateAction::make()->label('Catat biaya')->using(fn (array $data) => ExpenseResource::create($data))];
    }
}
