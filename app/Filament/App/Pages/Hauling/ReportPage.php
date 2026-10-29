<?php

namespace App\Filament\App\Pages\Hauling;

use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Period;
use App\Services\Hauling\Periods;
use Filament\Actions\Action;
use Filament\Pages\Page;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Concerns\InteractsWithTable;
use Filament\Tables\Contracts\HasTable;
use Filament\Tables\Enums\FiltersLayout;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Support\Collection;

/**
 * A hauling report: rows(Period) computed by a service, shown in a sortable, searchable table with a period
 * filter, the period's totals above it and a CSV (Excel) download.
 */
abstract class ReportPage extends Page implements HasTable
{
    use ForCompanies;
    use InteractsWithTable;

    protected static array $companies = [Company::HAULING];

    protected static string|\UnitEnum|null $navigationGroup = 'Laporan';

    protected string $view = 'filament.hauling.report';

    /** @return Collection<int|string, array> */
    abstract protected function rows(Period $period): Collection;

    abstract protected function columns(): array;

    /** [label, value-html] pairs shown above the table */
    abstract protected function totals(Collection $rows): array;

    /** The key the search box matches. */
    protected string $searchKey = 'label';

    public function period(): ?Period
    {
        return Periods::find($this->getTableFilterState('period')['value'] ?? null);
    }

    public function summary(): array
    {
        return ($p = $this->period()) ? $this->totals($this->rows($p)) : [];
    }

    public function table(Table $table): Table
    {
        return $table
            ->records(fn (array $filters, ?string $sortColumn, ?string $sortDirection, ?string $search) => ($p = Periods::find($filters['period']['value'] ?? null))
                ? $this->rows($p)
                    ->when(filled($search), fn ($rows) => $rows->filter(fn ($r) => str_contains(mb_strtolower($r[$this->searchKey]), mb_strtolower($search))))
                    ->when($sortColumn, fn ($rows) => $rows->sortBy($sortColumn, SORT_REGULAR, $sortDirection === 'desc'))
                : collect())
            ->columns($this->columns())
            ->searchable()
            ->paginated(false)
            ->filters([SelectFilter::make('period')->label('Periode')->options(fn () => Periods::options())->default(fn () => Periods::current()?->id)->selectablePlaceholder(false)])
            ->filtersLayout(FiltersLayout::AboveContent)
            ->deferFilters(false)
            ->headerActions([
                Action::make('csv')->label('Excel (CSV)')->icon(Heroicon::ArrowDownTray)->color('gray')
                    ->action(fn () => $this->download()),
            ]);
    }

    /** CSV with the visible columns, opened by Excel; semicolons because Indonesian Excel uses a decimal comma. */
    public function download()
    {
        $p = $this->period();
        $cols = collect($this->columns())->mapWithKeys(fn ($c) => [$c->getName() => $c->getLabel()]);
        $rows = $p ? $this->rows($p) : collect();

        return response()->streamDownload(function () use ($cols, $rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, $cols->values()->all(), ';');
            foreach ($rows as $r) {
                fputcsv($out, $cols->keys()->map(fn ($k) => is_float($r[$k] ?? null) ? str_replace('.', ',', (string) round($r[$k], 2)) : ($r[$k] ?? ''))->all(), ';');
            }
            fclose($out);
        }, str(static::getNavigationLabel().' '.($p?->name ?? ''))->slug().'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
