<?php

namespace App\Filament\App\Resources\Hauling\Trips;

use App\Filament\App\Resources\Hauling\Pick;
use App\Filament\App\Resources\Hauling\Trips\Pages\ManageTrips;
use App\Filament\App\Resources\Hauling\Trips\Pages\PrintTrip;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Hauling\Rate;
use App\Models\Hauling\Route;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Services\Hauling\Periods;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Actions\EditAction;
use Filament\Actions\ViewAction;
use Filament\Forms\Components\DatePicker;
use Filament\Forms\Components\TextInput;
use Filament\Infolists\Components\TextEntry;
use Filament\Resources\Resource;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\Filter;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/**
 * Surat Tugas & Ritase: issue a Surat Tugas (the driver gets the advance), print it, then enter the
 * weighbridge results when the truck is back; the trip then earns its income.
 */
class TripResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::HAULING];

    protected static ?string $model = Trip::class;

    protected static ?string $slug = 'surat-tugas';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedTruck;

    protected static ?string $modelLabel = 'surat tugas';

    protected static ?string $pluralModelLabel = 'surat tugas';

    protected static ?string $navigationLabel = 'Surat Tugas & Ritase';

    protected static string|\UnitEnum|null $navigationGroup = 'Harian';

    protected static ?int $navigationSort = 1;

    protected static ?string $recordTitleAttribute = 'number';

    public static function form(Schema $schema): Schema
    {
        return $schema->columns(3)->components([
            DatePicker::make('date')->label('Tanggal')->required()->default(now()),
            Pick::truck()->required()->live(),
            Pick::driver()->required(),
            Pick::route()->required()->live(),
            Pick::customer()->required()->live(),
            TextInput::make('do_number')->label('No. DO'),
            Section::make('Dihitung dari master')->compact()->columns(4)->columnSpanFull()->schema([
                TextEntry::make('p_wage')->label('Upah sopir')->state(fn (Get $get) => self::preview($get)['wage'] ?? '–'),
                TextEntry::make('p_advance')->label('Uang jalan (dibayar sekarang)')->state(fn (Get $get) => self::preview($get)['advance'] ?? '–')->weight('bold'),
                TextEntry::make('p_rate')->label('Tarif pelanggan')->state(fn (Get $get) => self::preview($get)['rate'] ?? '–'),
                TextEntry::make('p_fuel')->label('Standar solar')->state(fn (Get $get) => self::preview($get)['fuel'] ?? '–'),
            ]),
        ]);
    }

    /** The values the Surat Tugas will copy, for the form preview. */
    private static function preview(Get $get): array
    {
        $route = $get('route_id') ? Route::find($get('route_id')) : null;
        $truck = $get('truck_id') ? Truck::find($get('truck_id')) : null;
        $rate = $get('customer_id') && $get('date') ? Rate::for($get('customer_id'), $get('date')) : null;
        $rp = fn ($n) => 'Rp '.number_format($n, 0, ',', '.');
        $out = [];
        if ($route && $truck) {
            $wage = $route->wageFor($truck);
            $out['wage'] = $rp($wage);
            $out['advance'] = $rp($wage * Setting::for($truck->company_id)->advance_pct);
        }
        if ($route) {
            $out['fuel'] = number_format($route->standard_liters, 0, ',', '.').' L · '.(float) $route->km.' km';
        }
        if ($get('customer_id')) {
            $out['rate'] = $rate ? $rp($rate->rate_ton_km).'/ton-km · '.Rate::BASES[$rate->weight_basis] : 'Belum ada tarif!';
        }

        return $out;
    }

    public static function infolist(Schema $schema): Schema
    {
        return $schema->columns(4)->components([
            TextEntry::make('number')->label('No. surat tugas'),
            TextEntry::make('date')->label('Tanggal')->date('j M Y'),
            TextEntry::make('truck.code')->label('Truk'),
            TextEntry::make('driver.label')->label('Sopir'),
            TextEntry::make('route.code')->label('Rute'),
            TextEntry::make('customer.name')->label('Pelanggan'),
            TextEntry::make('do_number')->label('No. DO')->placeholder('–'),
            TextEntry::make('status')->label('Status')->badge()->formatStateUsing(fn ($state) => Trip::STATUSES[$state]),
            TextEntry::make('pit_kg')->label('Netto tambang')->numeric()->suffix(' kg')->placeholder('–'),
            TextEntry::make('destination_kg')->label('Netto tujuan')->numeric()->suffix(' kg')->placeholder('–'),
            TextEntry::make('shrink')->label('Susut')->state(fn (Trip $record) => self::shrinkText($record))
                ->color(fn (Trip $record) => $record->isShrinkOver() ? 'danger' : null),
            TextEntry::make('billed_kg')->label('Ditagih')->numeric()->suffix(' kg')->placeholder('–')
                ->helperText(fn (Trip $record) => Rate::BASES[$record->weight_basis] ?? null),
            TextEntry::make('income')->label('Pendapatan')->money('IDR', locale: 'id')
                ->helperText(fn (Trip $record) => (float) $record->km.' km × Rp '.number_format($record->rate_ton_km, 0, ',', '.').'/ton-km'),
            TextEntry::make('wage')->label('Upah sopir')->money('IDR', locale: 'id'),
            TextEntry::make('advance')->label('Uang jalan')->money('IDR', locale: 'id'),
            TextEntry::make('fuelClaim.number')->label('Klaim solar')->placeholder('Belum diklaim'),
        ]);
    }

    public static function shrinkText(Trip $trip): ?string
    {
        $pct = $trip->shrinkPct();

        return $pct === null ? null : number_format($pct * 100, 2, ',', '.').'% (batas '.number_format($trip->shrink_tolerance_pct * 100, 1, ',', '.').'%)';
    }

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query) => $query->with('truck', 'driver', 'route', 'customer'))
            ->defaultSort(fn (Builder $query) => $query->orderByDesc('date')->orderByDesc('id'))
            ->columns([
                TextColumn::make('number')->label('No.')->searchable()->toggleable(),
                TextColumn::make('date')->label('Tanggal')->date('j M')->sortable(),
                TextColumn::make('truck.code')->label('Truk')->searchable(),
                TextColumn::make('driver.name')->label('Sopir')->searchable(),
                TextColumn::make('route.code')->label('Rute'),
                TextColumn::make('customer.name')->label('Pelanggan')->toggleable(),
                TextColumn::make('do_number')->label('DO')->searchable()->toggleable(isToggledHiddenByDefault: true),
                TextColumn::make('status')->label('Status')->badge()->formatStateUsing(fn ($state) => Trip::STATUSES[$state])
                    ->color(fn ($state) => ['open' => 'warning', 'done' => 'success', 'cancelled' => 'gray'][$state]),
                TextColumn::make('destination_kg')->label('Netto tujuan')->numeric()->suffix(' kg')->alignEnd()->placeholder('–'),
                TextColumn::make('shrink')->label('Susut')->alignEnd()
                    ->state(fn (Trip $record) => $record->shrinkPct() === null ? null : number_format($record->shrinkPct() * 100, 2, ',', '.').'%')
                    ->color(fn (Trip $record) => $record->isShrinkOver() ? 'danger' : null)
                    ->icon(fn (Trip $record) => $record->isShrinkOver() ? Heroicon::ExclamationTriangle : null),
                TextColumn::make('advance')->label('Uang jalan')->money('IDR', locale: 'id')->alignEnd()->toggleable(),
                TextColumn::make('income')->label('Pendapatan')->money('IDR', locale: 'id')->alignEnd()->sortable(),
            ])
            ->filters([
                // no default period: a Surat Tugas issued after the last period ends must still show
                SelectFilter::make('period')->label('Periode')->options(fn () => Periods::options())
                    ->query(fn (Builder $query, array $data) => ($p = Periods::find($data['value'] ?? null)) && filled($data['value'] ?? null)
                        ? $query->whereBetween('date', [$p->starts_on->toDateString(), $p->ends_on->toDateString()]) : $query),
                SelectFilter::make('truck_id')->label('Truk')->relationship('truck', 'code')->searchable()->preload(),
                SelectFilter::make('driver_id')->label('Sopir')->options(fn () => Contact::role('driver')->orderBy('code')->get()->pluck('label', 'id'))->searchable(),
                SelectFilter::make('customer_id')->label('Pelanggan')->options(fn () => Contact::role('customer')->pluck('name', 'id')),
                Filter::make('shrink_over')->label('Susut melewati batas')
                    ->query(fn (Builder $query) => $query->whereNotNull('pit_kg')->whereRaw('(pit_kg - destination_kg) > pit_kg * shrink_tolerance_pct')),
            ])
            ->recordActions([
                Action::make('weigh')->label('Isi timbangan')->icon(Heroicon::Scale)->color('primary')
                    ->visible(fn (Trip $record) => $record->status === 'open')
                    ->modalHeading(fn (Trip $record) => "Timbangan {$record->number} · {$record->truck->code}")
                    ->schema([
                        TextInput::make('pit_kg')->label('Netto timbangan tambang (kg)')->numeric()->required()->minValue(1)->live(onBlur: true),
                        TextInput::make('destination_kg')->label('Netto timbangan tujuan (kg)')->numeric()->required()->minValue(1)->live(onBlur: true),
                        TextEntry::make('shrink_preview')->label('Susut')
                            ->state(fn (Get $get, Trip $record) => $get('pit_kg') && $get('destination_kg')
                                ? self::shrinkText(new Trip(['pit_kg' => (float) $get('pit_kg'), 'destination_kg' => (float) $get('destination_kg'), 'shrink_tolerance_pct' => $record->shrink_tolerance_pct]))
                                : '–'),
                    ])
                    ->action(fn (Trip $record, array $data) => $record->update($data))
                    ->successNotificationTitle('Timbangan tersimpan; ritase selesai.'),
                Action::make('print')->label('Cetak')->icon(Heroicon::Printer)->color('gray')
                    ->url(fn (Trip $record) => self::getUrl('print', ['record' => $record]))->openUrlInNewTab(),
                ViewAction::make()->visible(fn (Trip $record) => $record->status !== 'open'),
                EditAction::make()->visible(fn (Trip $record) => $record->status === 'open')
                    ->using(fn (Trip $record, array $data) => $record->update($data + Trip::snapshot($data))),
                Action::make('cancel')->label('Batalkan')->icon(Heroicon::XMark)->color('danger')
                    ->visible(fn (Trip $record) => $record->status === 'open')->requiresConfirmation()
                    ->modalDescription('Uang jalan yang sudah dibayar harus dikembalikan sopir.')
                    ->action(fn (Trip $record) => $record->update(['status' => 'cancelled'])),
            ]);
    }

    public static function getPages(): array
    {
        return [
            'index' => ManageTrips::route('/'),
            'print' => PrintTrip::route('/{record}/cetak'),
        ];
    }
}
