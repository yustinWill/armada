<?php

namespace App\Filament\App\Pages\Hauling;

use App\Models\Period;
use App\Services\Hauling\Productivity;
use BackedEnum;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Illuminate\Support\Collection;

/** Produktivitas rute: trips, tonnes and income per route, and fuel against the route's standard. */
class RouteReport extends ReportPage
{
    protected static ?string $slug = 'laporan-rute';

    protected static ?string $navigationLabel = 'Rute';

    protected static ?string $title = 'Produktivitas Rute';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedMap;

    protected static ?int $navigationSort = 3;

    protected string $searchKey = 'route';

    protected function rows(Period $period): Collection
    {
        return Productivity::byRoute($period);
    }

    protected function columns(): array
    {
        return [
            TextColumn::make('route')->label('Rute')->sortable()->weight('bold'),
            TextColumn::make('trips')->label('Ritase')->alignEnd()->sortable(),
            TextColumn::make('tonnes')->label('Ton')->numeric(1)->alignEnd()->sortable(),
            TextColumn::make('tonnes_per_trip')->label('Ton/ritase')->numeric(2)->alignEnd(),
            TextColumn::make('trucks')->label('Truk')->alignEnd(),
            TextColumn::make('income')->label('Pendapatan')->money('IDR', locale: 'id')->alignEnd()->sortable(),
            TextColumn::make('wages')->label('Upah sopir')->money('IDR', locale: 'id')->alignEnd(),
            TextColumn::make('fuel_variance')->label('Solar vs standar')->alignEnd()->sortable()->badge()
                ->formatStateUsing(fn ($state, array $record) => $record['standard_liters'] ? sprintf('%+.0f%%', $state * 100) : '–')
                ->color(fn ($state) => $state > 0.1 ? 'danger' : 'success'),
        ];
    }

    protected function totals(Collection $rows): array
    {
        $top = $rows->sortByDesc('income')->first();

        return [
            ['Rute aktif', (string) $rows->count()],
            ['Pendapatan', 'Rp '.number_format($rows->sum('income'), 0, ',', '.')],
            ['Rute terbesar', $top ? str($top['route'])->before(' ').' · '.round($top['income'] / max(1, $rows->sum('income')) * 100).'%' : '–'],
        ];
    }
}
