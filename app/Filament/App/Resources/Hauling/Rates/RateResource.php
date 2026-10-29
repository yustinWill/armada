<?php

namespace App\Filament\App\Resources\Hauling\Rates;

use App\Filament\App\Resources\Hauling\Percent;
use App\Filament\App\Resources\Hauling\Pick;
use App\Filament\App\Resources\Hauling\Rates\Pages\ManageRates;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Hauling\Rate;
use BackedEnum;
use Filament\Actions\EditAction;
use Filament\Forms\Components\DatePicker;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Resources\Resource;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/** Tarif Pelanggan: Rp per ton-km from a date, which weighbridge is billed, and the shrinkage tolerance. */
class RateResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::HAULING];

    protected static ?string $model = Rate::class;

    protected static ?string $slug = 'tarif';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedCurrencyDollar;

    protected static ?string $modelLabel = 'tarif';

    protected static ?string $pluralModelLabel = 'tarif pelanggan';

    protected static ?string $navigationLabel = 'Tarif Pelanggan';

    protected static string|\UnitEnum|null $navigationGroup = 'Master';

    protected static ?int $navigationSort = 13;

    public static function form(Schema $schema): Schema
    {
        return $schema->columns(2)->components([
            Pick::customer()->required(),
            DatePicker::make('valid_from')->label('Berlaku mulai')->required()->default(now()),
            TextInput::make('rate_ton_km')->label('Tarif')->numeric()->prefix('Rp')->suffix('/ton-km')->required(),
            Select::make('weight_basis')->label('Berat yang ditagih')->options(Rate::BASES)->required()->default('destination'),
            Percent::make('shrink_tolerance_pct', 'Toleransi susut')->default(0.005),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query) => $query->with('customer'))
            ->defaultSort('valid_from', 'desc')
            ->columns([
                TextColumn::make('customer.label')->label('Pelanggan')->searchable(['name', 'code']),
                TextColumn::make('valid_from')->label('Berlaku mulai')->date('j M Y')->sortable(),
                TextColumn::make('rate_ton_km')->label('Rp/ton-km')->money('IDR', locale: 'id')->alignEnd(),
                TextColumn::make('weight_basis')->label('Berat ditagih')->formatStateUsing(fn ($state) => Rate::BASES[$state]),
                TextColumn::make('shrink_tolerance_pct')->label('Toleransi susut')->alignEnd()
                    ->formatStateUsing(fn ($state) => number_format($state * 100, 1, ',', '.').'%'),
            ])
            ->recordActions([EditAction::make()]);
    }

    public static function getPages(): array
    {
        return ['index' => ManageRates::route('/')];
    }
}
