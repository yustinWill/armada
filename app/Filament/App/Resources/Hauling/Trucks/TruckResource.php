<?php

namespace App\Filament\App\Resources\Hauling\Trucks;

use App\Filament\App\Resources\Hauling\Pick;
use App\Filament\App\Resources\Hauling\Trucks\Pages\ManageTrucks;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Hauling\Truck;
use BackedEnum;
use Carbon\CarbonInterface;
use Filament\Actions\EditAction;
use Filament\Facades\Filament;
use Filament\Forms\Components\DatePicker;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Toggle;
use Filament\Resources\Resource;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\TernaryFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/** Trucks, own or a partner's, with leasing and DP balances and lifetime totals since they entered service. */
class TruckResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::HAULING];

    protected static ?string $model = Truck::class;

    protected static ?string $slug = 'truk';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedTruck;

    protected static ?string $modelLabel = 'truk';

    protected static ?string $pluralModelLabel = 'truk';

    protected static ?string $navigationLabel = 'Truk';

    protected static string|\UnitEnum|null $navigationGroup = 'Master';

    protected static ?int $navigationSort = 10;

    public static function form(Schema $schema): Schema
    {
        $money = fn (string $n, string $l) => TextInput::make($n)->label($l)->numeric()->prefix('Rp')->default(0);

        return $schema->columns(4)->components([
            TextInput::make('code')->label('Kode lambung')->required()->maxLength(20)
                ->unique(ignoreRecord: true, modifyRuleUsing: fn ($rule) => $rule->where('company_id', Filament::getTenant()->id)),
            TextInput::make('plate')->label('No. polisi'),
            TextInput::make('model')->label('Tipe')->columnSpan(2),
            Pick::partner()->helperText('Kosongkan untuk truk milik sendiri.')->columnSpan(2),
            DatePicker::make('in_service_on')->label('Mulai beroperasi')->helperText('Awal hitungan umur dan laba seumur truk.'),
            Toggle::make('active')->label('Aktif')->default(true)->inline(false),
            Section::make('Leasing & DP')->compact()->columns(4)->columnSpanFull()->schema([
                $money('leasing_per_period', 'Leasing per periode'), $money('leasing_left', 'Sisa leasing'),
                $money('dp_per_period', 'Cicilan DP per periode'), $money('dp_left', 'Sisa DP'),
            ]),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query) => $query->with('partner')
                ->withCount(['trips' => fn ($q) => $q->where('status', 'done')])->withSum(['trips' => fn ($q) => $q->where('status', 'done')], 'income'))
            ->defaultSort('code')
            ->columns([
                TextColumn::make('code')->label('Truk')->searchable()->sortable()->weight('bold')->description(fn (Truck $record) => $record->plate),
                TextColumn::make('model')->label('Tipe')->toggleable(),
                TextColumn::make('owner')->label('Kepemilikan')->badge()
                    ->state(fn (Truck $record) => $record->isOwn() ? 'Milik sendiri' : $record->partner->name)
                    ->color(fn (Truck $record) => $record->isOwn() ? 'gray' : 'info'),
                TextColumn::make('in_service_on')->label('Beroperasi')->date('M Y')->toggleable()
                    ->description(fn (Truck $record) => $record->in_service_on ? $record->in_service_on->diffForHumans(syntax: CarbonInterface::DIFF_ABSOLUTE) : null),
                TextColumn::make('trips_count')->label('Ritase seumur')->numeric()->alignEnd()->sortable(),
                TextColumn::make('trips_sum_income')->label('Pendapatan seumur')->money('IDR', locale: 'id')->alignEnd()->sortable()->default(0),
                TextColumn::make('leasing_per_period')->label('Leasing/periode')->money('IDR', locale: 'id')->alignEnd()->toggleable(),
                TextColumn::make('leasing_left')->label('Sisa leasing')->money('IDR', locale: 'id')->alignEnd(),
                TextColumn::make('dp_left')->label('Sisa DP')->money('IDR', locale: 'id')->alignEnd()->toggleable(),
            ])
            ->filters([
                TernaryFilter::make('own')->label('Kepemilikan')->trueLabel('Milik sendiri')->falseLabel('Mitra')
                    ->queries(true: fn (Builder $query) => $query->whereNull('partner_id'), false: fn (Builder $query) => $query->whereNotNull('partner_id')),
                TernaryFilter::make('active')->label('Aktif')->default(true),
            ])
            ->recordActions([EditAction::make()->modalWidth('4xl')]);
    }

    public static function getPages(): array
    {
        return ['index' => ManageTrucks::route('/')];
    }
}
