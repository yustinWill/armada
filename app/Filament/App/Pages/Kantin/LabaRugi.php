<?php

namespace App\Filament\App\Pages\Kantin;

use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Period;
use App\Services\Kantin\Report;
use BackedEnum;
use Filament\Facades\Filament;
use Filament\Pages\Page;
use Filament\Support\Icons\Heroicon;
use Livewire\Attributes\Url;

/** Kantin laba kotor (sales − moving-average HPP) per day of a period, and per period. */
class LabaRugi extends Page
{
    use ForCompanies;

    protected static array $companies = [Company::KANTIN];

    protected static ?string $slug = 'laba-rugi';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedChartBar;

    protected static ?string $navigationLabel = 'Laba Rugi';

    protected static ?string $title = 'Laba Rugi Kantin';

    protected static string|\UnitEnum|null $navigationGroup = 'Uang';

    protected static ?int $navigationSort = -6;

    protected string $view = 'filament.kantin.laba-rugi';

    #[Url]
    public ?int $period = null;

    public function mount(): void
    {
        // The period of the last sale, so the Sep 2026 sample opens on its data.
        $company = Filament::getTenant();
        $this->period ??= ($company->periodOn(Report::lastDay($company)) ?? $company->periodOn()
            ?? $company->periods()->latest('starts_on')->first())?->id;
    }

    protected function getViewData(): array
    {
        $company = Filament::getTenant();
        $periods = Period::where('company_id', $company->id)->orderBy('starts_on')->get();
        $current = $periods->firstWhere('id', $this->period) ?? $periods->last();
        $days = $current ? Report::days($company, $current->starts_on, $current->ends_on) : collect();

        return [
            'periods' => $periods,
            'current' => $current,
            'days' => $days,
            'total' => Report::total($days),
            'byPeriod' => $periods->map(fn (Period $p) => ['period' => $p] + Report::total(Report::days($company, $p->starts_on, $p->ends_on))),
            'overpriced' => Report::overpriced($company),
        ];
    }
}
