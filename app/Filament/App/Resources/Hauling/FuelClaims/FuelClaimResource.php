<?php

namespace App\Filament\App\Resources\Hauling\FuelClaims;

use App\Filament\App\Resources\Hauling\FuelClaims\Pages\ManageFuelClaims;
use App\Filament\App\Resources\Hauling\Pick;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Trip;
use App\Services\Hauling\Periods;
use App\Services\Numbers;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Actions\EditAction;
use Filament\Facades\Filament;
use Filament\Forms\Components\DatePicker;
use Filament\Forms\Components\Select;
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
 * Klaim Solar: a driver claims fuel for one or more trips. The claim is compared with the routes' standard
 * liters; above the tolerance the admin approves it anyway or deducts the excess from the driver's slip.
 */
class FuelClaimResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::HAULING];

    protected static ?string $model = FuelClaim::class;

    protected static ?string $slug = 'klaim-solar';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedBeaker;

    protected static ?string $modelLabel = 'klaim solar';

    protected static ?string $pluralModelLabel = 'klaim solar';

    protected static ?string $navigationLabel = 'Klaim Solar';

    protected static string|\UnitEnum|null $navigationGroup = 'Harian';

    protected static ?int $navigationSort = 2;

    public static function tolerance(): float
    {
        return Setting::for(Filament::getTenant()->id)->fuel_tolerance_pct;
    }

    public static function form(Schema $schema): Schema
    {
        return $schema->columns(4)->components([
            DatePicker::make('date')->label('Tanggal')->required()->default(now()),
            Pick::truck()->required()->live()->columnSpan(2),
            Pick::driver()->required(),
            Select::make('trip_ids')->label('Ritase yang diklaim')->multiple()->required()->columnSpanFull()->live()
                ->helperText('Ritase selesai truk ini yang belum punya klaim.')
                ->options(fn (Get $get, ?FuelClaim $record) => $get('truck_id') ? Trip::with('route')->where('truck_id', $get('truck_id'))
                    ->where('status', 'done')->where(fn ($query) => $query->whereNull('fuel_claim_id')->when($record, fn ($q2) => $q2->orWhere('fuel_claim_id', $record->id)))
                    ->orderByDesc('date')->limit(40)->get()
                    ->mapWithKeys(fn (Trip $t) => [$t->id => "{$t->number} · {$t->date->format('j M')} · {$t->route->code} · standar ".(float) $t->standard_liters.' L']) : [])
                // not a column: save() takes it out of the data and links the trips
                ->afterStateHydrated(fn (Select $component, ?FuelClaim $record) => $record && $component->state($record->trips()->pluck('id')->all())),
            TextInput::make('port_liters')->label('Liter di pelabuhan')->numeric()->default(0)->minValue(0)->live(onBlur: true),
            TextInput::make('wsta_liters')->label('Liter dari tangki WSTA')->numeric()->default(0)->minValue(0)->live(onBlur: true),
            TextInput::make('note')->label('Catatan')->columnSpan(2),
            Section::make('Dibanding standar rute')->compact()->columns(4)->columnSpanFull()->schema([
                TextEntry::make('p_standard')->label('Standar')->state(fn (Get $get) => self::preview($get)['standard']),
                TextEntry::make('p_claimed')->label('Diklaim')->state(fn (Get $get) => self::preview($get)['claimed']),
                TextEntry::make('p_var')->label('Selisih')->state(fn (Get $get) => self::preview($get)['variance'])
                    ->color(fn (Get $get) => self::preview($get)['over'] ? 'danger' : 'success')->weight('bold'),
                TextEntry::make('p_amount')->label('Nilai klaim')->state(fn (Get $get) => self::preview($get)['amount']),
            ]),
        ]);
    }

    private static function preview(Get $get): array
    {
        $s = Setting::for(Filament::getTenant()->id);
        $claim = new FuelClaim([
            'port_liters' => (float) $get('port_liters'), 'wsta_liters' => (float) $get('wsta_liters'),
            'port_price' => $s->fuel_price_port, 'wsta_price' => $s->fuel_price_wsta,
            'standard_liters' => (float) Trip::whereIn('id', $get('trip_ids') ?: [])->sum('standard_liters'),
        ]);
        $claim->amount = $claim->port_liters * $claim->port_price + $claim->wsta_liters * $claim->wsta_price;
        $n = fn ($v) => number_format($v, 0, ',', '.');

        return [
            'standard' => $n($claim->standard_liters).' L', 'claimed' => $n($claim->liters()).' L',
            'variance' => $claim->standard_liters ? sprintf('%+.1f%% (batas %s%%)', $claim->variance() * 100, $n($s->fuel_tolerance_pct * 100)) : '–',
            'over' => $claim->isOver($s->fuel_tolerance_pct), 'amount' => 'Rp '.$n($claim->amount),
        ];
    }

    /** Save a new or edited claim with today's prices, then link its trips. */
    public static function save(array $data, ?FuelClaim $claim = null): FuelClaim
    {
        $tripIds = $data['trip_ids'] ?? [];
        unset($data['trip_ids']);
        $s = Setting::for(Filament::getTenant()->id);
        $data += ['port_price' => $s->fuel_price_port, 'wsta_price' => $s->fuel_price_wsta];
        if ($claim) {
            $claim->update($data);
        } else {
            $claim = FuelClaim::create($data + [
                'company_id' => Filament::getTenant()->id,
                'number' => Numbers::next(FuelClaim::class, Filament::getTenant()->id, 'KS', $data['date']),
            ]);
        }
        $claim->syncTrips($tripIds);

        return $claim;
    }

    public static function table(Table $table): Table
    {
        $money = fn (TextColumn $c) => $c->money('IDR', locale: 'id')->alignEnd();

        return $table
            ->modifyQueryUsing(fn (Builder $query) => $query->with('truck', 'driver')->withCount('trips'))
            ->defaultSort(fn (Builder $query) => $query->orderByDesc('date')->orderByDesc('id'))
            ->columns([
                TextColumn::make('number')->label('No.')->searchable()->toggleable(),
                TextColumn::make('date')->label('Tanggal')->date('j M')->sortable(),
                TextColumn::make('truck.code')->label('Truk')->searchable(),
                TextColumn::make('driver.name')->label('Sopir')->searchable(),
                TextColumn::make('trips_count')->label('Ritase')->alignEnd(),
                TextColumn::make('liters')->label('Diklaim')->state(fn (FuelClaim $record) => $record->liters())->numeric()->suffix(' L')->alignEnd(),
                TextColumn::make('standard_liters')->label('Standar')->numeric()->suffix(' L')->alignEnd(),
                TextColumn::make('variance')->label('Selisih')->alignEnd()->badge()
                    ->state(fn (FuelClaim $record) => sprintf('%+.0f%%', $record->variance() * 100))
                    ->color(fn (FuelClaim $record) => $record->isOver(self::tolerance()) ? 'danger' : 'success'),
                $money(TextColumn::make('amount')->label('Nilai')),
                TextColumn::make('status')->label('Status')->badge()->formatStateUsing(fn ($state) => FuelClaim::STATUSES[$state])
                    ->color(fn ($state) => ['pending' => 'warning', 'approved' => 'success', 'deducted' => 'danger'][$state]),
            ])
            ->filters([
                SelectFilter::make('period')->label('Periode')->options(fn () => Periods::options())
                    ->query(fn (Builder $query, array $data) => filled($data['value'] ?? null) && ($p = Periods::find($data['value']))
                        ? $query->whereBetween('date', [$p->starts_on->toDateString(), $p->ends_on->toDateString()]) : $query),
                SelectFilter::make('truck_id')->label('Truk')->relationship('truck', 'code')->searchable()->preload(),
                Filter::make('over')->label('Melewati batas toleransi')
                    ->query(fn (Builder $query) => $query->whereRaw('(port_liters + wsta_liters) > standard_liters * ?', [1 + self::tolerance()])),
            ])
            ->recordActions([
                Action::make('approve')->label('Setujui')->icon(Heroicon::Check)->color('success')
                    ->visible(fn (FuelClaim $record) => $record->status === 'pending')
                    ->requiresConfirmation()
                    ->modalDescription(fn (FuelClaim $record) => $record->isOver(self::tolerance())
                        ? sprintf('Klaim ini %+.0f%% dari standar. Setujui seluruhnya tanpa potongan?', $record->variance() * 100) : null)
                    ->action(fn (FuelClaim $record) => $record->update(['status' => 'approved'])),
                Action::make('deduct')->label('Potong kelebihan')->icon(Heroicon::Scissors)->color('danger')
                    ->visible(fn (FuelClaim $record) => $record->status === 'pending' && $record->excessAmount(self::tolerance()) > 0)
                    ->requiresConfirmation()
                    ->modalDescription(fn (FuelClaim $record) => 'Kelebihan di atas standar + toleransi sebesar Rp '
                        .number_format($record->excessAmount(self::tolerance()), 0, ',', '.')
                        .' dipotong dari slip sopir berikutnya.')
                    ->action(fn (FuelClaim $record) => $record->deductExcess(self::tolerance())),
                EditAction::make()->visible(fn (FuelClaim $record) => $record->status === 'pending')->modalWidth('4xl')
                    ->using(fn (FuelClaim $record, array $data) => self::save($data, $record)),
            ]);
    }

    public static function getPages(): array
    {
        return ['index' => ManageFuelClaims::route('/')];
    }
}
