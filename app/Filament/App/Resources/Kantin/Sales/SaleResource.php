<?php

namespace App\Filament\App\Resources\Kantin\Sales;

use App\Filament\App\Resources\Kantin\Sales\Pages\ListSales;
use App\Filament\App\Resources\Kantin\Sales\Pages\ViewSale;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Kantin\Sale;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Actions\ViewAction;
use Filament\Forms\Components\DatePicker;
use Filament\Infolists\Components\RepeatableEntry;
use Filament\Infolists\Components\TextEntry;
use Filament\Notifications\Notification;
use Filament\Resources\Resource;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\Summarizers\Sum;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\Filter;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use RuntimeException;

/** Kantin sales; written only by the Kasir page. A sale can be cancelled, never edited: cancel and ring it again. */
class SaleResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::KANTIN];

    protected static ?string $model = Sale::class;

    protected static ?string $slug = 'penjualan';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedReceiptPercent;

    protected static ?string $modelLabel = 'penjualan';

    protected static ?string $pluralModelLabel = 'penjualan';

    protected static ?string $navigationLabel = 'Penjualan';

    protected static string|\UnitEnum|null $navigationGroup = 'Harian';

    protected static ?int $navigationSort = -8;

    protected static ?string $recordTitleAttribute = 'number';

    /** "Tunai", "Kredit · belum dibayar", "Potong gaji · sudah dipotong"… */
    public static function status(Sale $sale): string
    {
        return Sale::PAYMENTS[$sale->payment].match ($sale->payment) {
            'credit' => $sale->paid_at ? ' · lunas' : ' · belum dibayar',
            'potong' => $sale->deduction?->settled_at ? ' · sudah dipotong' : ' · menunggu slip',
            default => '',
        };
    }

    public static function infolist(Schema $schema): Schema
    {
        return $schema->components([
            Section::make()->columns(4)->columnSpanFull()->schema([
                TextEntry::make('number')->label('No. nota'),
                TextEntry::make('date')->label('Tanggal')->date('j M Y'),
                TextEntry::make('buyer')->label('Pembeli'),
                TextEntry::make('payment')->label('Pembayaran')->badge()->color(fn ($state) => Sale::COLORS[$state])
                    ->formatStateUsing(fn (Sale $record) => self::status($record)),
                TextEntry::make('total')->label('Total')->money('IDR', locale: 'id')->weight('bold'),
                TextEntry::make('hpp')->label('HPP')->money('IDR', locale: 'id'),
                TextEntry::make('margin')->label('Laba kotor')->state(fn (Sale $record) => $record->total - $record->hpp)->money('IDR', locale: 'id'),
                TextEntry::make('created_at')->label('Dicatat')->dateTime('j M Y H:i'),
            ]),
            Section::make('Barang')->columnSpanFull()->schema([
                RepeatableEntry::make('lines')->hiddenLabel()->table([
                    RepeatableEntry\TableColumn::make('Barang'),
                    RepeatableEntry\TableColumn::make('Qty'),
                    RepeatableEntry\TableColumn::make('Harga'),
                    RepeatableEntry\TableColumn::make('Jumlah'),
                    RepeatableEntry\TableColumn::make('HPP / unit'),
                    RepeatableEntry\TableColumn::make('HPP'),
                ])->schema([
                    TextEntry::make('item.label'),
                    TextEntry::make('qty')->numeric(),
                    TextEntry::make('price')->money('IDR', locale: 'id'),
                    TextEntry::make('amount')->money('IDR', locale: 'id'),
                    TextEntry::make('cost')->money('IDR', locale: 'id')->color(fn ($state, $record) => $state > $record->price ? 'danger' : null),
                    TextEntry::make('hpp')->money('IDR', locale: 'id'),
                ]),
            ]),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query) => $query->with('contact', 'lines.item', 'deduction'))
            ->defaultSort('number', 'desc')
            ->columns([
                TextColumn::make('number')->label('No.')->searchable()->sortable(),
                TextColumn::make('date')->label('Tanggal')->date('j M Y')->sortable(),
                TextColumn::make('buyer')->label('Pembeli')->placeholder('Umum')
                    ->searchable(query: fn (Builder $query, string $search) => $query->whereHas('contact', fn ($c) => $c->where('name', 'like', "%{$search}%")->orWhere('code', 'like', "%{$search}%"))),
                TextColumn::make('items')->label('Barang')->wrap()
                    ->state(fn (Sale $record) => $record->lines->map(fn ($l) => $l->item->name.' ×'.(float) $l->qty)->join(', ')),
                TextColumn::make('payment')->label('Bayar')->badge()->color(fn ($state) => Sale::COLORS[$state])
                    ->formatStateUsing(fn (Sale $record) => self::status($record)),
                TextColumn::make('total')->label('Total')->money('IDR', locale: 'id')->sortable()->alignEnd()
                    ->summarize(Sum::make()->money('IDR', locale: 'id')->label('')),
                TextColumn::make('hpp')->label('HPP')->money('IDR', locale: 'id')->alignEnd()->toggleable(isToggledHiddenByDefault: true)
                    ->summarize(Sum::make()->money('IDR', locale: 'id')->label('')),
            ])
            ->filters([
                SelectFilter::make('payment')->label('Pembayaran')->options(Sale::PAYMENTS),
                SelectFilter::make('contact_id')->label('Pembeli')->searchable()
                    ->options(fn () => Contact::whereIn('id', Sale::select('contact_id'))->orderBy('code')->get()->mapWithKeys(fn ($c) => [$c->id => $c->label])),
                Filter::make('date')->label('Tanggal')
                    ->schema([DatePicker::make('from')->label('Dari'), DatePicker::make('until')->label('Sampai')])->columns(2)
                    ->query(fn (Builder $query, array $data) => $query
                        ->when($data['from'], fn ($q, $d) => $q->where('date', '>=', substr($d, 0, 10)))
                        ->when($data['until'], fn ($q, $d) => $q->where('date', '<=', substr($d, 0, 10)))),
                Filter::make('open')->label('Kredit belum dibayar')->query(fn (Builder $query) => $query->openCredit()),
            ])
            ->recordActions([ViewAction::make(), self::voidAction()]);
    }

    public static function voidAction(): Action
    {
        return Action::make('void')->label('Batalkan')->icon(Heroicon::OutlinedXCircle)->color('danger')
            ->requiresConfirmation()
            ->modalHeading(fn (Sale $record) => "Batalkan {$record->number}?")
            ->modalDescription('Stok barangnya kembali, dan potong gajinya dihapus. Nota tidak bisa dikembalikan.')
            ->action(function (Sale $record, Action $action) {
                $action->successNotificationTitle("{$record->number} dibatalkan"); // the record is gone after void()
                try {
                    $record->void();
                } catch (RuntimeException $e) {
                    Notification::make()->danger()->title($e->getMessage())->send();
                    $action->halt();
                }
                $action->success();
            });
    }

    public static function getPages(): array
    {
        return [
            'index' => ListSales::route('/'),
            'view' => ViewSale::route('/{record}'),
        ];
    }
}
