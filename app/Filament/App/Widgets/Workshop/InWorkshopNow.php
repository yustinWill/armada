<?php

namespace App\Filament\App\Widgets\Workshop;

use App\Filament\App\Resources\Workshop\WorkOrders\WorkOrderResource;
use App\Models\Company;
use App\Models\Workshop\WorkOrder;
use Filament\Facades\Filament;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Filament\Widgets\TableWidget;

class InWorkshopNow extends TableWidget
{
    protected static ?int $sort = 2;

    protected int|string|array $columnSpan = 'full';

    protected static ?string $heading = 'Di bengkel sekarang';

    public static function canView(): bool
    {
        return Filament::getTenant()?->code === Company::WORKSHOP;
    }

    public function table(Table $table): Table
    {
        return $table
            ->query(WorkOrder::where('company_id', Filament::getTenant()->id)->open()->with('vehicle', 'mechanics'))
            ->defaultSort('in_at')
            ->paginated(false)
            ->recordUrl(fn (WorkOrder $record) => WorkOrderResource::getUrl('view', ['record' => $record]))
            ->columns([
                TextColumn::make('vehicle.code')->label('Kendaraan')->weight('bold'),
                TextColumn::make('complaint')->label('Keluhan')->placeholder('–'),
                TextColumn::make('in_at')->label('Masuk')->dateTime('j M H:i'),
                TextColumn::make('mechanics.name')->label('Mekanik')->listWithLineBreaks()->placeholder('Menunggu')
                    ->badge(fn ($state) => blank($state))->color(fn ($state) => blank($state) ? 'warning' : null),
            ]);
    }
}
