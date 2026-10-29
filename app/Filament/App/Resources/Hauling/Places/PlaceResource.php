<?php

namespace App\Filament\App\Resources\Hauling\Places;

use App\Filament\App\Resources\Hauling\Places\Pages\ManagePlaces;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Hauling\Place;
use BackedEnum;
use Filament\Actions\EditAction;
use Filament\Facades\Filament;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Resources\Resource;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;

class PlaceResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::HAULING];

    protected static ?string $model = Place::class;

    protected static ?string $slug = 'pit-pelabuhan';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedMapPin;

    protected static ?string $modelLabel = 'lokasi';

    protected static ?string $navigationLabel = 'Pit & Pelabuhan';

    protected static string|\UnitEnum|null $navigationGroup = 'Master';

    protected static ?int $navigationSort = 12;

    public static function form(Schema $schema): Schema
    {
        return $schema->columns(3)->components([
            TextInput::make('code')->label('Kode')->required()
                ->unique(ignoreRecord: true, modifyRuleUsing: fn ($rule) => $rule->where('company_id', Filament::getTenant()->id)),
            TextInput::make('name')->label('Nama')->required(),
            Select::make('kind')->label('Jenis')->options(Place::KINDS)->required(),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table->defaultSort('code')->columns([
            TextColumn::make('code')->label('Kode')->searchable(),
            TextColumn::make('name')->label('Nama')->searchable(),
            TextColumn::make('kind')->label('Jenis')->badge()->formatStateUsing(fn ($state) => Place::KINDS[$state]),
        ])->recordActions([EditAction::make()]);
    }

    public static function getPages(): array
    {
        return ['index' => ManagePlaces::route('/')];
    }
}
