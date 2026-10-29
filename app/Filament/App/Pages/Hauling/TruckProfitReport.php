<?php

namespace App\Filament\App\Pages\Hauling;

use App\Models\Period;
use App\Services\Hauling\TruckProfit;
use BackedEnum;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Illuminate\Support\Collection;

/** Laba per Truk: income − driver − fuel − workshop − other − leasing, with occupancy and fuel against standard. */
class TruckProfitReport extends ReportPage
{
    protected static ?string $slug = 'laba-truk';

    protected static ?string $navigationLabel = 'Laba per Truk';

    protected static ?string $title = 'Laba per Truk';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedPresentationChartLine;

    protected static ?int $navigationSort = 1;

    protected function rows(Period $period): Collection
    {
        return TruckProfit::forPeriod($period);
    }

    protected function columns(): array
    {
        $money = fn (string $k, string $l) => TextColumn::make($k)->label($l)->money('IDR', locale: 'id')->alignEnd()->sortable();

        return [
            TextColumn::make('truck')->label('Truk')->sortable()->weight('bold')
                ->description(fn (array $record) => $record['own'] ? 'Milik sendiri' : 'Mitra · '.$record['partner']),
            TextColumn::make('trips')->label('Ritase')->alignEnd()->sortable(),
            TextColumn::make('tonnes')->label('Ton')->numeric(1)->alignEnd()->sortable(),
            TextColumn::make('occupancy')->label('Okupansi')->alignEnd()->sortable()
                ->formatStateUsing(fn ($state, array $record) => round($state * 100).'% · '.$record['active_days'].' hr'),
            $money('income', 'Pendapatan'),
            $money('wages', 'Upah sopir'),
            $money('fuel', 'Solar')->description(fn (array $record) => $record['standard_liters'] ? sprintf('%+.0f%% vs standar', $record['fuel_variance'] * 100) : null),
            $money('workshop', 'Bengkel'),
            $money('other', 'Biaya lain')->toggleable(),
            $money('leasing', 'Leasing'),
            $money('profit', 'Laba')->weight('bold')->color(fn ($state) => $state < 0 ? 'danger' : 'success'),
            $money('carried', 'Rugi lalu')->toggleable()->color('danger')->placeholder('–')
                ->formatStateUsing(fn ($state) => $state ? 'Rp '.number_format($state, 0, ',', '.') : null),
        ];
    }

    protected function totals(Collection $rows): array
    {
        $rp = fn ($v) => 'Rp '.number_format($v, 0, ',', '.');
        $liters = $rows->sum('fuel_liters');
        $standard = $rows->sum('standard_liters');

        return [
            ['Ritase', number_format($rows->sum('trips'), 0, ',', '.').' · '.number_format($rows->sum('tonnes'), 0, ',', '.').' ton'],
            ['Pendapatan', $rp($rows->sum('income'))],
            ['Laba', $rp($rows->sum('profit')), $rows->sum('profit') < 0 ? 'danger' : 'success'],
            ['Truk rugi', $rows->where('profit', '<', 0)->count().' dari '.$rows->count()],
            ['Solar vs standar', $standard ? sprintf('%+.0f%%', ($liters - $standard) / $standard * 100) : '–', $standard && $liters > $standard * 1.1 ? 'danger' : null],
        ];
    }

    protected string $searchKey = 'truck';
}
