<?php

namespace App\Filament\App\Resources\Shared\Items;

use App\Filament\App\Resources\Shared\Items\Pages\ListItems;
use App\Filament\App\Resources\Shared\Items\Pages\ViewItem;
use App\Filament\App\Resources\Shared\Items\RelationManagers\MovementsRelationManager;
use App\Filament\Concerns\ForCompanies;
use App\Models\Company;
use App\Models\Item;
use BackedEnum;
use Filament\Actions\EditAction;
use Filament\Actions\ViewAction;
use Filament\Facades\Filament;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Infolists\Components\TextEntry;
use Filament\Resources\Resource;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\Filter;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/** Parts, services and canteen goods with stock on hand and moving-average HPP; the view page is the stock card. */
class ItemResource extends Resource
{
    use ForCompanies;

    protected static array $companies = [Company::WORKSHOP, Company::KANTIN];

    protected static ?string $model = Item::class;

    protected static ?string $slug = 'barang';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedCube;

    protected static ?string $modelLabel = 'barang';

    protected static ?string $navigationLabel = 'Barang & Stok';

    protected static string|\UnitEnum|null $navigationGroup = 'Persediaan';

    protected static ?string $recordTitleAttribute = 'name';

    public static function form(Schema $schema): Schema
    {
        return $schema->columns(4)->components([
            TextInput::make('code')->label('Kode')->required()->maxLength(40)
                ->unique(ignoreRecord: true, modifyRuleUsing: fn ($rule) => $rule->where('company_id', Filament::getTenant()->id)),
            TextInput::make('name')->label('Nama')->required()->columnSpan(2),
            Select::make('kind')->label('Jenis')->options(Item::KINDS)->required()->default('part'),
            TextInput::make('unit')->label('Satuan')->required()->default('pcs'),
            TextInput::make('buy_price')->label('Harga beli')->numeric()->prefix('Rp')->default(0),
            TextInput::make('sell_price')->label('Harga jual')->numeric()->prefix('Rp')->default(0),
            TextInput::make('min_stock')->label('Stok minimum')->numeric()->default(0),
        ]);
    }

    public static function infolist(Schema $schema): Schema
    {
        return $schema->components([
            Section::make()->columns(4)->schema([
                TextEntry::make('label')->label('Barang')->columnSpan(2),
                TextEntry::make('kind')->label('Jenis')->badge()->formatStateUsing(fn ($state) => Item::KINDS[$state] ?? $state),
                TextEntry::make('unit')->label('Satuan'),
                TextEntry::make('on_hand')->label('Stok')->state(fn (Item $r) => $r->onHand())->numeric()
                    ->color(fn (Item $r) => $r->onHand() <= $r->min_stock ? 'danger' : null),
                TextEntry::make('avg')->label('HPP rata-rata')->state(fn (Item $r) => $r->averageCost())->money('IDR', locale: 'id'),
                TextEntry::make('sell_price')->label('Harga jual')->money('IDR', locale: 'id'),
                TextEntry::make('buy_note')->label('Catatan')->state(fn (Item $r) => $r->kind !== 'service' && $r->buy_price == 0 && $r->averageCost() == 0
                    ? 'Harga beli belum ada: HPP Rp 0 sampai ada pembelian.' : '–')->color('warning'),
            ]),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query) => $query->withSum('movements as on_hand', 'qty')->withSum('movements as stock_value', 'value'))
            ->defaultSort('name')
            ->columns([
                TextColumn::make('code')->label('Kode')->searchable()->sortable()->toggleable(),
                TextColumn::make('name')->label('Nama')->searchable()->sortable(),
                TextColumn::make('kind')->label('Jenis')->badge()->formatStateUsing(fn ($state) => Item::KINDS[$state] ?? $state),
                TextColumn::make('on_hand')->label('Stok')->default(0)->numeric()->sortable()->alignEnd()
                    ->color(fn (Item $r) => $r->kind !== 'service' && $r->on_hand <= $r->min_stock ? 'danger' : null),
                TextColumn::make('unit')->label('Satuan')->toggleable(isToggledHiddenByDefault: true),
                TextColumn::make('avg')->label('HPP rata-rata')->alignEnd()
                    ->state(fn (Item $r) => $r->on_hand > 0 ? $r->stock_value / $r->on_hand : $r->buy_price)->money('IDR', locale: 'id'),
                TextColumn::make('stock_value')->label('Nilai stok')->money('IDR', locale: 'id')->sortable()->alignEnd(),
                TextColumn::make('sell_price')->label('Harga jual')->money('IDR', locale: 'id')->sortable()->alignEnd(),
            ])
            ->filters([
                SelectFilter::make('kind')->label('Jenis')->options(Item::KINDS),
                Filter::make('low')->label('Stok di bawah minimum')
                    ->query(fn (Builder $query) => $query->where('kind', '!=', 'service')
                        ->whereRaw('COALESCE((SELECT SUM(qty) FROM stock_movements m WHERE m.item_id = items.id), 0) <= items.min_stock')),
                Filter::make('no_cost')->label('Harga beli belum ada')->query(fn (Builder $query) => $query->where('kind', '!=', 'service')->where('buy_price', 0)),
            ])
            ->recordActions([ViewAction::make()->label('Kartu stok'), EditAction::make()]);
    }

    public static function getRelations(): array
    {
        return [MovementsRelationManager::class];
    }

    public static function getPages(): array
    {
        return [
            'index' => ListItems::route('/'),
            'view' => ViewItem::route('/{record}'),
        ];
    }
}
