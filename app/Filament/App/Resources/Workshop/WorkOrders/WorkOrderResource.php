<?php

namespace App\Filament\App\Resources\Workshop\WorkOrders;

use App\Filament\App\Resources\Workshop\Vehicles\VehicleResource;
use App\Filament\App\Resources\Workshop\WorkOrders\Pages\CreateWorkOrder;
use App\Filament\App\Resources\Workshop\WorkOrders\Pages\EditWorkOrder;
use App\Filament\App\Resources\Workshop\WorkOrders\Pages\ListWorkOrders;
use App\Filament\App\Resources\Workshop\WorkOrders\Pages\ViewWorkOrder;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Item;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\WorkOrder;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Actions\EditAction;
use Filament\Actions\ViewAction;
use Filament\Facades\Filament;
use Filament\Forms\Components\DatePicker;
use Filament\Forms\Components\DateTimePicker;
use Filament\Forms\Components\Repeater;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\Textarea;
use Filament\Forms\Components\TextInput;
use Filament\Infolists\Components\RepeatableEntry;
use Filament\Infolists\Components\TextEntry;
use Filament\Notifications\Notification;
use Filament\Resources\Resource;
use Filament\Schemas\Components\Callout;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Schemas\Components\Utilities\Set;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\Summarizers\Sum;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/**
 * Work orders of Bengkel WSTA: parts and services on one vehicle. Saving re-posts it (WorkOrder::post): once the
 * vehicle is out, parts leave stock at moving-average HPP and a potong job writes its Deduction.
 */
class WorkOrderResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::WORKSHOP];

    protected static ?string $model = WorkOrder::class;

    protected static ?string $slug = 'work-order';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedWrenchScrewdriver;

    protected static ?string $modelLabel = 'work order';

    protected static ?string $pluralModelLabel = 'work order';

    protected static ?string $navigationLabel = 'Work Order';

    protected static string|\UnitEnum|null $navigationGroup = 'Bengkel';

    protected static ?int $navigationSort = 1;

    protected static ?string $recordTitleAttribute = 'number';

    public static function rp(float $v): string
    {
        return 'Rp '.number_format($v, 0, ',', '.');
    }

    private static function items(string $op): array
    {
        return Item::where('company_id', Filament::getTenant()->id)->where('kind', $op, 'service')->orderBy('name')->get()
            ->mapWithKeys(fn (Item $i) => [$i->id => $i->label])->all();
    }

    private static function mechanicSelect(string $name): Select
    {
        return Select::make($name)->multiple()->preload()->searchable(['code', 'name'])
            ->relationship('mechanics', 'name', fn ($query) => $query->role('mechanic')->orderBy('code'))
            ->getOptionLabelFromRecordUsing(fn (Contact $record) => $record->label);
    }

    public static function form(Schema $schema): Schema
    {
        return $schema->components([
            Section::make()->columns(4)->columnSpanFull()->schema([
                TextInput::make('number')->label('No. WO')->disabled()->dehydrated(false)->placeholder('Dibuat saat simpan'),
                Select::make('vehicle_id')->label('Kendaraan')->required()->columnSpan(2)
                    ->relationship('vehicle', 'code', fn ($query) => $query->with('owner')->orderBy('code'))
                    ->getOptionLabelFromRecordUsing(fn (Vehicle $record) => $record->label)
                    ->searchable(['code'])->preload()->live()
                    ->afterStateUpdated(function ($state, Set $set) {
                        $v = Vehicle::find($state);
                        $set('contact_id', $v?->type === 'internal' ? null : $v?->contact_id); // a hauling truck is billed to Hauling
                        $set('payment', 'credit');
                    })
                    ->createOptionForm(VehicleResource::fields())
                    ->createOptionUsing(fn (array $data) => Vehicle::create($data + ['company_id' => Filament::getTenant()->id])->id),
                Select::make('driver_id')->label('Sopir')->searchable(['code', 'name'])->preload()
                    ->relationship('driver', 'name', fn ($query) => $query->role('driver')->orderBy('code'))
                    ->getOptionLabelFromRecordUsing(fn (Contact $record) => $record->label),
                DateTimePicker::make('in_at')->label('Masuk')->required()->seconds(false)->default(now()),
                DateTimePicker::make('out_at')->label('Keluar')->seconds(false)->afterOrEqual('in_at')->live()
                    ->helperText('Kosong = masih di bengkel. Diisi = selesai: stok keluar dan faktur diposting.'),
                Select::make('payment')->label('Pembayaran')->options(WorkOrder::PAYMENTS)->required()->default('credit')->live(),
                DatePicker::make('due_on')->label('Jatuh tempo')->visible(fn (Get $get) => $get('payment') === 'credit')
                    ->helperText('Kosong = '.WorkOrder::CREDIT_DAYS.' hari dari tanggal keluar'),
                Select::make('contact_id')->label('Ditagih ke')->columnSpan(2)->searchable(['code', 'name'])
                    ->relationship('contact', 'name', fn ($query) => $query->where(fn ($q) => $q->where('is_customer', true)
                        ->orWhere('is_partner', true)->orWhere('is_driver', true)->orWhere('is_staff', true))->orderBy('code'))
                    ->getOptionLabelFromRecordUsing(fn (Contact $record) => $record->label)
                    ->placeholder(Vehicle::HAULING.' (antar-perusahaan)')
                    ->required(fn (Get $get) => $get('payment') === 'potong')
                    ->helperText(fn (Get $get) => $get('payment') === 'potong' ? 'Yang dipotong di slip / settlement berikut.' : null),
                self::mechanicSelect('mechanics')->label('Mekanik')->columnSpan(2)->live(),
                Textarea::make('complaint')->label('Keluhan')->rows(2)->columnSpanFull()->placeholder('Mis. rem bunyi, ban bocor'),
                Callout::make(fn (Get $get) => Vehicle::find($get('vehicle_id'))?->isPartnerTruck() ? 'Truk mitra hauling' : 'Truk Armada Hauling')
                    ->description(fn (Get $get) => Vehicle::find($get('vehicle_id'))?->isPartnerTruck()
                        ? 'Antar-perusahaan: ditagihkan ke '.Vehicle::HAULING.' sebagai biaya truk ini; mitra menanggungnya lewat laba truk di settlement.'
                        : 'Antar-perusahaan: faktur ini ditagihkan ke '.Vehicle::HAULING.' dan ditandai ke truk ini (masuk P&L truk).')
                    ->info()->columnSpanFull()
                    ->visible(fn (Get $get) => Vehicle::find($get('vehicle_id'))?->type === 'internal'),
            ]),
            Section::make('Barang')->columnSpanFull()->schema([
                Repeater::make('partLines')->hiddenLabel()->relationship()->table([
                    Repeater\TableColumn::make('Barang')->width('36%'),
                    Repeater\TableColumn::make('Stok'),
                    Repeater\TableColumn::make('Qty'),
                    Repeater\TableColumn::make('Harga jual'),
                    Repeater\TableColumn::make('Jumlah'),
                    Repeater\TableColumn::make('HPP rata²'),
                ])->schema([
                    Select::make('item_id')->hiddenLabel()->required()->options(fn () => self::items('!='))->searchable()->live()
                        ->afterStateUpdated(fn ($state, Set $set) => $set('price', Item::find($state)?->sell_price)),
                    TextEntry::make('stock')->hiddenLabel()->state(fn (Get $get) => ($i = Item::find($get('item_id'))) ? $i->onHand() : null)
                        ->numeric()->color(fn ($state, Get $get) => $state !== null && $state < (float) $get('qty') ? 'danger' : null),
                    TextInput::make('qty')->hiddenLabel()->numeric()->required()->minValue(0.01)->default(1)->live(onBlur: true),
                    TextInput::make('price')->hiddenLabel()->numeric()->required()->minValue(0)->prefix('Rp')->live(onBlur: true),
                    TextEntry::make('amount')->hiddenLabel()->state(fn (Get $get) => self::rp((float) $get('qty') * (float) $get('price'))),
                    TextEntry::make('hpp')->hiddenLabel()
                        ->state(fn (Get $get) => ($i = Item::find($get('item_id'))) ? $i->averageCost() : null)
                        ->formatStateUsing(fn ($state) => $state > 0 ? self::rp($state) : 'HPP Rp 0')
                        ->badge(fn ($state) => $state !== null && $state <= 0)->color(fn ($state) => $state !== null && $state <= 0 ? 'warning' : null)
                        ->tooltip(fn ($state) => $state !== null && $state <= 0 ? 'Harga beli belum ada: margin barang ini belum bisa dihitung.' : null),
                ])->defaultItems(0)->addActionLabel('Tambah barang'),
            ]),
            Section::make('Jasa')->columnSpanFull()->description('Bagian mekanik '.(WorkOrder::MECHANIC_SHARE * 100).'% dari fee, dibagi rata bila dikerjakan bersama.')->schema([
                Repeater::make('serviceLines')->hiddenLabel()->relationship()->table([
                    Repeater\TableColumn::make('Jasa')->width('28%'),
                    Repeater\TableColumn::make('Mekanik')->width('24%'),
                    Repeater\TableColumn::make('Qty'),
                    Repeater\TableColumn::make('Fee')->width('16%'),
                    Repeater\TableColumn::make('Jumlah'),
                    Repeater\TableColumn::make('Bagian per mekanik'),
                ])->schema([
                    Select::make('item_id')->hiddenLabel()->required()->options(fn () => self::items('='))->searchable()->live()
                        ->afterStateUpdated(fn ($state, Set $set) => $set('price', Item::find($state)?->sell_price)),
                    self::mechanicSelect('mechanics')->hiddenLabel()->required()->live()->default(fn (Get $get) => $get('../../mechanics') ?? []),
                    TextInput::make('qty')->hiddenLabel()->numeric()->required()->minValue(0.01)->default(1)->live(onBlur: true),
                    TextInput::make('price')->hiddenLabel()->numeric()->required()->minValue(0)->prefix('Rp')->live(onBlur: true),
                    TextEntry::make('amount')->hiddenLabel()->state(fn (Get $get) => self::rp((float) $get('qty') * (float) $get('price'))),
                    TextEntry::make('share')->hiddenLabel()->state(fn (Get $get) => count($m = (array) $get('mechanics'))
                        ? self::rp((float) $get('qty') * (float) $get('price') * WorkOrder::MECHANIC_SHARE / count($m)) : '–'),
                ])->defaultItems(0)->addActionLabel('Tambah jasa'),
            ]),
            Section::make()->columns(3)->columnSpanFull()->schema([
                TextEntry::make('parts_sum')->label('Barang')->state(fn (Get $get) => self::rp(self::sum($get('partLines')))),
                TextEntry::make('services_sum')->label('Jasa')->state(fn (Get $get) => self::rp(self::sum($get('serviceLines')))),
                TextEntry::make('total_sum')->label('Total')->size('lg')->weight('bold')
                    ->state(fn (Get $get) => self::rp(self::sum($get('partLines')) + self::sum($get('serviceLines')))),
            ]),
        ]);
    }

    private static function sum(?array $lines): float
    {
        return collect($lines)->sum(fn ($l) => (float) ($l['qty'] ?? 0) * (float) ($l['price'] ?? 0));
    }

    public static function infolist(Schema $schema): Schema
    {
        return $schema->components([
            Section::make()->columns(4)->columnSpanFull()->schema([
                TextEntry::make('number')->label('No. WO'),
                TextEntry::make('vehicle.label')->label('Kendaraan')->columnSpan(2),
                TextEntry::make('status')->label('Status')->badge()
                    ->state(fn (WorkOrder $record) => $record->out_at ? 'Selesai' : 'Di bengkel')
                    ->color(fn ($state) => $state === 'Selesai' ? 'success' : 'warning'),
                TextEntry::make('in_at')->label('Masuk')->dateTime('j M Y H:i'),
                TextEntry::make('out_at')->label('Keluar')->dateTime('j M Y H:i')->placeholder('Masih di bengkel'),
                TextEntry::make('driver.label')->label('Sopir')->placeholder('–'),
                TextEntry::make('mechanics.name')->label('Mekanik')->listWithLineBreaks()->placeholder('Belum ditugaskan'),
                TextEntry::make('bill_to')->label('Ditagih ke')->columnSpan(2),
                TextEntry::make('payment')->label('Pembayaran')->badge()->formatStateUsing(fn ($state) => WorkOrder::PAYMENTS[$state] ?? $state),
                TextEntry::make('due_on')->label('Jatuh tempo')->date('j M Y')->placeholder('–'),
                TextEntry::make('complaint')->label('Keluhan')->placeholder('–')->columnSpanFull(),
                Callout::make(fn (WorkOrder $record) => WorkOrder::BILLINGS[$record->billing])
                    ->description(fn (WorkOrder $record) => $record->billing === 'hauling'
                        ? 'Ditagihkan ke '.Vehicle::HAULING." dan ditandai ke truk {$record->vehicle->code} (masuk P&L truk)."
                        : 'Ditagihkan ke '.Vehicle::HAULING." sebagai biaya truk {$record->vehicle->code}; mitra {$record->vehicle->owner?->name} menanggungnya lewat laba truk di settlement.")
                    ->info()->columnSpanFull()->visible(fn (WorkOrder $record) => $record->billing !== 'customer'),
            ]),
            Section::make('Barang')->columnSpanFull()->visible(fn (WorkOrder $record) => $record->partLines->isNotEmpty())->schema([
                RepeatableEntry::make('partLines')->hiddenLabel()->table([
                    RepeatableEntry\TableColumn::make('Barang'),
                    RepeatableEntry\TableColumn::make('Qty'),
                    RepeatableEntry\TableColumn::make('Harga jual'),
                    RepeatableEntry\TableColumn::make('Jumlah'),
                    RepeatableEntry\TableColumn::make('HPP'),
                    RepeatableEntry\TableColumn::make('Margin'),
                ])->schema([
                    TextEntry::make('item.label'),
                    TextEntry::make('qty')->numeric(),
                    TextEntry::make('price')->money('IDR', locale: 'id'),
                    TextEntry::make('amount')->money('IDR', locale: 'id'),
                    TextEntry::make('unit_cost')->placeholder('Belum diposting')
                        ->formatStateUsing(fn ($state) => $state > 0 ? self::rp($state) : 'HPP Rp 0')
                        ->badge(fn ($state) => $state !== null && $state <= 0)->color(fn ($state) => $state !== null && $state <= 0 ? 'warning' : null),
                    TextEntry::make('margin')->state(fn ($record) => $record->unit_cost > 0 ? $record->amount - $record->qty * $record->unit_cost : null)
                        ->money('IDR', locale: 'id')->placeholder('–'),
                ]),
            ]),
            Section::make('Jasa')->columnSpanFull()->visible(fn (WorkOrder $record) => $record->serviceLines->isNotEmpty())->schema([
                RepeatableEntry::make('serviceLines')->hiddenLabel()->table([
                    RepeatableEntry\TableColumn::make('Jasa'),
                    RepeatableEntry\TableColumn::make('Mekanik'),
                    RepeatableEntry\TableColumn::make('Qty'),
                    RepeatableEntry\TableColumn::make('Fee'),
                    RepeatableEntry\TableColumn::make('Jumlah'),
                    RepeatableEntry\TableColumn::make('Bagian per mekanik'),
                ])->schema([
                    TextEntry::make('item.label'),
                    TextEntry::make('mechanics.name')->listWithLineBreaks(),
                    TextEntry::make('qty')->numeric(),
                    TextEntry::make('price')->money('IDR', locale: 'id'),
                    TextEntry::make('amount')->money('IDR', locale: 'id'),
                    TextEntry::make('share')->state(fn ($record) => $record->mechanics->isEmpty() ? null
                        : $record->amount * WorkOrder::MECHANIC_SHARE / $record->mechanics->count())->money('IDR', locale: 'id')->placeholder('–'),
                ]),
            ]),
            Section::make()->columns(5)->columnSpanFull()->schema([
                TextEntry::make('parts_total')->label('Barang')->money('IDR', locale: 'id'),
                TextEntry::make('service_total')->label('Jasa')->money('IDR', locale: 'id'),
                TextEntry::make('total')->label('Total')->money('IDR', locale: 'id')->weight('bold'),
                TextEntry::make('cost')->label('HPP barang')->money('IDR', locale: 'id'),
                TextEntry::make('paid')->label('Sudah dibayar')->state(fn (WorkOrder $record) => $record->receipts->sum('amount'))
                    ->money('IDR', locale: 'id')->visible(fn (WorkOrder $record) => $record->payment === 'credit'),
            ]),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query) => $query->with(['vehicle', 'contact', 'mechanics']))
            ->defaultSort('in_at', 'desc')
            ->columns([
                TextColumn::make('number')->label('No.')->searchable()->sortable(),
                TextColumn::make('in_at')->label('Masuk')->dateTime('j M Y H:i')->sortable(),
                TextColumn::make('date')->label('Keluar')->date('j M Y')->sortable()->placeholder('Di bengkel')
                    ->badge(fn ($state) => $state === null)->color(fn ($state) => $state === null ? 'warning' : null),
                TextColumn::make('vehicle.code')->label('Kendaraan')->searchable()->weight('bold'),
                TextColumn::make('bill_to')->label('Ditagih ke')
                    ->description(fn (WorkOrder $record) => $record->billing === 'customer' ? null : WorkOrder::BILLINGS[$record->billing]),
                TextColumn::make('mechanics.name')->label('Mekanik')->listWithLineBreaks()->placeholder('–')
                    ->state(fn (WorkOrder $record) => $record->mechanics->pluck('name')->all() ?: ($record->out_at ? null : ['Menunggu']))
                    ->color(fn ($state) => $state === 'Menunggu' ? 'warning' : null),
                TextColumn::make('payment')->label('Bayar')->badge()->formatStateUsing(fn ($state) => WorkOrder::PAYMENTS[$state] ?? $state)
                    ->color(fn ($state) => ['cash' => 'success', 'credit' => 'info', 'potong' => 'warning'][$state] ?? null),
                TextColumn::make('total')->label('Total')->money('IDR', locale: 'id')->sortable()->alignEnd()
                    ->summarize(Sum::make()->money('IDR', locale: 'id')->label('')),
            ])
            ->filters([
                SelectFilter::make('status')->label('Status')->options(['open' => 'Di bengkel', 'done' => 'Selesai'])
                    ->query(fn (Builder $query, array $data) => match ($data['value']) {
                        'open' => $query->open(), 'done' => $query->done(), default => $query,
                    }),
                SelectFilter::make('payment')->label('Pembayaran')->options(WorkOrder::PAYMENTS),
                SelectFilter::make('vehicle_type')->label('Jenis kendaraan')->options(Vehicle::TYPES)
                    ->query(fn (Builder $query, array $data) => $data['value'] ? $query->whereHas('vehicle', fn ($q) => $q->where('type', $data['value'])) : $query),
            ])
            ->recordActions([self::finishAction(), ViewAction::make(), EditAction::make()]);
    }

    /** Mark a job done now: the vehicle leaves, stock goes out and the invoice is posted. */
    public static function finishAction(): Action
    {
        return Action::make('finish')->label('Selesai')->icon(Heroicon::OutlinedCheckCircle)->color('success')
            ->visible(fn (WorkOrder $record) => ! $record->out_at)
            ->requiresConfirmation()->modalDescription('Kendaraan keluar sekarang: stok barang keluar dan faktur diposting.')
            ->action(function (WorkOrder $record) {
                if (! $record->lines()->exists()) {
                    Notification::make()->danger()->title('Tambahkan barang atau jasa dulu.')->send();

                    return;
                }
                $record->update(['out_at' => now()]);
                $record->post();
                Notification::make()->success()->title("{$record->number} selesai dan diposting.")->send();
            });
    }

    public static function getPages(): array
    {
        return [
            'index' => ListWorkOrders::route('/'),
            'create' => CreateWorkOrder::route('/create'),
            'view' => ViewWorkOrder::route('/{record}'),
            'edit' => EditWorkOrder::route('/{record}/edit'),
        ];
    }
}
