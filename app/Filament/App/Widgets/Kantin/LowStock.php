<?php

namespace App\Filament\App\Widgets\Kantin;

use App\Filament\App\Resources\Shared\Items\ItemResource;
use App\Models\Item;
use Filament\Facades\Filament;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Filament\Widgets\TableWidget;

/** Goods at or below their minimum stock (the sheet's minimum is 0, so this is "habis" and "minus" until admins set one). */
class LowStock extends TableWidget
{
    use KantinOnly;

    protected static ?int $sort = 2;

    public function table(Table $table): Table
    {
        return $table
            ->heading('Stok habis / rendah')
            ->query(fn () => Item::where('company_id', Filament::getTenant()->id)->where('kind', '!=', 'service')
                ->withSum('movements as on_hand', 'qty')
                ->whereRaw('COALESCE((SELECT SUM(qty) FROM stock_movements m WHERE m.item_id = items.id), 0) <= items.min_stock'))
            ->defaultSort('on_hand')
            ->paginated([5])
            ->columns([
                TextColumn::make('label')->label('Barang'),
                TextColumn::make('on_hand')->label('Stok')->default(0)->numeric()->alignEnd()
                    ->color(fn ($state) => $state < 0 ? 'danger' : 'warning')
                    ->description(fn ($state) => $state < 0 ? 'minus' : ($state == 0 ? 'habis' : 'rendah'), 'below'),
            ])
            ->recordUrl(fn (Item $record) => ItemResource::getUrl('view', ['record' => $record]));
    }
}
