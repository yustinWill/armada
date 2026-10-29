<?php

namespace App\Filament\App\Resources\Hauling\Routes;

use App\Filament\App\Resources\Hauling\Pick;
use App\Filament\App\Resources\Hauling\Routes\Pages\ManageRoutes;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Hauling\Place;
use App\Models\Hauling\Route;
use BackedEnum;
use Filament\Actions\EditAction;
use Filament\Facades\Filament;
use Filament\Forms\Components\Repeater;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Resources\Resource;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/** Rute & Upah: pit → port, km, the standard liters per trip, and the driver's wage per truck on the route. */
class RouteResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::HAULING];

    protected static ?string $model = Route::class;

    protected static ?string $slug = 'rute';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedMap;

    protected static ?string $modelLabel = 'rute';

    protected static ?string $pluralModelLabel = 'rute';

    protected static ?string $navigationLabel = 'Rute & Upah';

    protected static string|\UnitEnum|null $navigationGroup = 'Master';

    protected static ?int $navigationSort = 11;

    public static function form(Schema $schema): Schema
    {
        $place = fn (string $name, string $label, string $kind) => Select::make($name)->label($label)->required()
            ->options(fn () => Place::where('company_id', Filament::getTenant()->id)->where('kind', $kind)->get()->pluck('label', 'id'));

        return $schema->columns(4)->components([
            TextInput::make('code')->label('Kode')->required()
                ->unique(ignoreRecord: true, modifyRuleUsing: fn ($rule) => $rule->where('company_id', Filament::getTenant()->id)),
            $place('origin_id', 'Dari (pit)', 'pit'),
            $place('destination_id', 'Ke (pelabuhan)', 'port'),
            TextInput::make('km')->label('Jarak')->numeric()->suffix('km')->required()->minValue(1),
            TextInput::make('standard_liters')->label('Standar solar per ritase')->numeric()->suffix('L')->required()->minValue(1),
            TextInput::make('default_wage')->label('Upah standar')->numeric()->prefix('Rp')->required()->helperText('Dipakai bila truk tidak punya upah sendiri.'),
            Section::make('Upah per truk')->compact()->columnSpanFull()->schema([
                Repeater::make('wages')->hiddenLabel()->relationship()->table([
                    Repeater\TableColumn::make('Truk')->width('60%'), Repeater\TableColumn::make('Upah per ritase'),
                ])->schema([
                    Pick::truck()->hiddenLabel()->required()->distinct(),
                    TextInput::make('amount')->hiddenLabel()->numeric()->prefix('Rp')->required(),
                ])->addActionLabel('Tambah truk')->defaultItems(0),
            ]),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query) => $query->with('origin', 'destination')->withCount('wages')->withAvg('wages', 'amount'))
            ->defaultSort('code')
            ->columns([
                TextColumn::make('code')->label('Kode')->searchable()->weight('bold'),
                TextColumn::make('way')->label('Rute')->state(fn (Route $record) => "{$record->origin->name} → {$record->destination->name}"),
                TextColumn::make('km')->label('Jarak')->numeric()->suffix(' km')->alignEnd()->sortable(),
                TextColumn::make('standard_liters')->label('Standar solar')->numeric()->suffix(' L')->alignEnd(),
                TextColumn::make('liters_per_km')->label('L/km')->alignEnd()->state(fn (Route $record) => number_format($record->standard_liters / $record->km, 2, ',', '.')),
                TextColumn::make('default_wage')->label('Upah standar')->money('IDR', locale: 'id')->alignEnd(),
                TextColumn::make('wages_count')->label('Upah khusus')->alignEnd()
                    ->formatStateUsing(fn ($state, Route $record) => $state ? "{$state} truk · rata-rata Rp ".number_format($record->wages_avg_amount, 0, ',', '.') : '–'),
            ])
            ->recordActions([EditAction::make()->modalWidth('4xl')]);
    }

    public static function getPages(): array
    {
        return ['index' => ManageRoutes::route('/')];
    }
}
