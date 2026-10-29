<?php

namespace App\Filament\App\Pages\Workshop;

use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Period;
use App\Models\Workshop\Commission;
use App\Models\Workshop\WorkOrder;
use App\Services\Workshop\Commissions;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Facades\Filament;
use Filament\Notifications\Notification;
use Filament\Pages\Page;
use Filament\Schemas\Components\EmbeddedTable;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Concerns\InteractsWithTable;
use Filament\Tables\Contracts\HasTable;
use Filament\Tables\Enums\FiltersLayout;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;

/**
 * Commission per period: the mechanic share of the service fees each mechanic worked on (split between the mechanics
 * of a line), minus their open potong rows. Posting freezes it as payable to the mechanic until marked paid.
 */
class MechanicCommission extends Page implements HasTable
{
    use ForCompanies;
    use InteractsWithTable;

    protected static array $companies = [Company::WORKSHOP];

    protected static ?string $slug = 'komisi';

    protected static ?string $title = 'Komisi Mekanik';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedBanknotes;

    protected static string|\UnitEnum|null $navigationGroup = 'Bengkel';

    protected static ?int $navigationSort = 3;

    private function period(): ?Period
    {
        $id = $this->tableFilters['period']['value'] ?? null;

        return Period::where('company_id', Filament::getTenant()->id)->find($id) ?? Commissions::defaultPeriod(Filament::getTenant()->id);
    }

    public function content(Schema $schema): Schema
    {
        return $schema->components([
            Section::make()->compact()->description('Komisi = '.(WorkOrder::MECHANIC_SHARE * 100).'% × fee jasa yang dikerjakan, dibagi rata '
                .'antar mekanik satu jasa, ditambah rekap sheet sebelum sistem. Bersih = komisi − potongan terbuka (kantin, bengkel, dll.). '
                .'Posting menjadikannya hutang ke mekanik dan menutup potongannya.'),
            EmbeddedTable::make(),
        ]);
    }

    protected function getHeaderActions(): array
    {
        return [
            Action::make('post')->label('Posting komisi periode')->icon(Heroicon::OutlinedCheckBadge)
                ->requiresConfirmation()
                ->modalDescription(fn () => 'Komisi '.$this->period()?->name.' dibekukan sebagai hutang ke mekanik, dan potongan terbuka mereka ditutup.')
                ->action(function () {
                    $n = Commissions::post($this->period());
                    Notification::make()->success()->title($n ? "{$n} slip komisi diposting." : 'Tidak ada komisi baru untuk diposting.')->send();
                }),
        ];
    }

    public function table(Table $table): Table
    {
        $rp = fn ($state) => 'Rp '.number_format($state, 0, ',', '.');

        return $table
            ->records(fn () => ($p = $this->period()) ? Commissions::forPeriod($p)->all() : [])
            ->paginated(false)
            ->columns([
                TextColumn::make('mechanic')->label('Mekanik'),
                TextColumn::make('service_lines')->label('Jasa')->numeric()->alignEnd(),
                TextColumn::make('days')->label('Hari kerja')->numeric()->alignEnd(),
                TextColumn::make('occupancy')->label('Okupansi')->alignEnd()->formatStateUsing(fn ($state) => number_format($state * 100, 0).'%'),
                TextColumn::make('share')->label('Komisi '.(WorkOrder::MECHANIC_SHARE * 100).'%')->alignEnd()->formatStateUsing($rp)
                    ->description(fn (array $record) => $record['recap'] && ! $record['posted'] ? 'rekap sheet '.$rp($record['recap']) : null),
                TextColumn::make('deductions')->label('Potongan')->alignEnd()->formatStateUsing(fn ($state) => $state ? '−'.$rp($state) : '–'),
                TextColumn::make('net')->label('Bersih')->alignEnd()->weight('bold')->formatStateUsing($rp),
                TextColumn::make('status')->label('Status')->badge()
                    ->state(fn (array $record) => $record['paid'] ? 'Dibayar' : ($record['posted'] ? 'Hutang' : 'Belum diposting'))
                    ->color(fn ($state) => ['Dibayar' => 'success', 'Hutang' => 'warning'][$state] ?? 'gray'),
            ])
            ->filters([
                SelectFilter::make('period')->label('Periode')
                    ->options(fn () => Period::where('company_id', Filament::getTenant()->id)->orderByDesc('starts_on')->pluck('name', 'id'))
                    ->default(Commissions::defaultPeriod(Filament::getTenant()->id)?->id)->selectablePlaceholder(false),
            ], layout: FiltersLayout::AboveContent)
            ->deferFilters(false)
            ->recordActions([
                Action::make('pay')->label('Tandai dibayar')->icon(Heroicon::OutlinedCheck)->color('success')
                    ->visible(fn (array $record) => $record['posted'] && ! $record['paid'])
                    ->requiresConfirmation()
                    ->action(function (array $record) {
                        Commission::where('company_id', Filament::getTenant()->id)->whereKey($record['commission_id'])->update(['paid_at' => now()]);
                        $this->flushCachedTableRecords(); // custom-data records are cached for the request
                    }),
            ]);
    }
}
