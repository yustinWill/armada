<?php

namespace App\Filament\App\Resources\Workshop\Mechanics;

use App\Filament\App\Resources\Workshop\Mechanics\Pages\ManageMechanics;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Workshop\WorkOrder;
use BackedEnum;
use Filament\Actions\EditAction;
use Filament\Facades\Filament;
use Filament\Forms\Components\TextInput;
use Filament\Resources\Resource;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/** Mechanics are contacts with is_mechanic; they never log in. The admin logs their work through work orders. */
class MechanicResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::WORKSHOP];

    protected static ?string $model = Contact::class;

    protected static bool $isScopedToTenant = false;

    protected static ?string $slug = 'mekanik';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedUserGroup;

    protected static ?string $modelLabel = 'mekanik';

    protected static ?string $pluralModelLabel = 'mekanik';

    protected static ?string $navigationLabel = 'Mekanik';

    protected static string|\UnitEnum|null $navigationGroup = 'Master';

    public static function getEloquentQuery(): Builder
    {
        return parent::getEloquentQuery()->role('mechanic');
    }

    /** Mechanic id => the vehicle they are on now (an open work order). */
    public static function busy(): array
    {
        return once(function () {
            $busy = [];
            foreach (WorkOrder::where('company_id', Filament::getTenant()->id)->open()->with('vehicle', 'mechanics')->get() as $wo) {
                foreach ($wo->mechanics as $m) {
                    $busy[$m->id] = $wo->vehicle->code;
                }
            }

            return $busy;
        });
    }

    public static function form(Schema $schema): Schema
    {
        return $schema->columns(3)->components([
            TextInput::make('code')->label('Kode')->required()->unique('contacts', 'code', ignoreRecord: true)->maxLength(20)
                ->default(fn () => sprintf('M-%02d', Contact::role('mechanic')->count() + 1)),
            TextInput::make('name')->label('Nama')->required(),
            TextInput::make('phone')->label('No. HP')->tel(),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->defaultSort('code')
            ->columns([
                TextColumn::make('code')->label('Kode')->searchable()->sortable(),
                TextColumn::make('name')->label('Nama')->searchable()->sortable(),
                TextColumn::make('phone')->label('No. HP')->placeholder('–'),
                TextColumn::make('now')->label('Sekarang')->badge()
                    ->state(fn (Contact $record) => isset(self::busy()[$record->id]) ? 'Sibuk · '.self::busy()[$record->id] : 'Idle')
                    ->color(fn ($state) => $state === 'Idle' ? 'gray' : 'info'),
            ])
            ->recordActions([EditAction::make()]);
    }

    public static function getPages(): array
    {
        return ['index' => ManageMechanics::route('/')];
    }
}
