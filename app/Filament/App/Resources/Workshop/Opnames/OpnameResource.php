<?php

namespace App\Filament\App\Resources\Workshop\Opnames;

use App\Filament\App\Resources\Workshop\Opnames\Pages\CreateOpname;
use App\Filament\App\Resources\Workshop\Opnames\Pages\ListOpnames;
use App\Filament\App\Resources\Workshop\Opnames\Pages\ViewOpname;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Item;
use App\Models\Workshop\Opname;
use BackedEnum;
use Filament\Actions\ViewAction;
use Filament\Facades\Filament;
use Filament\Forms\Components\DatePicker;
use Filament\Forms\Components\Hidden;
use Filament\Forms\Components\Repeater;
use Filament\Forms\Components\TextInput;
use Filament\Infolists\Components\RepeatableEntry;
use Filament\Infolists\Components\TextEntry;
use Filament\Resources\Resource;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;

/** Stock opname: count the parts, post the differences as adjustments at the average HPP of the count date. */
class OpnameResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::WORKSHOP];

    protected static ?string $model = Opname::class;

    protected static ?string $slug = 'stok-opname';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedClipboardDocumentCheck;

    protected static ?string $modelLabel = 'stok opname';

    protected static ?string $pluralModelLabel = 'stok opname';

    protected static ?string $navigationLabel = 'Stok Opname';

    protected static string|\UnitEnum|null $navigationGroup = 'Persediaan';

    protected static ?string $recordTitleAttribute = 'number';

    /** id => [label, on hand] of the tenant's parts, for the count sheet. */
    private static function parts(): array
    {
        return once(fn () => Item::where('company_id', Filament::getTenant()->id)->where('kind', '!=', 'service')
            ->withSum('movements as on_hand', 'qty')->orderBy('name')->get()
            ->mapWithKeys(fn (Item $i) => [$i->id => [$i->label, (float) $i->on_hand]])->all());
    }

    public static function form(Schema $schema): Schema
    {
        return $schema->components([
            Section::make()->columns(3)->columnSpanFull()->schema([
                TextInput::make('number')->label('No. opname')->disabled()->dehydrated(false)->placeholder('Dibuat saat posting'),
                DatePicker::make('date')->label('Tanggal hitung')->required()->default(today())->maxDate(today()),
                TextInput::make('counted_by')->label('Dihitung oleh')->placeholder('Mis. admin gudang + 1 mekanik'),
            ]),
            Section::make('Hitung fisik')->columnSpanFull()->description('Kosongkan barang yang tidak dihitung. Stok sistem di sini per hari ini; saat posting dihitung per tanggal hitung.')
                ->schema([
                    Repeater::make('counts')->hiddenLabel()->addable(false)->deletable(false)->reorderable(false)
                        ->default(fn () => collect(self::parts())->map(fn ($p, $id) => ['item_id' => $id, 'counted' => null])->values()->all())
                        ->table([
                            Repeater\TableColumn::make('Barang')->width('50%'),
                            Repeater\TableColumn::make('Stok sistem'),
                            Repeater\TableColumn::make('Hitung fisik'),
                            Repeater\TableColumn::make('Selisih'),
                        ])->schema([
                            Hidden::make('item_id'),
                            TextEntry::make('item')->hiddenLabel()->state(fn (Get $get) => self::parts()[$get('item_id')][0] ?? null),
                            TextEntry::make('system')->hiddenLabel()->numeric()->state(fn (Get $get) => self::parts()[$get('item_id')][1] ?? 0),
                            TextInput::make('counted')->label('Hitung fisik')->hiddenLabel()->numeric()->minValue(0)->live(onBlur: true),
                            TextEntry::make('diff')->hiddenLabel()
                                ->state(fn (Get $get) => filled($get('counted')) ? (float) $get('counted') - (self::parts()[$get('item_id')][1] ?? 0) : null)
                                ->formatStateUsing(fn ($state) => $state == 0 ? 'cocok' : ($state > 0 ? '+' : '').rtrim(rtrim(number_format($state, 2, ',', '.'), '0'), ','))
                                ->badge()->color(fn ($state) => $state == 0 ? 'success' : ($state < 0 ? 'danger' : 'warning')),
                        ]),
                ]),
        ]);
    }

    public static function infolist(Schema $schema): Schema
    {
        return $schema->components([
            Section::make()->columns(4)->columnSpanFull()->schema([
                TextEntry::make('number')->label('No. opname'),
                TextEntry::make('date')->label('Tanggal hitung')->date('j M Y'),
                TextEntry::make('counted_by')->label('Dihitung oleh')->placeholder('–'),
                TextEntry::make('value')->label('Nilai penyesuaian')->money('IDR', locale: 'id')->weight('bold'),
            ]),
            Section::make('Barang dihitung')->columnSpanFull()->schema([
                RepeatableEntry::make('lines')->hiddenLabel()->table([
                    RepeatableEntry\TableColumn::make('Barang'),
                    RepeatableEntry\TableColumn::make('Stok sistem'),
                    RepeatableEntry\TableColumn::make('Hitung fisik'),
                    RepeatableEntry\TableColumn::make('Selisih'),
                    RepeatableEntry\TableColumn::make('HPP rata²'),
                    RepeatableEntry\TableColumn::make('Nilai selisih'),
                ])->schema([
                    TextEntry::make('item.label'),
                    TextEntry::make('system_qty')->numeric(),
                    TextEntry::make('counted_qty')->numeric(),
                    TextEntry::make('diff')->numeric()->color(fn ($state) => $state < 0 ? 'danger' : null),
                    TextEntry::make('unit_cost')->formatStateUsing(fn ($state) => $state > 0 ? 'Rp '.number_format($state, 0, ',', '.') : 'HPP Rp 0')
                        ->badge(fn ($state) => $state <= 0)->color(fn ($state) => $state <= 0 ? 'warning' : null),
                    TextEntry::make('value')->state(fn ($record) => $record->diff * $record->unit_cost)->money('IDR', locale: 'id'),
                ]),
            ]),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->defaultSort('date', 'desc')
            ->modifyQueryUsing(fn ($query) => $query->withCount('lines'))
            ->columns([
                TextColumn::make('number')->label('No.')->searchable(),
                TextColumn::make('date')->label('Tanggal')->date('j M Y')->sortable(),
                TextColumn::make('counted_by')->label('Dihitung oleh')->placeholder('–'),
                TextColumn::make('lines_count')->label('Barang dihitung')->numeric()->alignEnd(),
                TextColumn::make('value')->label('Nilai penyesuaian')->money('IDR', locale: 'id')->alignEnd(),
            ])
            ->recordActions([ViewAction::make()]);
    }

    public static function getPages(): array
    {
        return [
            'index' => ListOpnames::route('/'),
            'create' => CreateOpname::route('/create'),
            'view' => ViewOpname::route('/{record}'),
        ];
    }
}
