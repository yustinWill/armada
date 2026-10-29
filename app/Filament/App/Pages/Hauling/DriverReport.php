<?php

namespace App\Filament\App\Pages\Hauling;

use App\Models\Period;
use App\Services\Hauling\Productivity;
use BackedEnum;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Illuminate\Support\Collection;

/** Produktivitas sopir: trips, tonnes, working days and fuel against standard per driver. */
class DriverReport extends ReportPage
{
    protected static ?string $slug = 'laporan-sopir';

    protected static ?string $navigationLabel = 'Sopir';

    protected static ?string $title = 'Produktivitas Sopir';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedUserGroup;

    protected static ?int $navigationSort = 2;

    protected string $searchKey = 'driver';

    protected function rows(Period $period): Collection
    {
        return Productivity::byDriver($period);
    }

    protected function columns(): array
    {
        return [
            TextColumn::make('driver')->label('Sopir')->sortable()->weight('bold'),
            TextColumn::make('trips')->label('Ritase')->alignEnd()->sortable(),
            TextColumn::make('tonnes')->label('Ton')->numeric(1)->alignEnd()->sortable(),
            TextColumn::make('tonnes_per_trip')->label('Ton/ritase')->numeric(2)->alignEnd()->sortable(),
            TextColumn::make('days')->label('Hari kerja')->alignEnd()->sortable()
                ->formatStateUsing(fn ($state, array $record) => $state.' · '.round($record['occupancy'] * 100).'%'),
            TextColumn::make('trucks')->label('Truk dipakai')->alignEnd(),
            TextColumn::make('wages')->label('Upah')->money('IDR', locale: 'id')->alignEnd()->sortable(),
            TextColumn::make('fuel_variance')->label('Solar vs standar')->alignEnd()->sortable()->badge()
                ->formatStateUsing(fn ($state, array $record) => $record['standard_liters'] ? sprintf('%+.0f%%', $state * 100) : '–')
                ->color(fn ($state) => $state > 0.1 ? 'danger' : 'success'),
        ];
    }

    protected function totals(Collection $rows): array
    {
        return [
            ['Sopir aktif', (string) $rows->count()],
            ['Ritase', number_format($rows->sum('trips'), 0, ',', '.')],
            ['Rata-rata ritase/sopir', $rows->count() ? number_format($rows->avg('trips'), 1, ',', '.') : '–'],
            ['Sopir solar > batas', (string) $rows->where('fuel_variance', '>', 0.1)->count(), 'danger'],
        ];
    }
}
