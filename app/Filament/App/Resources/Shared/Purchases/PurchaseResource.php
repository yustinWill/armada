<?php

namespace App\Filament\App\Resources\Shared\Purchases;

use App\Filament\App\Resources\Shared\Purchases\Pages\CreatePurchase;
use App\Filament\App\Resources\Shared\Purchases\Pages\EditPurchase;
use App\Filament\App\Resources\Shared\Purchases\Pages\ListPurchases;
use App\Filament\App\Resources\Shared\Purchases\Pages\ViewPurchase;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Item;
use App\Models\Purchase;
use BackedEnum;
use Filament\Actions\EditAction;
use Filament\Actions\ViewAction;
use Filament\Facades\Filament;
use Filament\Forms\Components\DatePicker;
use Filament\Forms\Components\Repeater;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Infolists\Components\RepeatableEntry;
use Filament\Infolists\Components\TextEntry;
use Filament\Resources\Resource;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Schemas\Components\Utilities\Set;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\Summarizers\Sum;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;

/** Purchases of parts (workshop) or goods (kantin). Saving re-posts the stock-in at the purchase price. */
class PurchaseResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::WORKSHOP, Company::KANTIN];

    protected static ?string $model = Purchase::class;

    protected static ?string $slug = 'pembelian';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedShoppingCart;

    protected static ?string $modelLabel = 'pembelian';

    protected static ?string $pluralModelLabel = 'pembelian';

    protected static ?string $navigationLabel = 'Pembelian';

    protected static string|\UnitEnum|null $navigationGroup = 'Persediaan';

    protected static ?string $recordTitleAttribute = 'number';

    public static function form(Schema $schema): Schema
    {
        return $schema->components([
            Section::make()->columns(4)->schema([
                TextInput::make('number')->label('No. pembelian')->disabled()->dehydrated(false)
                    ->placeholder('Dibuat saat simpan'),
                DatePicker::make('date')->label('Tanggal')->required()->default(now()),
                Select::make('contact_id')->label('Pemasok')->required()->columnSpan(2)
                    ->relationship('contact', 'name', fn ($query) => $query->role('supplier')->orderBy('code'))
                    ->getOptionLabelFromRecordUsing(fn (Contact $c) => $c->label)
                    ->searchable(['code', 'name'])->preload()
                    ->createOptionForm([
                        TextInput::make('code')->label('Kode')->required()->unique('contacts', 'code'),
                        TextInput::make('name')->label('Nama')->required(),
                    ])
                    ->createOptionUsing(fn (array $data) => Contact::create($data + ['is_supplier' => true])->id),
                TextInput::make('supplier_invoice')->label('No. faktur pemasok'),
                Select::make('payment')->label('Pembayaran')->options(Purchase::PAYMENTS)->required()->default('cash')->live(),
                DatePicker::make('due_on')->label('Jatuh tempo')->visible(fn (Get $get) => $get('payment') === 'credit')->required(fn (Get $get) => $get('payment') === 'credit'),
                TextInput::make('note')->label('Catatan'),
            ]),
            Section::make('Barang')->schema([
                Repeater::make('lines')->hiddenLabel()->relationship()->table([
                    Repeater\TableColumn::make('Barang')->width('45%'),
                    Repeater\TableColumn::make('Qty'),
                    Repeater\TableColumn::make('Harga beli'),
                    Repeater\TableColumn::make('Jumlah'),
                ])->schema([
                    Select::make('item_id')->hiddenLabel()->required()
                        ->options(fn () => Item::where('company_id', Filament::getTenant()->id)->where('kind', '!=', 'service')
                            ->orderBy('name')->get()->mapWithKeys(fn (Item $i) => [$i->id => $i->label]))
                        ->searchable()->live()
                        ->afterStateUpdated(fn ($state, Set $set) => $set('price', Item::find($state)?->buy_price)),
                    TextInput::make('qty')->hiddenLabel()->numeric()->required()->minValue(0.01)->default(1)->live(onBlur: true),
                    TextInput::make('price')->hiddenLabel()->numeric()->required()->minValue(0)->prefix('Rp')->live(onBlur: true),
                    TextEntry::make('amount')->hiddenLabel()
                        ->state(fn (Get $get) => 'Rp '.number_format((float) $get('qty') * (float) $get('price'), 0, ',', '.')),
                ])->minItems(1)->defaultItems(1)->addActionLabel('Tambah barang'),
                TextEntry::make('total')->label('Total')->state(fn (Get $get) => 'Rp '.number_format(
                    collect($get('lines'))->sum(fn ($l) => (float) ($l['qty'] ?? 0) * (float) ($l['price'] ?? 0)), 0, ',', '.'))
                    ->size('lg')->weight('bold')->alignEnd(),
            ]),
        ]);
    }

    public static function infolist(Schema $schema): Schema
    {
        return $schema->components([
            Section::make()->columns(4)->schema([
                TextEntry::make('number')->label('No. pembelian'),
                TextEntry::make('date')->label('Tanggal')->date('j M Y'),
                TextEntry::make('contact.label')->label('Pemasok')->columnSpan(2),
                TextEntry::make('supplier_invoice')->label('No. faktur pemasok')->placeholder('–'),
                TextEntry::make('payment')->label('Pembayaran')->badge()->formatStateUsing(fn ($state) => Purchase::PAYMENTS[$state] ?? $state),
                TextEntry::make('due_on')->label('Jatuh tempo')->date('j M Y')->placeholder('–'),
                TextEntry::make('total')->label('Total')->money('IDR', locale: 'id')->weight('bold'),
            ]),
            Section::make('Barang')->schema([
                RepeatableEntry::make('lines')->hiddenLabel()->table([
                    RepeatableEntry\TableColumn::make('Barang'),
                    RepeatableEntry\TableColumn::make('Qty'),
                    RepeatableEntry\TableColumn::make('Harga beli'),
                    RepeatableEntry\TableColumn::make('Jumlah'),
                ])->schema([
                    TextEntry::make('item.label'),
                    TextEntry::make('qty')->numeric(),
                    TextEntry::make('price')->money('IDR', locale: 'id'),
                    TextEntry::make('amount')->money('IDR', locale: 'id'),
                ]),
            ]),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->defaultSort('date', 'desc')
            ->columns([
                TextColumn::make('number')->label('No.')->searchable()->sortable(),
                TextColumn::make('date')->label('Tanggal')->date('j M Y')->sortable(),
                TextColumn::make('contact.name')->label('Pemasok')->searchable(),
                TextColumn::make('supplier_invoice')->label('Faktur pemasok')->searchable()->toggleable(),
                TextColumn::make('payment')->label('Bayar')->badge()->formatStateUsing(fn ($state) => Purchase::PAYMENTS[$state] ?? $state)
                    ->color(fn ($state) => $state === 'credit' ? 'warning' : 'success'),
                TextColumn::make('due_on')->label('Jatuh tempo')->date('j M Y')->placeholder('–')
                    ->color(fn (Purchase $r) => $r->due_on?->isPast() ? 'danger' : null),
                TextColumn::make('total')->label('Total')->money('IDR', locale: 'id')->sortable()->alignEnd()
                    ->summarize(Sum::make()->money('IDR', locale: 'id')->label('')),
            ])
            ->filters([SelectFilter::make('payment')->label('Pembayaran')->options(Purchase::PAYMENTS)])
            ->recordActions([ViewAction::make(), EditAction::make()]);
    }

    public static function getPages(): array
    {
        return [
            'index' => ListPurchases::route('/'),
            'create' => CreatePurchase::route('/create'),
            'view' => ViewPurchase::route('/{record}'),
            'edit' => EditPurchase::route('/{record}/edit'),
        ];
    }
}
