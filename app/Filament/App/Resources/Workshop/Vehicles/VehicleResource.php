<?php

namespace App\Filament\App\Resources\Workshop\Vehicles;

use App\Filament\App\Resources\Workshop\Vehicles\Pages\ManageVehicles;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\WorkOrder;
use BackedEnum;
use Filament\Actions\EditAction;
use Filament\Facades\Filament;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Resources\Resource;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Schemas\Components\Utilities\Set;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\Summarizers\Sum;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/** Vehicles the workshop serves. Internal = Armada Hauling trucks (own, or a partner's with the partner as owner). */
class VehicleResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::WORKSHOP];

    protected static ?string $model = Vehicle::class;

    protected static ?string $slug = 'kendaraan';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedTruck;

    protected static ?string $modelLabel = 'kendaraan';

    protected static ?string $pluralModelLabel = 'kendaraan';

    protected static ?string $navigationLabel = 'Kendaraan';

    protected static string|\UnitEnum|null $navigationGroup = 'Master';

    protected static ?string $recordTitleAttribute = 'code';

    /** "kt1234xy" -> "KT 1234 XY", so one truck never gets two codes. */
    public static function plate(?string $code): string
    {
        return preg_replace(['/^([A-Z]+)\s*(\d)/', '/(\d)\s*([A-Z]+)$/'], '$1 $2', strtoupper(trim((string) $code)));
    }

    /** Also the quick-add form in the work order's vehicle picker. */
    public static function fields(): array
    {
        return [
            TextInput::make('code')->label('Kode / plat')->required()->maxLength(20)->placeholder('KT 1234 XY')
                ->helperText('Diseragamkan: hrn12 = HRN 12')->live(onBlur: true)
                ->afterStateUpdated(fn ($state, Set $set) => $set('code', self::plate($state)))
                ->unique('workshop_vehicles', 'code', ignoreRecord: true, modifyRuleUsing: fn ($rule) => $rule->where('company_id', Filament::getTenant()->id)),
            Select::make('type')->label('Jenis')->options(Vehicle::TYPES)->required()->default('external')->live(),
            Select::make('contact_id')->label('Pemilik')->searchable(['code', 'name'])->preload()
                ->options(fn (Get $get) => Contact::role($get('type') === 'internal' ? 'partner' : 'customer')->orderBy('code')->get()
                    ->mapWithKeys(fn (Contact $c) => [$c->id => $c->label]))
                ->placeholder(fn (Get $get) => $get('type') === 'internal' ? 'Armada Hauling (truk sendiri)' : 'Pilih pelanggan')
                ->required(fn (Get $get) => $get('type') !== 'internal')
                ->helperText(fn (Get $get) => $get('type') === 'internal' ? 'Isi hanya untuk truk mitra: WO-nya dibayar potong oleh mitra.' : null),
            TextInput::make('note')->label('Catatan'),
        ];
    }

    public static function form(Schema $schema): Schema
    {
        return $schema->columns(2)->components(self::fields());
    }

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query) => $query->with('owner')->withCount('workOrders')->withSum('workOrders as spend', 'total')
                ->withExists(['workOrders as in_workshop' => fn ($q) => $q->whereNull('out_at')]))
            ->defaultSort('code')
            ->columns([
                TextColumn::make('code')->label('Kendaraan')->searchable()->sortable()->weight('bold'),
                TextColumn::make('type')->label('Jenis')->badge()->formatStateUsing(fn ($state) => Vehicle::TYPES[$state])
                    ->color(fn ($state) => $state === 'internal' ? 'info' : 'gray'),
                TextColumn::make('owner.name')->label('Ditagih ke')->searchable()
                    ->state(fn (Vehicle $record) => $record->owner?->label ?? Vehicle::HAULING)
                    ->description(fn (Vehicle $record) => $record->type === 'internal'
                        ? WorkOrder::BILLINGS[$record->isPartnerTruck() ? 'partner' : 'hauling'] : null),
                TextColumn::make('now')->label('Sekarang')->badge()->color('warning')
                    ->state(fn (Vehicle $record) => $record->in_workshop ? 'Di bengkel' : null),
                TextColumn::make('work_orders_count')->label('WO')->numeric()->sortable()->alignEnd(),
                TextColumn::make('spend')->label('Total WO')->money('IDR', locale: 'id')->sortable()->alignEnd()
                    ->summarize(Sum::make()->money('IDR', locale: 'id')->label('')),
            ])
            ->filters([SelectFilter::make('type')->label('Jenis')->options(Vehicle::TYPES)])
            ->recordActions([EditAction::make()]);
    }

    public static function getPages(): array
    {
        return ['index' => ManageVehicles::route('/')];
    }
}
