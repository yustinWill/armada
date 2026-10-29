<?php

namespace App\Filament\App\Widgets\Kantin;

use App\Services\Kantin\Report;
use Filament\Facades\Filament;
use Filament\Widgets\ChartWidget;
use Illuminate\Support\Carbon;

/** Sales and laba kotor per day of the period of the last sale. */
class DailySales extends ChartWidget
{
    use KantinOnly;

    protected static ?int $sort = 0;

    protected ?string $heading = 'Penjualan per hari';

    protected ?string $maxHeight = '260px';

    protected function getData(): array
    {
        $company = Filament::getTenant();
        $period = $company->periodOn(Report::lastDay($company));
        $days = $period ? Report::days($company, $period->starts_on, $period->ends_on) : collect();

        return [
            'datasets' => [
                ['label' => 'Penjualan', 'data' => $days->pluck('amount')->values(), 'backgroundColor' => '#38bdf8', 'borderColor' => '#38bdf8'],
                ['label' => 'Laba kotor', 'data' => $days->pluck('margin')->values(), 'backgroundColor' => '#34d399', 'borderColor' => '#34d399'],
            ],
            'labels' => $days->keys()->map(fn ($d) => Carbon::parse($d)->format('j/n'))->values(),
        ];
    }

    protected function getType(): string
    {
        return 'bar';
    }
}
