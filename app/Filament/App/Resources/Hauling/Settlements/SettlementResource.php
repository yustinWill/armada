<?php

namespace App\Filament\App\Resources\Hauling\Settlements;

use App\Filament\App\Resources\Hauling\PeriodAction;
use App\Filament\App\Resources\Hauling\Settlements\Pages\ListSettlements;
use App\Filament\App\Resources\Hauling\Settlements\Pages\ViewSettlement;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Hauling\Settlement;
use App\Services\Hauling\Periods;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Actions\ViewAction;
use Filament\Infolists\Components\RepeatableEntry;
use Filament\Infolists\Components\TextEntry;
use Filament\Resources\Resource;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/** Settlement Mitra: a partner's trucks' period profit, the carried loss, the DP instalment and their potong. */
class SettlementResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::HAULING];

    protected static ?string $model = Settlement::class;

    protected static ?string $slug = 'settlement-mitra';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedScale;

    protected static ?string $modelLabel = 'settlement mitra';

    protected static ?string $pluralModelLabel = 'settlement mitra';

    protected static ?string $navigationLabel = 'Settlement Mitra';

    protected static string|\UnitEnum|null $navigationGroup = 'Periode';

    protected static ?int $navigationSort = 2;

    protected static ?string $recordTitleAttribute = 'number';

    public static function infolist(Schema $schema): Schema
    {
        $money = fn (TextEntry $e) => $e->money('IDR', locale: 'id');

        return $schema->columns(1)->components([
            Section::make()->columns(4)->schema([
                TextEntry::make('partner.label')->label('Mitra')->columnSpan(2),
                TextEntry::make('period.name')->label('Periode'),
                $money(TextEntry::make('profit')->label('Laba truk')),
                $money(TextEntry::make('carried_loss')->label('Rugi periode lalu')),
                $money(TextEntry::make('dp')->label('− Cicilan DP')),
                $money(TextEntry::make('deductions')->label('− Potongan')),
                $money(TextEntry::make('net')->label('Hasil')->weight('bold')->size('lg')
                    ->color(fn (Settlement $record) => $record->net < 0 ? 'danger' : 'success')
                    ->helperText(fn (Settlement $record) => $record->net < 0 ? 'Tidak dibayar; dibawa ke settlement berikutnya.' : null)),
                TextEntry::make('paid_at')->label('Dibayar')->dateTime('j M Y')->placeholder('–'),
            ]),
            Section::make('Per truk')->schema([
                RepeatableEntry::make('lines')->hiddenLabel()->table(collect(['Truk', 'Ritase', 'Ton', 'Pendapatan', 'Upah sopir', 'Solar', 'Bengkel', 'Biaya lain', 'Leasing', 'Laba'])
                    ->map(fn ($l) => RepeatableEntry\TableColumn::make($l))->all())
                    ->schema([
                        TextEntry::make('truck'), TextEntry::make('trips'), TextEntry::make('tonnes')->numeric(1),
                        ...collect(['income', 'wages', 'fuel', 'workshop', 'other', 'leasing'])->map(fn ($k) => $money(TextEntry::make($k)))->all(),
                        $money(TextEntry::make('profit'))->weight('bold')->color(fn ($state) => $state < 0 ? 'danger' : null),
                    ]),
            ]),
        ]);
    }

    public static function table(Table $table): Table
    {
        $money = fn (TextColumn $c) => $c->money('IDR', locale: 'id')->alignEnd();

        return $table
            ->modifyQueryUsing(fn (Builder $query) => $query->with('partner', 'period'))
            ->defaultSort('id', 'desc')
            ->columns([
                TextColumn::make('number')->label('No.')->toggleable(isToggledHiddenByDefault: true),
                TextColumn::make('period.name')->label('Periode'),
                TextColumn::make('partner.name')->label('Mitra')->searchable(),
                TextColumn::make('trucks')->label('Truk')->state(fn (Settlement $record) => collect($record->lines)->pluck('truck')->implode(', ')),
                $money(TextColumn::make('profit')->label('Laba truk')),
                $money(TextColumn::make('carried_loss')->label('Rugi lalu')),
                $money(TextColumn::make('dp')->label('Cicilan DP')),
                $money(TextColumn::make('deductions')->label('Potongan')),
                $money(TextColumn::make('net')->label('Hasil')->weight('bold')->color(fn ($state) => $state < 0 ? 'danger' : 'success')),
                TextColumn::make('status')->label('Status')->badge()
                    ->state(fn (Settlement $record) => $record->paid_at ? 'Dibayar' : ($record->net < 0 ? 'Dibawa' : 'Belum dibayar'))
                    ->color(fn (string $state) => ['Dibayar' => 'success', 'Dibawa' => 'danger', 'Belum dibayar' => 'warning'][$state]),
            ])
            ->filters([SelectFilter::make('period_id')->label('Periode')->options(fn () => Periods::options())])
            ->headerActions([PeriodAction::make('Buat settlement periode', 'settlement', fn ($period) => Settlement::generate($period))])
            ->recordActions([
                ViewAction::make(),
                Action::make('pay')->label('Tandai dibayar')->icon(Heroicon::Check)->color('success')
                    ->visible(fn (Settlement $record) => ! $record->paid_at && $record->net > 0)->requiresConfirmation()
                    ->action(fn (Settlement $record) => $record->update(['paid_at' => now()])),
            ]);
    }

    public static function getPages(): array
    {
        return ['index' => ListSettlements::route('/'), 'view' => ViewSettlement::route('/{record}')];
    }
}
