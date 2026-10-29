<?php

namespace App\Filament\App\Resources\Hauling\Slips;

use App\Filament\App\Resources\Hauling\PeriodAction;
use App\Filament\App\Resources\Hauling\Slips\Pages\ListSlips;
use App\Filament\App\Resources\Hauling\Slips\Pages\ViewSlip;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Hauling\Slip;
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
use Filament\Tables\Columns\Summarizers\Sum;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/** Slip Sopir: wages of the period's trips − advances − open potong (canteen, workshop, fuel excess). */
class SlipResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::HAULING];

    protected static ?string $model = Slip::class;

    protected static ?string $slug = 'slip-sopir';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedBanknotes;

    protected static ?string $modelLabel = 'slip sopir';

    protected static ?string $pluralModelLabel = 'slip sopir';

    protected static ?string $navigationLabel = 'Slip Sopir';

    protected static string|\UnitEnum|null $navigationGroup = 'Periode';

    protected static ?int $navigationSort = 1;

    protected static ?string $recordTitleAttribute = 'number';

    public static function infolist(Schema $schema): Schema
    {
        $money = fn (TextEntry $e) => $e->money('IDR', locale: 'id');

        return $schema->columns(1)->components([
            Section::make()->columns(4)->schema([
                TextEntry::make('driver.label')->label('Sopir')->columnSpan(2),
                TextEntry::make('period.name')->label('Periode'),
                TextEntry::make('paid_at')->label('Dibayar')->dateTime('j M Y')->placeholder('Belum dibayar'),
                $money(TextEntry::make('wages')->label('Upah')->helperText(fn (Slip $record) => "{$record->trip_count} ritase")),
                $money(TextEntry::make('advances')->label('− Uang jalan')),
                $money(TextEntry::make('deductions')->label('− Potongan')),
                $money(TextEntry::make('net')->label('Dibayar ke sopir')->weight('bold')->size('lg')
                    ->color(fn (Slip $record) => $record->net < 0 ? 'danger' : 'success')
                    ->helperText(fn (Slip $record) => $record->net < 0 ? 'Minus: sisa potongan jadi utang sopir.' : null)),
            ]),
            Section::make('Ritase')->collapsible()->schema([
                RepeatableEntry::make('trips')->hiddenLabel()->table([
                    RepeatableEntry\TableColumn::make('No.'), RepeatableEntry\TableColumn::make('Tanggal'),
                    RepeatableEntry\TableColumn::make('Truk'), RepeatableEntry\TableColumn::make('Rute'),
                    RepeatableEntry\TableColumn::make('Upah'), RepeatableEntry\TableColumn::make('Uang jalan'),
                ])->schema([
                    TextEntry::make('number'), TextEntry::make('date')->date('j M'), TextEntry::make('truck.code'),
                    TextEntry::make('route.code'), $money(TextEntry::make('wage')), $money(TextEntry::make('advance')),
                ]),
            ]),
            Section::make('Potongan')->collapsible()->schema([
                RepeatableEntry::make('settledDeductions')->hiddenLabel()->placeholder('Tidak ada potongan.')->table([
                    RepeatableEntry\TableColumn::make('Tanggal'), RepeatableEntry\TableColumn::make('Dari'),
                    RepeatableEntry\TableColumn::make('Keterangan'), RepeatableEntry\TableColumn::make('Jumlah'),
                ])->schema([
                    TextEntry::make('date')->date('j M'), TextEntry::make('company.short'), TextEntry::make('note'), $money(TextEntry::make('amount')),
                ]),
            ]),
        ]);
    }

    public static function table(Table $table): Table
    {
        $money = fn (TextColumn $c) => $c->money('IDR', locale: 'id')->alignEnd()->summarize(Sum::make()->money('IDR', locale: 'id')->label(''));

        return $table
            ->modifyQueryUsing(fn (Builder $query) => $query->with('driver', 'period'))
            ->defaultSort('net', 'desc')
            ->columns([
                TextColumn::make('number')->label('No.')->searchable()->toggleable(isToggledHiddenByDefault: true),
                TextColumn::make('period.name')->label('Periode'),
                TextColumn::make('driver.name')->label('Sopir')->searchable(),
                TextColumn::make('trip_count')->label('Ritase')->alignEnd()->sortable(),
                $money(TextColumn::make('wages')->label('Upah')),
                $money(TextColumn::make('advances')->label('Uang jalan')),
                $money(TextColumn::make('deductions')->label('Potongan')),
                $money(TextColumn::make('net')->label('Dibayar')->weight('bold')->sortable()->color(fn ($state) => $state < 0 ? 'danger' : null)),
                TextColumn::make('paid_at')->label('Status')->badge()
                    ->state(fn (Slip $record) => $record->paid_at ? 'Dibayar' : 'Belum dibayar')
                    ->color(fn (string $state) => $state === 'Dibayar' ? 'success' : 'warning'),
            ])
            ->filters([
                SelectFilter::make('period_id')->label('Periode')->options(fn () => Periods::options())->default(fn () => Periods::current()?->id),
            ])
            ->headerActions([PeriodAction::make('Buat slip periode', 'slip', fn ($period) => Slip::generate($period))])
            ->recordActions([
                ViewAction::make(),
                Action::make('pay')->label('Tandai dibayar')->icon(Heroicon::Check)->color('success')
                    ->visible(fn (Slip $record) => ! $record->paid_at && $record->net > 0)->requiresConfirmation()
                    ->action(fn (Slip $record) => $record->update(['paid_at' => now()])),
            ]);
    }

    public static function getPages(): array
    {
        return ['index' => ListSlips::route('/'), 'view' => ViewSlip::route('/{record}')];
    }
}
