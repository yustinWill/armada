<?php

namespace App\Filament\App\Widgets\Workshop;

use App\Filament\App\Resources\Shared\Items\ItemResource;
use App\Models\Company;
use App\Models\Item;
use Filament\Facades\Filament;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Filament\Widgets\TableWidget;

/** Parts whose moving-average HPP is Rp 0 (no buy price on the opening count and no purchase yet): their margin is overstated. */
class ZeroCostParts extends TableWidget
{
    protected static ?int $sort = 3;

    protected int|string|array $columnSpan = 'full';

    protected static ?string $heading = 'Barang tanpa harga beli (HPP Rp 0)';

    public static function canView(): bool
    {
        return Filament::getTenant()?->code === Company::WORKSHOP;
    }

    public function table(Table $table): Table
    {
        return $table
            ->description('Margin barang ini belum bisa dihitung. Isi harga beli di saldo awal atau catat pembeliannya.')
            ->query(Item::where('company_id', Filament::getTenant()->id)->where('kind', '!=', 'service')
                ->whereRaw('COALESCE((SELECT SUM(value) FROM stock_movements m WHERE m.item_id = items.id), 0) = 0')
                ->withSum('movements as on_hand', 'qty')
                ->withSum(['movements as sold' => fn ($q) => $q->where('source', 'work_order')], 'qty'))
            ->defaultSort('sold')
            ->paginationPageOptions([5, 25])->defaultPaginationPageOption(5)
            ->columns([
                TextColumn::make('label')->label('Barang')->url(fn (Item $record) => ItemResource::getUrl('view', ['record' => $record])),
                TextColumn::make('on_hand')->label('Stok')->numeric()->alignEnd()->default(0),
                TextColumn::make('sold')->label('Terjual (WO)')->alignEnd()->sortable()
                    ->state(fn (Item $record) => -(float) $record->sold)->numeric(),
                TextColumn::make('sell_price')->label('Harga jual')->money('IDR', locale: 'id')->alignEnd(),
            ]);
    }
}
