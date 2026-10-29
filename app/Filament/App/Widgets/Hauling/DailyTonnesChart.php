<?php

namespace App\Filament\App\Widgets\Hauling;

use App\Models\Company;
use App\Models\Hauling\Trip;
use App\Services\Hauling\Periods;
use Carbon\CarbonPeriod;
use Filament\Facades\Filament;
use Filament\Widgets\ChartWidget;

class DailyTonnesChart extends ChartWidget
{
    protected static ?int $sort = 2;

    protected ?string $heading = 'Tonase per hari';

    protected int|string|array $columnSpan = 'full';

    protected ?string $maxHeight = '260px';

    public static function canView(): bool
    {
        return Filament::getTenant()?->code === Company::HAULING;
    }

    protected function getType(): string
    {
        return 'bar';
    }

    protected function getData(): array
    {
        $period = Periods::current();
        if (! $period) {
            return [];
        }
        $byDay = Trip::where('status', 'done')->whereBetween('date', [$period->starts_on->toDateString(), $period->ends_on->toDateString()])
            ->groupBy('date')->selectRaw('date, SUM(billed_kg) / 1000 t, COUNT(*) n')->get()->keyBy(fn ($r) => $r->date->toDateString());
        $days = collect(CarbonPeriod::create($period->starts_on, $period->ends_on))->map->toDateString();

        return [
            'datasets' => [['label' => 'Ton', 'data' => $days->map(fn ($d) => round($byDay[$d]->t ?? 0, 1))->all()]],
            'labels' => $days->map(fn ($d) => (int) substr($d, 8))->all(),
        ];
    }
}
