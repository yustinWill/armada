<?php

namespace App\Filament\App\Widgets\Hauling;

use App\Filament\App\Resources\Hauling\FuelClaims\FuelClaimResource;
use App\Models\Company;
use App\Models\Hauling\FuelClaim;
use Filament\Facades\Filament;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Filament\Widgets\TableWidget;

/** Claims waiting for a decision, the most over standard first. */
class PendingFuelClaims extends TableWidget
{
    protected static ?int $sort = 3;

    protected int|string|array $columnSpan = 'full';

    protected static ?string $heading = 'Klaim solar menunggu keputusan';

    public static function canView(): bool
    {
        return Filament::getTenant()?->code === Company::HAULING;
    }

    public function table(Table $table): Table
    {
        return $table
            ->query(fn () => FuelClaim::query()->with('truck', 'driver')->where('status', 'pending')
                ->orderByRaw('(port_liters + wsta_liters) / NULLIF(standard_liters, 0) DESC'))
            ->paginated([5, 10])
            ->defaultPaginationPageOption(5)
            ->columns([
                TextColumn::make('date')->label('Tanggal')->date('j M'),
                TextColumn::make('truck.code')->label('Truk'),
                TextColumn::make('driver.name')->label('Sopir'),
                TextColumn::make('variance')->label('Selisih')->badge()
                    ->state(fn (FuelClaim $record) => sprintf('%+.0f%%', $record->variance() * 100))
                    ->color(fn (FuelClaim $record) => $record->isOver(FuelClaimResource::tolerance()) ? 'danger' : 'success'),
                TextColumn::make('amount')->label('Nilai')->money('IDR', locale: 'id')->alignEnd(),
            ])
            ->recordUrl(fn () => FuelClaimResource::getUrl());
    }
}
